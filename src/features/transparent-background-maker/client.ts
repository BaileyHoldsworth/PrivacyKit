import { $, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="transparent-background-maker"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_PIXELS = 25_000_000;
  const MAX_SIDE = 16384;
  /** Longest side of the working preview; the export runs at full size. */
  const PREVIEW_SIDE = 1200;
  const MAX_COLOURS = 6;
  /** Pixels handled per slice before yielding to the browser. */
  const SLICE = 160_000;
  /** Largest weighted RGB distance (black to white), used to express distance in %. */
  const MAX_DIST = Math.sqrt((8 + 255 / 256) * 255 * 255);
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#tbm-dropzone', root)!;
  const fileBar = $('#tbm-file-bar', root)!;
  const fileName = $('#tbm-file-name', root)!;
  const replaceBtn = $<HTMLButtonElement>('#tbm-replace', root)!;
  const loadError = $('#tbm-load-error', root)!;
  const backdropSel = $<HTMLSelectElement>('#tbm-backdrop', root)!;
  const compareBtn = $<HTMLButtonElement>('#tbm-compare', root)!;
  const stage = $('#tbm-stage', root)!;
  const empty = $('#tbm-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#tbm-canvas', root)!;
  const colourList = $('#tbm-colours', root)!;
  const noColours = $('#tbm-no-colours', root)!;
  const addPick = $<HTMLInputElement>('#tbm-add-pick', root)!;
  const addHex = $<HTMLInputElement>('#tbm-add-hex', root)!;
  const addBtn = $<HTMLButtonElement>('#tbm-add', root)!;
  const detectBtn = $<HTMLButtonElement>('#tbm-detect', root)!;
  const addError = $('#tbm-add-error', root)!;
  const tolIn = $<HTMLInputElement>('#tbm-tol', root)!;
  const tolValue = $('#tbm-tol-value', root)!;
  const featherIn = $<HTMLInputElement>('#tbm-feather', root)!;
  const featherValue = $('#tbm-feather-value', root)!;
  const unmixIn = $<HTMLInputElement>('#tbm-unmix', root)!;
  const statSize = $('#tbm-stat-size', root)!;
  const statClear = $('#tbm-stat-clear', root)!;
  const statSoft = $('#tbm-stat-soft', root)!;
  const downloadBtn = $<HTMLButtonElement>('#tbm-download', root)!;
  const copyBtn = $<HTMLButtonElement>('#tbm-copy', root)!;
  const status = $('#tbm-status', root)!;
  const errorEl = $('#tbm-error', root)!;

  const canCopyImage = typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Rgb {
    r: number;
    g: number;
    b: number;
  }
  interface Target extends Rgb {
    /** Where it was clicked, as fractions of the image size (null = added by value or detected). */
    seed: { x: number; y: number } | null;
  }
  interface Params {
    targets: Target[];
    tol: number;
    feather: number;
    connected: boolean;
    unmix: boolean;
  }

  let source: ImageBitmap | HTMLImageElement | null = null;
  let release: () => void = () => {};
  let srcW = 0;
  let srcH = 0;
  let baseName = 'image';
  let original: ImageData | null = null;
  let result: ImageData | null = null;
  let targets: Target[] = [];
  let token = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let showingOriginal = false;
  let exporting = false;
  /** One-off message (what was just added or detected) shown with the next refresh. */
  let note = '';

  // ---------------------------------------------------------------------------
  // Colour helpers
  // ---------------------------------------------------------------------------

  const hex2 = (n: number) => n.toString(16).padStart(2, '0');
  const toHex = (c: Rgb) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;

  function parseHex(raw: string): Rgb | null {
    let v = raw.trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(v)) v = v.replace(/./g, (c) => c + c);
    if (!/^[0-9a-f]{6}$/.test(v)) return null;
    return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
  }

  /** "Redmean" weighted RGB distance, as a percentage of the black-to-white distance. */
  function distance(r: number, g: number, b: number, t: Rgb): number {
    const rm = (r + t.r) / 2;
    const dr = r - t.r;
    const dg = g - t.g;
    const db = b - t.b;
    return (Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / MAX_DIST) * 100;
  }

  const yieldNow = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  // ---------------------------------------------------------------------------
  // The removal itself
  // ---------------------------------------------------------------------------

  /**
   * Make the chosen colours transparent in `src`. Runs in slices so a large
   * image never blocks the page; returns null if `alive()` turns false.
   */
  async function removeColours(
    src: ImageData,
    p: Params,
    alive: () => boolean,
    progress?: (fraction: number) => void
  ): Promise<ImageData | null> {
    const { width: w, height: h } = src;
    const n = w * h;
    const data = src.data;
    const out = new ImageData(new Uint8ClampedArray(data), w, h);
    if (!p.targets.length) return out;

    const dist = new Float32Array(n);
    const nearest = new Uint8Array(n);
    const limit = p.tol + p.feather;

    // 1. Distance from every pixel to its closest target colour.
    for (let start = 0; start < n; start += SLICE) {
      const end = Math.min(n, start + SLICE);
      for (let i = start; i < end; i++) {
        const o = i * 4;
        let best = Infinity;
        let which = 0;
        for (let k = 0; k < p.targets.length; k++) {
          const d = distance(data[o]!, data[o + 1]!, data[o + 2]!, p.targets[k]!);
          if (d < best) {
            best = d;
            which = k;
          }
        }
        dist[i] = best;
        nearest[i] = which;
      }
      progress?.((end / n) * 0.5);
      await yieldNow();
      if (!alive()) return null;
    }

    // 2. Which pixels may change: all of them, or only regions flood-filled
    //    from the image border and from clicked points.
    let region: Uint8Array | null = null;
    if (p.connected) {
      region = new Uint8Array(n);
      const queue = new Int32Array(n);
      let head = 0;
      let tail = 0;
      const push = (i: number) => {
        if (!region![i] && dist[i]! <= limit) {
          region![i] = 1;
          queue[tail++] = i;
        }
      };
      for (let x = 0; x < w; x++) {
        push(x);
        push((h - 1) * w + x);
      }
      for (let y = 0; y < h; y++) {
        push(y * w);
        push(y * w + w - 1);
      }
      for (const t of p.targets) {
        if (!t.seed) continue;
        const cx = Math.min(w - 1, Math.floor(t.seed.x * w));
        const cy = Math.min(h - 1, Math.floor(t.seed.y * h));
        // A small neighbourhood, since a full-size pixel can differ from the
        // averaged preview pixel that was clicked.
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (x >= 0 && y >= 0 && x < w && y < h) push(y * w + x);
          }
        }
      }
      let steps = 0;
      while (head < tail) {
        const i = queue[head++]!;
        const x = i % w;
        if (x > 0) push(i - 1);
        if (x < w - 1) push(i + 1);
        if (i >= w) push(i - w);
        if (i < n - w) push(i + w);
        if (++steps % SLICE === 0) {
          progress?.(0.5 + (head / n) * 0.25);
          await yieldNow();
          if (!alive()) return null;
        }
      }
    }

    // 3. Alpha from distance, with optional fringe clean-up on soft pixels.
    const o8 = out.data;
    for (let start = 0; start < n; start += SLICE) {
      const end = Math.min(n, start + SLICE);
      for (let i = start; i < end; i++) {
        if (region && !region[i]) continue;
        const d = dist[i]!;
        if (d > limit || (p.feather === 0 && d > p.tol)) continue;
        const o = i * 4;
        if (d <= p.tol) {
          o8[o + 3] = 0;
          continue;
        }
        const a = (d - p.tol) / p.feather;
        o8[o + 3] = Math.round(data[o + 3]! * a);
        if (p.unmix && a > 0.02) {
          // The pixel is a blend of subject and backdrop: observed =
          // a × subject + (1 − a) × backdrop. Solve for the subject colour.
          const t = p.targets[nearest[i]!]!;
          o8[o] = (data[o]! - (1 - a) * t.r) / a;
          o8[o + 1] = (data[o + 1]! - (1 - a) * t.g) / a;
          o8[o + 2] = (data[o + 2]! - (1 - a) * t.b) / a;
        }
      }
      progress?.(0.75 + (end / n) * 0.25);
      await yieldNow();
      if (!alive()) return null;
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Rendering and stats
  // ---------------------------------------------------------------------------

  function params(): Params {
    return {
      targets: targets.slice(),
      tol: Number(tolIn.value),
      feather: Number(featherIn.value),
      connected: (root!.querySelector<HTMLInputElement>('input[name="tbm-mode"]:checked')?.value ?? 'connected') === 'connected',
      unmix: unmixIn.checked,
    };
  }

  function paint(): void {
    const img = showingOriginal ? original : result;
    if (!img) return;
    canvas.getContext('2d')?.putImageData(img, 0, 0);
  }

  function updateStats(img: ImageData): void {
    const a = img.data;
    let clear = 0;
    let soft = 0;
    for (let i = 3; i < a.length; i += 4) {
      if (a[i] === 0) clear++;
      else if (a[i]! < 255) soft++;
    }
    const n = a.length / 4;
    const pct = (v: number) => `${((v / n) * 100).toFixed(v && v / n < 0.001 ? 2 : 1)}%`;
    statClear.textContent = pct(clear);
    statSoft.textContent = pct(soft);
  }

  async function refresh(): Promise<void> {
    if (!original) return;
    const my = ++token;
    const out = await removeColours(original, params(), () => my === token);
    if (!out || my !== token) return;
    result = out;
    paint();
    updateStats(out);
    if (!exporting) {
      const summary = targets.length
        ? `Removing ${targets.length} colour${targets.length === 1 ? '' : 's'} at ${tolIn.value}% tolerance with ${featherIn.value}% feathering.`
        : 'No colours chosen, so the image is unchanged. Click the picture to pick one.';
      status.textContent = note ? `${note} ${summary}` : summary;
      note = '';
    }
  }

  function schedule(delay = 120): void {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(), delay);
  }

  function renderColours(): void {
    colourList.replaceChildren(
      ...targets.map((t, idx) => {
        const li = document.createElement('li');
        const sw = document.createElement('span');
        sw.className = 'tbm-swatch';
        sw.style.background = toHex(t);
        sw.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = toHex(t);
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'btn btn-ghost btn-sm';
        rm.textContent = 'Remove';
        rm.setAttribute('aria-label', `Stop removing ${toHex(t)}`);
        rm.addEventListener('click', () => {
          targets.splice(idx, 1);
          renderColours();
          schedule(0);
        });
        li.append(sw, label, rm);
        return li;
      })
    );
    noColours.hidden = targets.length > 0;
    noColours.textContent = original
      ? 'No colours chosen. Click the picture, add one by value, or detect the background again.'
      : 'None yet. Open an image, then click the colour you want gone.';
  }

  function addTarget(c: Rgb, seed: Target['seed']): void {
    addError.textContent = '';
    // A near-identical colour just gains the new seed point.
    const same = targets.find((t) => distance(c.r, c.g, c.b, t) < 1.5);
    if (same) {
      if (seed && !same.seed) same.seed = seed;
      else if (seed) targets.push({ ...same, seed });
    } else {
      if (targets.length >= MAX_COLOURS) {
        addError.textContent = `Up to ${MAX_COLOURS} colours at once. Remove one first, or raise the tolerance to catch similar shades.`;
        return;
      }
      targets.push({ ...c, seed });
    }
    renderColours();
    schedule(0);
  }

  /** The most common colour around the image border (5-bit buckets, averaged). */
  function borderColour(img: ImageData): Rgb {
    const { width: w, height: h, data } = img;
    const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
    const visit = (x: number, y: number) => {
      const o = (y * w + x) * 4;
      if (data[o + 3]! < 128) return;
      const key = ((data[o]! >> 3) << 10) | ((data[o + 1]! >> 3) << 5) | (data[o + 2]! >> 3);
      const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      e.n++;
      e.r += data[o]!;
      e.g += data[o + 1]!;
      e.b += data[o + 2]!;
      buckets.set(key, e);
    };
    for (let x = 0; x < w; x++) {
      visit(x, 0);
      visit(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      visit(0, y);
      visit(w - 1, y);
    }
    let best: { n: number; r: number; g: number; b: number } | null = null;
    for (const e of buckets.values()) if (!best || e.n > best.n) best = e;
    if (!best) return { r: 255, g: 255, b: 255 };
    return { r: Math.round(best.r / best.n), g: Math.round(best.g / best.n), b: Math.round(best.b / best.n) };
  }

  function detect(): void {
    if (!original) return;
    targets = [];
    const c = borderColour(original);
    targets.push({ ...c, seed: null });
    renderColours();
    schedule(0);
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  async function decode(file: File): Promise<{ image: ImageBitmap | HTMLImageElement; width: number; height: number; release: () => void }> {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return { image: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
    }
  }

  function setEnabled(on: boolean): void {
    for (const el of [compareBtn, addBtn, detectBtn, downloadBtn]) el.disabled = !on;
    copyBtn.disabled = !on || !canCopyImage;
  }

  async function loadFile(file: File): Promise<void> {
    loadError.textContent = '';
    errorEl.textContent = '';
    const keep = source ? 'Kept the previous image.' : 'Open an image to begin.';
    if (file.type && !file.type.startsWith('image/')) {
      loadError.textContent = `That file is ${file.type}, not an image. Choose a JPEG, PNG, WebP, GIF, BMP or AVIF file.`;
      return;
    }
    if (file.size === 0) {
      loadError.textContent = 'That file is empty (0 bytes), so there is nothing to work on.';
      return;
    }
    if (file.size > MAX_BYTES) {
      loadError.textContent = `${formatBytes(file.size)} is over the ${formatBytes(MAX_BYTES)} limit for one image.`;
      return;
    }
    status.textContent = `Opening ${file.name || 'image'}…`;
    let d: Awaited<ReturnType<typeof decode>>;
    try {
      d = await decode(file);
    } catch {
      status.textContent = keep;
      loadError.textContent =
        'This file could not be read as an image. It may be damaged, or in a format this browser cannot open (HEIC, for example, only opens in Safari).';
      return;
    }
    if (!d.width || !d.height) {
      d.release();
      status.textContent = keep;
      loadError.textContent = 'This image has no pixel size, so it cannot be processed.';
      return;
    }
    if (d.width > MAX_SIDE || d.height > MAX_SIDE || d.width * d.height > MAX_PIXELS) {
      d.release();
      status.textContent = keep;
      loadError.innerHTML = '';
      loadError.append(
        `${d.width} × ${d.height} is ${((d.width * d.height) / 1e6).toFixed(1)} megapixels, over the 25 megapixel limit. Shrink it with the `,
        Object.assign(document.createElement('a'), { href: '/tools/image-resizer/', textContent: 'image resizer' }),
        ' first.'
      );
      return;
    }

    release();
    source = d.image;
    release = d.release;
    srcW = d.width;
    srcH = d.height;
    baseName = (file.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';

    const k = Math.min(1, PREVIEW_SIDE / Math.max(srcW, srcH));
    const pw = Math.max(1, Math.round(srcW * k));
    const ph = Math.max(1, Math.round(srcH * k));
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, pw, ph);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, pw, ph);
    original = ctx.getImageData(0, 0, pw, ph);
    result = null;
    showingOriginal = false;
    compareBtn.setAttribute('aria-pressed', 'false');
    compareBtn.textContent = 'Show original';

    dropzone.hidden = true;
    fileBar.hidden = false;
    empty.hidden = true;
    canvas.hidden = false;
    fileName.textContent = `${baseName} · ${srcW} × ${srcH}`;
    statSize.textContent = `${srcW} × ${srcH}`;
    canvas.setAttribute('aria-label', `Preview of ${baseName} with the chosen colours made transparent`);
    canvas.setAttribute('role', 'img');
    setEnabled(true);
    detect();
    note = `Detected ${toHex(targets[0]!)} as the background colour; click the picture to remove others too.`;
  }

  // ---------------------------------------------------------------------------
  // Picking colours from the picture
  // ---------------------------------------------------------------------------

  canvas.addEventListener('click', (e) => {
    if (!original) return;
    const rect = canvas.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return;
    const { width: w, height: h, data } = original;
    const cx = Math.min(w - 1, Math.floor(fx * w));
    const cy = Math.min(h - 1, Math.floor(fy * h));
    // Average a 3 × 3 patch so JPEG noise does not decide the colour.
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const o = (y * w + x) * 4;
        r += data[o]!;
        g += data[o + 1]!;
        b += data[o + 2]!;
        n++;
      }
    }
    const c = { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
    note = `Added ${toHex(c)} from the spot you clicked.`;
    addTarget(c, { x: fx, y: fy });
  });

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  async function fullSize(): Promise<Blob | null> {
    if (!source) return null;
    const c = document.createElement('canvas');
    c.width = srcW;
    c.height = srcH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(source, 0, 0);
    const img = ctx.getImageData(0, 0, srcW, srcH);
    const out = await removeColours(img, params(), () => true, (f) => {
      status.textContent = `Processing the full ${srcW} × ${srcH} image… ${Math.round(f * 100)}%`;
    });
    if (!out) return null;
    ctx.putImageData(out, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
    c.width = 0;
    return blob;
  }

  async function withExport(fn: (blob: Blob) => Promise<void> | void): Promise<void> {
    if (exporting) return;
    exporting = true;
    errorEl.textContent = '';
    downloadBtn.disabled = true;
    copyBtn.disabled = true;
    try {
      const blob = await fullSize();
      if (!blob) throw new Error('encode');
      await fn(blob);
      status.textContent = `Saved a ${srcW} × ${srcH} PNG (${formatBytes(blob.size)}) with a transparent background.`;
    } catch {
      errorEl.textContent = 'The browser ran out of room making the full-size PNG. Try a smaller image.';
      status.textContent = '';
    } finally {
      exporting = false;
      setEnabled(!!original);
    }
  }

  downloadBtn.addEventListener('click', () => {
    void withExport((blob) => downloadBlob(blob, `${baseName}-transparent.png`));
  });

  copyBtn.addEventListener('click', () => {
    if (!canCopyImage) return;
    void withExport(async (blob) => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Copied as a transparent PNG');
      } catch {
        showToast('This browser blocked copying the image. Use Download PNG instead.', 'error');
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  wireDropzone(dropzone, (files) => void loadFile(files[0]!), ACCEPT);
  replaceBtn.addEventListener('click', () => dropzone.querySelector<HTMLInputElement>('input[type="file"]')?.click());

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void loadFile(file);
        }
        return;
      }
    }
  });

  tolIn.addEventListener('input', () => {
    tolValue.textContent = tolIn.value;
    schedule();
  });
  featherIn.addEventListener('input', () => {
    featherValue.textContent = featherIn.value;
    schedule();
  });
  unmixIn.addEventListener('change', () => schedule(0));
  root.querySelectorAll<HTMLInputElement>('input[name="tbm-mode"]').forEach((r) => r.addEventListener('change', () => schedule(0)));

  backdropSel.addEventListener('change', () => {
    stage.dataset.backdrop = backdropSel.value;
  });

  compareBtn.addEventListener('click', () => {
    showingOriginal = !showingOriginal;
    compareBtn.setAttribute('aria-pressed', String(showingOriginal));
    compareBtn.textContent = showingOriginal ? 'Show result' : 'Show original';
    paint();
  });

  addPick.addEventListener('input', () => {
    addHex.value = addPick.value;
  });
  addHex.addEventListener('input', () => {
    const c = parseHex(addHex.value);
    if (c) addPick.value = toHex(c);
  });
  addBtn.addEventListener('click', () => {
    const c = parseHex(addHex.value);
    if (!c) {
      addError.textContent = 'Enter a hex colour such as #ffffff or #0f0.';
      return;
    }
    note = `Added ${toHex(c)}.`;
    addTarget(c, null);
  });
  detectBtn.addEventListener('click', () => {
    detect();
    note = `Detected ${toHex(targets[0]!)} as the background colour.`;
  });

  if (!canCopyImage) copyBtn.title = 'This browser cannot put images on the clipboard';
  renderColours();
}
