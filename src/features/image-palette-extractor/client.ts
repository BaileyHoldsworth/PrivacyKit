import { $, wireDropzone } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { copyText } from '../../lib/clipboard';
import { rgbToHex, rgbToHsl, type Rgb } from '../../lib/color-math';

const root = document.querySelector<HTMLElement>('[data-tool="image-palette-extractor"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  /** Longest side of the reduced copy the palette is computed from. */
  const WORK_SIDE = 256;
  /** Pixels at or below this alpha are treated as background and skipped. */
  const MIN_ALPHA = 128;
  const KMEANS_PASSES = 16;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/svg+xml';

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#ipe-dropzone', root)!;
  const loadError = $('#ipe-load-error', root)!;
  const canvas = $<HTMLCanvasElement>('#ipe-canvas', root)!;
  const caption = $('#ipe-caption', root)!;
  const countInput = $<HTMLInputElement>('#ipe-count', root)!;
  const countValue = $('#ipe-count-value', root)!;
  const methodSel = $<HTMLSelectElement>('#ipe-method', root)!;
  const sortSel = $<HTMLSelectElement>('#ipe-sort', root)!;
  const status = $('#ipe-status', root)!;
  const bar = $('#ipe-bar', root)!;
  const swatches = $<HTMLUListElement>('#ipe-swatches', root)!;
  const exportSel = $<HTMLSelectElement>('#ipe-format', root)!;
  const exportBox = $<HTMLTextAreaElement>('#ipe-export', root)!;
  const downloadBtn = $<HTMLButtonElement>('#ipe-download', root)!;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Colour {
    rgb: Rgb;
    hex: string;
    share: number;
  }

  /** Opaque pixels of the reduced copy, packed as r,g,b triples. */
  let pixels = new Uint8Array(0);
  let pixelCount = 0;
  let workW = 0;
  let workH = 0;
  let baseName = 'palette';
  let palette: Colour[] = [];
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0));

  // ---------------------------------------------------------------------------
  // Median cut
  // ---------------------------------------------------------------------------

  interface Box {
    /** Pixel indices (into `pixels` / 3) belonging to this box. */
    idx: Uint32Array;
    /** Sum of squared deviations from the box mean, per channel. */
    sse: [number, number, number];
  }

  function makeBox(idx: Uint32Array): Box {
    const sum = [0, 0, 0];
    const sq = [0, 0, 0];
    for (let n = 0; n < idx.length; n++) {
      const p = idx[n]! * 3;
      for (let c = 0; c < 3; c++) {
        const v = pixels[p + c]!;
        sum[c]! += v;
        sq[c]! += v * v;
      }
    }
    const n = Math.max(1, idx.length);
    const sse = [0, 1, 2].map((c) => Math.max(0, sq[c]! - (sum[c]! * sum[c]!) / n)) as [number, number, number];
    return { idx, sse };
  }

  /**
   * Median cut: keep splitting the box whose colours are most spread out
   * (largest total squared deviation), across its most spread-out channel,
   * at that channel's median. Channels hold 0-255, so the median comes from
   * a 256-bin histogram in one pass rather than a sort.
   */
  async function medianCut(k: number, id: number): Promise<Uint32Array[] | null> {
    const all = new Uint32Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) all[i] = i;
    const boxes: Box[] = [makeBox(all)];
    const hist = new Uint32Array(256);
    while (boxes.length < k) {
      let best = -1;
      let bestScore = 0.5;
      for (let b = 0; b < boxes.length; b++) {
        const e = boxes[b]!.sse;
        const score = e[0] + e[1] + e[2];
        if (score > bestScore) {
          best = b;
          bestScore = score;
        }
      }
      if (best < 0) break; // every box is a single colour
      const box = boxes[best]!;
      const e = box.sse;
      const ch = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2;
      const n = box.idx.length;
      hist.fill(0);
      for (let i = 0; i < n; i++) hist[pixels[box.idx[i]! * 3 + ch]!]!++;
      const half = n >> 1;
      let below = 0;
      let pivot = 0;
      for (let v = 0; v < 256; v++) {
        if (below + hist[v]! > half) {
          pivot = v;
          break;
        }
        below += hist[v]!;
      }
      // Pixels equal to the median value stay together, on whichever side
      // leaves the two halves closer to equal (and neither empty).
      const upTo = below + hist[pivot]!;
      const keepLeft = below === 0 || (upTo < n && Math.abs(upTo - half) < Math.abs(below - half));
      const left = new Uint32Array(keepLeft ? upTo : below);
      const right = new Uint32Array(n - left.length);
      let l = 0;
      let r = 0;
      for (let i = 0; i < n; i++) {
        const p = box.idx[i]!;
        const v = pixels[p * 3 + ch]!;
        if (v < pivot || (keepLeft && v === pivot)) left[l++] = p;
        else right[r++] = p;
      }
      boxes.splice(best, 1, makeBox(left), makeBox(right));
      await yieldToBrowser();
      if (id !== runId) return null;
    }
    return boxes.map((b) => b.idx);
  }

  function meanOf(idx: ArrayLike<number>): Rgb {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let n = 0; n < idx.length; n++) {
      const p = idx[n]! * 3;
      r += pixels[p]!;
      g += pixels[p + 1]!;
      b += pixels[p + 2]!;
    }
    const c = Math.max(1, idx.length);
    return { r: Math.round(r / c), g: Math.round(g / c), b: Math.round(b / c) };
  }

  // ---------------------------------------------------------------------------
  // K-means in OKLab
  // ---------------------------------------------------------------------------

  const LIN = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }

  function toLab(r: number, g: number, b: number, out: Float64Array, o: number): void {
    const lr = LIN[r]!;
    const lg = LIN[g]!;
    const lb = LIN[b]!;
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    out[o] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    out[o + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    out[o + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  }

  /**
   * Lloyd's k-means over OKLab, seeded with the median-cut groups so the
   * result is deterministic. One pass per task keeps the page responsive.
   */
  async function kMeans(seedGroups: Uint32Array[], id: number): Promise<number[][] | null> {
    const lab = new Float64Array(pixelCount * 3);
    for (let i = 0; i < pixelCount; i++) toLab(pixels[i * 3]!, pixels[i * 3 + 1]!, pixels[i * 3 + 2]!, lab, i * 3);
    await yieldToBrowser();
    if (id !== runId) return null;
    const k = seedGroups.length;
    const centres = new Float64Array(k * 3);
    seedGroups.forEach((g, j) => {
      let a = 0;
      let b = 0;
      let c = 0;
      for (let n = 0; n < g.length; n++) {
        a += lab[g[n]! * 3]!;
        b += lab[g[n]! * 3 + 1]!;
        c += lab[g[n]! * 3 + 2]!;
      }
      const d = Math.max(1, g.length);
      centres[j * 3] = a / d;
      centres[j * 3 + 1] = b / d;
      centres[j * 3 + 2] = c / d;
    });
    const assign = new Int32Array(pixelCount);
    for (let pass = 0; pass < KMEANS_PASSES; pass++) {
      for (let i = 0; i < pixelCount; i++) {
        const L = lab[i * 3]!;
        const A = lab[i * 3 + 1]!;
        const B = lab[i * 3 + 2]!;
        let best = 0;
        let bestD = Infinity;
        for (let j = 0; j < k; j++) {
          const dl = L - centres[j * 3]!;
          const da = A - centres[j * 3 + 1]!;
          const db = B - centres[j * 3 + 2]!;
          const dist = dl * dl + da * da + db * db;
          if (dist < bestD) {
            bestD = dist;
            best = j;
          }
        }
        assign[i] = best;
      }
      const sums = new Float64Array(k * 4);
      for (let i = 0; i < pixelCount; i++) {
        const j = assign[i]! * 4;
        sums[j] += lab[i * 3]!;
        sums[j + 1] += lab[i * 3 + 1]!;
        sums[j + 2] += lab[i * 3 + 2]!;
        sums[j + 3]! += 1;
      }
      let moved = 0;
      for (let j = 0; j < k; j++) {
        const n = sums[j * 4 + 3]!;
        if (!n) continue;
        for (let c = 0; c < 3; c++) {
          const v = sums[j * 4 + c]! / n;
          moved = Math.max(moved, Math.abs(v - centres[j * 3 + c]!));
          centres[j * 3 + c] = v;
        }
      }
      await yieldToBrowser();
      if (id !== runId) return null;
      if (moved < 1e-4) break;
    }
    const groups: number[][] = Array.from({ length: k }, () => []);
    for (let i = 0; i < pixelCount; i++) groups[assign[i]!]!.push(i);
    return groups;
  }

  // ---------------------------------------------------------------------------
  // Extraction
  // ---------------------------------------------------------------------------

  async function extract(): Promise<void> {
    const id = ++runId;
    if (!pixelCount) {
      palette = [];
      render();
      status.textContent = 'Every pixel is transparent, so there are no colours to extract.';
      return;
    }
    const k = Math.min(12, Math.max(3, parseInt(countInput.value, 10) || 6));
    status.textContent = 'Extracting…';
    await yieldToBrowser();
    if (id !== runId) return;
    const seeds = await medianCut(k, id);
    if (!seeds) return;
    let groups: ArrayLike<number>[] = seeds;
    if (methodSel.value === 'kmeans' && seeds.length > 1) {
      await yieldToBrowser();
      if (id !== runId) return;
      const refined = await kMeans(seeds, id);
      if (!refined) return;
      groups = refined;
    }
    if (id !== runId) return;
    palette = groups
      .filter((g) => g.length > 0)
      .map((g) => {
        const rgb = meanOf(g);
        return { rgb, hex: rgbToHex(rgb), share: g.length / pixelCount };
      });
    // Two groups can land on the same rounded colour; merge them.
    const merged = new Map<string, Colour>();
    for (const c of palette) {
      const prev = merged.get(c.hex);
      if (prev) prev.share += c.share;
      else merged.set(c.hex, { ...c });
    }
    palette = Array.from(merged.values());
    render();
    const method = methodSel.value === 'kmeans' ? 'k-means' : 'median cut';
    let msg = `${palette.length} colours by ${method} from ${pixelCount.toLocaleString('en-AU')} pixels (${workW} × ${workH} copy).`;
    if (palette.length < k) msg += ` The image holds fewer distinct colours than the ${k} requested.`;
    status.textContent = msg;
  }

  function schedule(delay = 150): void {
    clearTimeout(timer);
    timer = setTimeout(() => void extract(), delay);
  }

  // ---------------------------------------------------------------------------
  // Output
  // ---------------------------------------------------------------------------

  function hueOf({ r, g, b }: Rgb): number {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === min) return -1; // greys sort first
    const d = max - min;
    let h: number;
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return h * 60;
  }

  const lum = ({ r, g, b }: Rgb) => 0.2126 * LIN[r]! + 0.7152 * LIN[g]! + 0.0722 * LIN[b]!;

  function ordered(): Colour[] {
    const list = palette.slice();
    if (sortSel.value === 'hue') list.sort((a, b) => hueOf(a.rgb) - hueOf(b.rgb) || lum(a.rgb) - lum(b.rgb));
    else if (sortSel.value === 'light') list.sort((a, b) => lum(a.rgb) - lum(b.rgb));
    else list.sort((a, b) => b.share - a.share);
    return list;
  }

  const pct = (s: number) => `${(s * 100).toFixed(s < 0.1 ? 1 : 0)}%`;
  const rgbText = ({ r, g, b }: Rgb) => `rgb(${r}, ${g}, ${b})`;

  function valueRow(label: string, value: string): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'ipe-value';
    const code = document.createElement('code');
    code.textContent = value;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-ghost btn-sm';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', `Copy ${label} ${value}`);
    btn.addEventListener('click', () => void copyText(value));
    row.append(code, btn);
    return row;
  }

  function render(): void {
    const list = ordered();
    bar.replaceChildren(
      ...list.map((c) => {
        const seg = document.createElement('span');
        seg.style.background = c.hex;
        seg.style.flexGrow = String(c.share);
        seg.style.flexBasis = '0';
        seg.title = `${c.hex} · ${pct(c.share)}`;
        return seg;
      })
    );
    bar.setAttribute(
      'aria-label',
      list.length ? `Share of the image per colour: ${list.map((c) => `${c.hex} ${pct(c.share)}`).join(', ')}` : 'No colours yet'
    );
    swatches.replaceChildren(
      ...list.map((c, i) => {
        const li = document.createElement('li');
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ipe-chip';
        chip.style.background = c.hex;
        // Readable label on the colour itself: black or white, by luminance.
        chip.style.color = lum(c.rgb) > 0.22 ? '#111111' : '#ffffff';
        chip.setAttribute('aria-label', `Colour ${i + 1}, ${c.hex}, ${pct(c.share)} of the image. Copy HEX`);
        const hexSpan = document.createElement('span');
        hexSpan.textContent = c.hex;
        const shareSpan = document.createElement('span');
        shareSpan.textContent = pct(c.share);
        chip.append(hexSpan, shareSpan);
        chip.addEventListener('click', () => void copyText(c.hex));
        const values = document.createElement('div');
        values.className = 'ipe-values';
        values.append(valueRow('HEX', c.hex), valueRow('RGB', rgbText(c.rgb)), valueRow('HSL', rgbToHsl(c.rgb)));
        li.append(chip, values);
        return li;
      })
    );
    exportBox.value = exportText(list);
    downloadBtn.disabled = list.length === 0;
  }

  function exportText(list: Colour[]): string {
    if (!list.length) return '';
    switch (exportSel.value) {
      case 'scss':
        return list.map((c, i) => `$palette-${i + 1}: ${c.hex}; // ${pct(c.share)}`).join('\n');
      case 'json':
        return JSON.stringify(
          list.map((c) => ({
            hex: c.hex,
            rgb: [c.rgb.r, c.rgb.g, c.rgb.b],
            hsl: rgbToHsl(c.rgb),
            share: Math.round(c.share * 10000) / 10000,
          })),
          null,
          2
        );
      case 'txt':
        return list.map((c) => c.hex).join('\n');
      default:
        return `:root {\n${list.map((c, i) => `  --palette-${i + 1}: ${c.hex}; /* ${pct(c.share)} */`).join('\n')}\n}`;
    }
  }

  const EXPORT_FILE: Record<string, [string, string]> = {
    css: ['css', 'text/css'],
    scss: ['scss', 'text/x-scss'],
    json: ['json', 'application/json'],
    txt: ['txt', 'text/plain'],
  };

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  /** Draw `src` into the visible canvas and the reduced working copy. */
  function ingest(src: CanvasImageSource, w: number, h: number): void {
    // Visible preview.
    const long = Math.max(w, h);
    const kView = Math.min(1, 900 / long);
    canvas.width = Math.max(1, Math.round(w * kView));
    canvas.height = Math.max(1, Math.round(h * kView));
    const vctx = canvas.getContext('2d');
    vctx?.drawImage(src, 0, 0, canvas.width, canvas.height);

    // Working copy for analysis.
    const k = Math.min(1, WORK_SIDE / long);
    workW = Math.max(1, Math.round(w * k));
    workH = Math.max(1, Math.round(h * k));
    const work = document.createElement('canvas');
    work.width = workW;
    work.height = workH;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('no context');
    // Nearest-neighbour sampling: every pixel kept is a real pixel of the
    // original, so shrinking never invents blended in-between colours.
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, workW, workH);
    const data = ctx.getImageData(0, 0, workW, workH).data;
    const out = new Uint8Array(workW * workH * 3);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! <= MIN_ALPHA) continue;
      out[n * 3] = data[i]!;
      out[n * 3 + 1] = data[i + 1]!;
      out[n * 3 + 2] = data[i + 2]!;
      n++;
    }
    pixels = out.subarray(0, n * 3);
    pixelCount = n;
  }

  async function loadFile(file: File): Promise<void> {
    loadError.textContent = '';
    if (file.type && !file.type.startsWith('image/')) {
      loadError.textContent = `${file.name || 'That file'} is ${file.type}, not an image.`;
      return;
    }
    if (file.size === 0) {
      loadError.textContent = `${file.name || 'That file'} is empty (0 bytes).`;
      return;
    }
    if (file.size > MAX_BYTES) {
      loadError.textContent = `${formatBytes(file.size)} is over the ${formatBytes(MAX_BYTES)} limit.`;
      return;
    }
    status.textContent = 'Opening…';
    let src: ImageBitmap | HTMLImageElement;
    let w: number;
    let h: number;
    let release = () => {};
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      src = bmp;
      w = bmp.width;
      h = bmp.height;
      release = () => bmp.close();
    } catch {
      // SVG and a few other types decode only through <img>.
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        src = img;
        w = img.naturalWidth || 300;
        h = img.naturalHeight || 150;
        release = () => URL.revokeObjectURL(url);
      } catch {
        URL.revokeObjectURL(url);
        status.textContent = '';
        loadError.textContent = `${file.name || 'That file'} could not be read as an image. It may be damaged, or a format this browser cannot open (HEIC opens only in Safari).`;
        return;
      }
    }
    try {
      ingest(src, w, h);
    } catch {
      loadError.textContent = 'The browser could not read the pixels of this image.';
      return;
    } finally {
      release();
    }
    baseName = (file.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';
    caption.textContent = `${file.name || 'Pasted image'} · ${w} × ${h} · ${formatBytes(file.size)}`;
    canvas.setAttribute('aria-label', `The image being analysed: ${file.name || 'pasted image'}`);
    void extract();
  }

  /** A small flat-colour scene so the page shows a palette before any input. */
  function drawSample(): void {
    const w = 360;
    const h = 240;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#8ECAE6'; // sky
    ctx.fillRect(0, 0, w, 110);
    ctx.fillStyle = '#FFB703'; // sun
    ctx.beginPath();
    ctx.arc(270, 52, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#219EBC'; // sea
    ctx.fillRect(0, 110, w, 50);
    ctx.fillStyle = '#F2D7A0'; // sand
    ctx.fillRect(0, 160, w, 80);
    ctx.fillStyle = '#E63946'; // umbrella
    ctx.beginPath();
    ctx.moveTo(60, 170);
    ctx.quadraticCurveTo(110, 110, 160, 170);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#023047'; // pole and towel
    ctx.fillRect(108, 168, 5, 52);
    ctx.fillRect(180, 196, 90, 26);
    ingest(c, w, h);
  }

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  wireDropzone(dropzone, (files) => void loadFile(files[0]!), ACCEPT);

  document.addEventListener('paste', (e) => {
    const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    void loadFile(file);
  });

  countInput.addEventListener('input', () => {
    countValue.textContent = countInput.value;
    schedule();
  });
  methodSel.addEventListener('change', () => schedule(0));
  sortSel.addEventListener('change', render);
  exportSel.addEventListener('change', () => {
    exportBox.value = exportText(ordered());
  });
  downloadBtn.addEventListener('click', () => {
    if (!palette.length) return;
    const [ext, mime] = EXPORT_FILE[exportSel.value] ?? EXPORT_FILE.css!;
    downloadText(exportBox.value, `${baseName}-palette.${ext}`, mime);
  });

  countValue.textContent = countInput.value;
  drawSample();
  void extract();
}
