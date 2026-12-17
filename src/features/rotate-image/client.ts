import { $, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="rotate-image"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_FILES = 30;
  /** Mainstream browsers refuse canvases wider or taller than this. */
  const MAX_SIDE = 16384;
  /** A rough ceiling on output area; past it many browsers fail to encode. */
  const MAX_AREA = 200_000_000;
  /** Longest side of the cached bitmap the live preview is drawn from. */
  const PREVIEW_SIDE = 1600;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';
  const ENCODABLE: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const LABEL: Record<string, string> = {
    'image/jpeg': 'JPEG',
    'image/png': 'PNG',
    'image/webp': 'WebP',
  };

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#rot-dropzone', root)!;
  const loadError = $('#rot-load-error', root)!;
  const leftBtn = $<HTMLButtonElement>('#rot-left', root)!;
  const rightBtn = $<HTMLButtonElement>('#rot-right', root)!;
  const halfBtn = $<HTMLButtonElement>('#rot-180', root)!;
  const flipHBtn = $<HTMLButtonElement>('#rot-flip-h', root)!;
  const flipVBtn = $<HTMLButtonElement>('#rot-flip-v', root)!;
  const resetBtn = $<HTMLButtonElement>('#rot-reset', root)!;
  const angleRange = $<HTMLInputElement>('#rot-angle-range', root)!;
  const angleValue = $('#rot-angle-value', root)!;
  const angleInput = $<HTMLInputElement>('#rot-angle', root)!;
  const fitSel = $<HTMLSelectElement>('#rot-fit', root)!;
  const bgModeSel = $<HTMLSelectElement>('#rot-bg-mode', root)!;
  const bgInput = $<HTMLInputElement>('#rot-bg', root)!;
  const empty = $('#rot-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#rot-canvas', root)!;
  const stage = $('#rot-stage', root)!;
  const outSize = $('#rot-out-size', root)!;
  const inSize = $('#rot-in-size', root)!;
  const summary = $('#rot-summary', root)!;
  const formatSel = $<HTMLSelectElement>('#rot-format', root)!;
  const quality = $<HTMLInputElement>('#rot-quality', root)!;
  const qualityValue = $('#rot-quality-value', root)!;
  const downloadBtn = $<HTMLButtonElement>('#rot-download', root)!;
  const zipBtn = $<HTMLButtonElement>('#rot-zip', root)!;
  const clearBtn = $<HTMLButtonElement>('#rot-clear', root)!;
  const status = $('#rot-status', root)!;
  const errorEl = $('#rot-error', root)!;
  const list = $<HTMLUListElement>('#rot-list', root)!;
  const listEmpty = $('#rot-list-empty', root)!;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Entry {
    file: File;
    base: string;
    width: number;
    height: number;
    li: HTMLLIElement;
    previewBtn: HTMLButtonElement;
    saveBtn: HTMLButtonElement;
    info: HTMLElement;
  }

  /**
   * The whole transform is "mirror left-right (optional), then turn by
   * `angle` degrees clockwise". Any mix of turns and flips reduces to that.
   */
  let angle = 0;
  let mirrored = false;

  const entries: Entry[] = [];
  let current: Entry | null = null;
  let preview: ImageBitmap | null = null;
  let busy = false;
  let loadQueue: Promise<void> = Promise.resolve();
  let frame = 0;

  // ---------------------------------------------------------------------------
  // Geometry
  // ---------------------------------------------------------------------------

  /** Normalise to the range (-180, 180]. */
  function norm(deg: number): number {
    let a = ((deg % 360) + 360) % 360;
    if (a > 180) a -= 360;
    return Math.round(a * 1000) / 1000;
  }

  const isQuarter = (deg: number) => Math.abs(deg / 90 - Math.round(deg / 90)) < 1e-9;

  /** cos/sin with exact zeros and ones at quarter turns. */
  function trig(deg: number): { c: number; s: number } {
    if (isQuarter(deg)) {
      const q = ((Math.round(deg / 90) % 4) + 4) % 4;
      return { c: [1, 0, -1, 0][q]!, s: [0, 1, 0, -1][q]! };
    }
    const r = (deg * Math.PI) / 180;
    return { c: Math.cos(r), s: Math.sin(r) };
  }

  interface Plan {
    outW: number;
    outH: number;
    /** True for quarter turns, where every pixel lands on a pixel. */
    exact: boolean;
  }

  /** Output dimensions for a W x H source under the current settings. */
  function plan(W: number, H: number): Plan {
    if (isQuarter(angle)) {
      const odd = Math.abs(Math.round(angle / 90)) % 2 === 1;
      return { outW: odd ? H : W, outH: odd ? W : H, exact: true };
    }
    if (fitSel.value === 'crop') {
      // Split into the nearest quarter turn plus a residual tilt of at most
      // 45°, then find the largest frame of the quarter-turned shape that
      // still fits inside the tilted picture. Exactly ±45° keeps the
      // original orientation.
      const q = Math.sign(angle) * Math.floor((Math.abs(angle) + 45 - 1e-9) / 90);
      const odd = Math.abs(q) % 2 === 1;
      const bw = odd ? H : W;
      const bh = odd ? W : H;
      const r = ((angle - q * 90) * Math.PI) / 180;
      const c = Math.abs(Math.cos(r));
      const s = Math.abs(Math.sin(r));
      const k = Math.min(bw / (bw * c + bh * s), bh / (bw * s + bh * c));
      return {
        outW: Math.max(1, Math.floor(bw * k + 1e-6)),
        outH: Math.max(1, Math.floor(bh * k + 1e-6)),
        exact: false,
      };
    }
    const { c, s } = trig(angle);
    const ac = Math.abs(c);
    const as = Math.abs(s);
    return {
      outW: Math.max(1, Math.ceil(W * ac + H * as - 1e-6)),
      outH: Math.max(1, Math.ceil(W * as + H * ac - 1e-6)),
      exact: false,
    };
  }

  function fillColour(mime: string): string | null {
    if (bgModeSel.value === 'colour') return bgInput.value || '#ffffff';
    return mime === 'image/jpeg' ? bgInput.value || '#ffffff' : null;
  }

  /**
   * Paint `src`, drawn at drawW x drawH, centred in an outW x outH canvas
   * under the current turn and mirror. `smooth` is false only for exact
   * quarter turns at full size, where pixels map one to one.
   */
  function paint(
    ctx: CanvasRenderingContext2D,
    src: CanvasImageSource,
    drawW: number,
    drawH: number,
    outW: number,
    outH: number,
    fill: string | null,
    smooth: boolean
  ): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, outW, outH);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, outW, outH);
    }
    const { c, s } = trig(angle);
    ctx.imageSmoothingEnabled = smooth;
    ctx.imageSmoothingQuality = 'high';
    const m = mirrored ? -1 : 1;
    // x' = c·(m·x) − s·y + outW/2, y' = s·(m·x) + c·y + outH/2
    ctx.setTransform(c * m, s * m, -s, c, outW / 2, outH / 2);
    ctx.drawImage(src, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------------------------------------------------------------------
  // Labels
  // ---------------------------------------------------------------------------

  function angleLabel(a: number): string {
    const v = Number.isInteger(a) ? String(a) : a.toFixed(a * 10 === Math.round(a * 10) ? 1 : 2);
    return `${v.replace('-', '−')}°`;
  }

  /** Short form for the stat readout: "−12°", "90°, mirrored". */
  function shortLabel(): string {
    if (angle === 0 && !mirrored) return 'None';
    return `${angleLabel(angle)}${mirrored ? ', mirrored' : ''}`;
  }

  /** Long form for the preview's accessible name. */
  function transformLabel(): string {
    const parts: string[] = [];
    if (angle !== 0) {
      if (angle === 180) parts.push('turned 180°');
      else parts.push(`turned ${angleLabel(Math.abs(angle))} ${angle > 0 ? 'clockwise' : 'anticlockwise'}`);
    }
    if (mirrored) parts.push('mirrored');
    return parts.length ? parts.join(', ') : 'unchanged';
  }

  function outMime(file: File): string {
    if (formatSel.value !== 'keep') return formatSel.value;
    return ENCODABLE[file.type] ? file.type : 'image/png';
  }

  function outName(e: Entry, mime: string): string {
    return `${e.base}-rotated.${ENCODABLE[mime] ?? 'png'}`;
  }

  // ---------------------------------------------------------------------------
  // Decoding
  // ---------------------------------------------------------------------------

  async function decode(file: File): Promise<ImageBitmap> {
    // 'from-image' applies the EXIF orientation tag first, so a phone photo
    // is turned from the way it looks, not from its sideways sensor data.
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return await createImageBitmap(img);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }

  async function makePreview(bmp: ImageBitmap): Promise<{ bmp: ImageBitmap; k: number }> {
    const long = Math.max(bmp.width, bmp.height);
    if (long <= PREVIEW_SIDE) return { bmp, k: 1 };
    const k = PREVIEW_SIDE / long;
    try {
      const small = await createImageBitmap(bmp, {
        resizeWidth: Math.max(1, Math.round(bmp.width * k)),
        resizeHeight: Math.max(1, Math.round(bmp.height * k)),
        resizeQuality: 'high',
      });
      bmp.close();
      return { bmp: small, k };
    } catch {
      return { bmp, k: 1 };
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function drawPreview(): void {
    frame = 0;
    if (!current || !preview) return;
    const W = current.width;
    const H = current.height;
    const p = plan(W, H);
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(60, stage.clientWidth - pad * 2);
    const availH = Math.max(180, Math.min(window.innerHeight * 0.6, 640));
    const fit = Math.min(availW / p.outW, availH / p.outH, 4);
    const cssW = Math.max(1, Math.round(p.outW * fit));
    const cssH = Math.max(1, Math.round(p.outH * fit));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // k maps real output pixels to preview canvas pixels.
    const k = canvas.width / p.outW;
    paint(ctx, preview, W * k, H * k, canvas.width, canvas.height, fillColour(outMime(current.file)), true);
    outSize.textContent = `${p.outW} × ${p.outH}`;
    inSize.textContent = `${W} × ${H}`;
    canvas.setAttribute(
      'aria-label',
      `Preview of ${current.file.name || 'the image'}: ${transformLabel()}, ${p.outW} by ${p.outH} pixels`
    );
  }

  function schedule(): void {
    summary.textContent = shortLabel();
    syncAngleFields();
    if (!frame) frame = requestAnimationFrame(drawPreview);
  }

  function syncAngleFields(except?: HTMLInputElement): void {
    angleValue.textContent = angleLabel(angle);
    if (except !== angleRange) angleRange.value = String(angle);
    if (except !== angleInput) angleInput.value = String(angle);
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  async function render(e: Entry): Promise<Blob> {
    const bmp = await decode(e.file);
    try {
      const p = plan(bmp.width, bmp.height);
      if (p.outW > MAX_SIDE || p.outH > MAX_SIDE || p.outW * p.outH > MAX_AREA) {
        throw new Error(
          `The result would be ${p.outW} × ${p.outH} px, past the ${MAX_SIDE} px per side a browser canvas allows. Try Crop to fit, or shrink the image first.`
        );
      }
      const out = document.createElement('canvas');
      out.width = p.outW;
      out.height = p.outH;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('The browser could not create a canvas for this image.');
      const mime = outMime(e.file);
      paint(ctx, bmp, bmp.width, bmp.height, p.outW, p.outH, fillColour(mime), !p.exact);
      const q = mime === 'image/png' ? undefined : parseFloat(quality.value);
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, q));
      out.width = 0;
      out.height = 0;
      if (!blob || blob.size === 0) {
        throw new Error('The browser could not encode an image this large. Shrink it first, then rotate.');
      }
      return blob;
    } finally {
      bmp.close();
    }
  }

  function savedName(e: Entry, blob: Blob): string {
    const mime = ENCODABLE[blob.type] ? blob.type : 'image/png';
    return outName(e, mime);
  }

  function fallbackNote(e: Entry, blob: Blob): string {
    const wanted = outMime(e.file);
    if (blob.type === wanted || !ENCODABLE[blob.type]) return '';
    return ` This browser cannot write ${LABEL[wanted] ?? wanted}, so it was saved as ${LABEL[blob.type] ?? 'PNG'}.`;
  }

  async function downloadOne(e: Entry): Promise<void> {
    if (busy) return;
    busy = true;
    syncButtons();
    errorEl.textContent = '';
    status.textContent = `Rotating ${e.file.name || 'image'}…`;
    try {
      const blob = await render(e);
      const name = savedName(e, blob);
      downloadBlob(blob, name);
      status.textContent = `Saved ${name} (${formatBytes(blob.size)}).${fallbackNote(e, blob)}`;
    } catch (err) {
      status.textContent = '';
      errorEl.textContent = err instanceof Error ? err.message : 'Rotating this image failed.';
    } finally {
      busy = false;
      syncButtons();
    }
  }

  async function downloadZip(): Promise<void> {
    if (busy || entries.length === 0) return;
    if (entries.length === 1) {
      await downloadOne(entries[0]!);
      return;
    }
    busy = true;
    syncButtons();
    errorEl.textContent = '';
    const files: Record<string, Uint8Array> = {};
    const used = new Set<string>();
    const failed: string[] = [];
    let total = 0;
    try {
      const snapshot = entries.slice();
      for (let i = 0; i < snapshot.length; i++) {
        const e = snapshot[i]!;
        status.textContent = `Rotating ${i + 1} of ${snapshot.length}: ${e.file.name || 'image'}…`;
        try {
          const blob = await render(e);
          let name = savedName(e, blob);
          // Two files called photo.jpg must not overwrite each other.
          for (let n = 2; used.has(name.toLowerCase()); n++) {
            name = savedName(e, blob).replace(/(\.[a-z]+)$/, `-${n}$1`);
          }
          used.add(name.toLowerCase());
          files[name] = new Uint8Array(await blob.arrayBuffer());
          total += blob.size;
        } catch (err) {
          failed.push(`${e.file.name || 'image'} (${err instanceof Error ? err.message : 'failed'})`);
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      const count = Object.keys(files).length;
      if (count === 0) {
        status.textContent = '';
        errorEl.textContent = `None of the images could be rotated. ${failed.join(' ')}`;
        return;
      }
      status.textContent = `Packing ${count} images into a ZIP…`;
      const { zipSync } = await import('fflate');
      // JPEG, PNG and WebP are already compressed, so entries are stored as-is.
      const zipped = zipSync(files, { level: 0 });
      downloadBlob(new Blob([zipped as BlobPart], { type: 'application/zip' }), 'rotated-images.zip');
      status.textContent = `Saved rotated-images.zip: ${count} image${count === 1 ? '' : 's'}, ${formatBytes(total)} in all.`;
      if (failed.length) errorEl.textContent = `Left out: ${failed.join('; ')}`;
    } catch {
      status.textContent = '';
      errorEl.textContent = 'The ZIP could not be built. The browser may be short of memory, so save the images one at a time instead.';
    } finally {
      busy = false;
      syncButtons();
    }
  }

  // ---------------------------------------------------------------------------
  // Batch list
  // ---------------------------------------------------------------------------

  function syncButtons(): void {
    const has = !!current;
    for (const b of [leftBtn, rightBtn, halfBtn, flipHBtn, flipVBtn, resetBtn]) b.disabled = !has;
    downloadBtn.disabled = !has || busy;
    zipBtn.disabled = entries.length === 0 || busy;
    zipBtn.textContent = entries.length > 1 ? `Download all ${entries.length} as ZIP` : 'Download all as ZIP';
    clearBtn.disabled = entries.length === 0 || busy;
    for (const e of entries) e.saveBtn.disabled = busy;
    bgInput.disabled = bgModeSel.value !== 'colour' && formatSel.value !== 'image/jpeg' && !(current && outMime(current.file) === 'image/jpeg');
    quality.disabled = formatSel.value === 'image/png';
    listEmpty.hidden = entries.length > 0;
  }

  async function select(e: Entry): Promise<void> {
    if (current === e && preview) return;
    current = e;
    for (const x of entries) {
      x.li.setAttribute('aria-current', String(x === e));
      x.previewBtn.setAttribute('aria-pressed', String(x === e));
    }
    try {
      const bmp = await decode(e.file);
      if (current !== e) {
        bmp.close();
        return;
      }
      const small = await makePreview(bmp);
      if (current !== e) {
        small.bmp.close();
        return;
      }
      preview?.close();
      preview = small.bmp;
      empty.hidden = true;
      canvas.hidden = false;
      syncButtons();
      schedule();
    } catch {
      errorEl.textContent = `${e.file.name || 'That image'} could not be decoded for the preview.`;
    }
  }

  function makeRow(file: File, w: number, h: number): Entry {
    const li = document.createElement('li');
    const meta = document.createElement('div');
    meta.className = 'rot-row-meta';
    const name = document.createElement('strong');
    name.textContent = file.name || 'pasted image';
    const info = document.createElement('span');
    info.className = 'field-hint';
    info.textContent = `${w} × ${h} · ${formatBytes(file.size)}`;
    meta.append(name, info);
    const actions = document.createElement('div');
    actions.className = 'rot-row-actions';
    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'btn btn-ghost btn-sm';
    previewBtn.textContent = 'Preview';
    previewBtn.setAttribute('aria-pressed', 'false');
    previewBtn.setAttribute('aria-label', `Preview ${file.name || 'pasted image'}`);
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn-sm';
    saveBtn.textContent = 'Download';
    saveBtn.setAttribute('aria-label', `Download ${file.name || 'pasted image'} rotated`);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn btn-ghost btn-sm';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${file.name || 'pasted image'}`);
    actions.append(previewBtn, saveBtn, remove);
    li.append(meta, actions);
    const base = (file.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';
    const entry: Entry = { file, base, width: w, height: h, li, previewBtn, saveBtn, info };
    previewBtn.addEventListener('click', () => void select(entry));
    saveBtn.addEventListener('click', () => void downloadOne(entry));
    remove.addEventListener('click', () => removeEntry(entry));
    return entry;
  }

  function removeEntry(e: Entry): void {
    if (busy) return;
    const i = entries.indexOf(e);
    if (i < 0) return;
    entries.splice(i, 1);
    e.li.remove();
    if (current === e) {
      current = null;
      preview?.close();
      preview = null;
      const next = entries[Math.min(i, entries.length - 1)];
      if (next) void select(next);
      else showEmpty();
    }
    status.textContent = entries.length
      ? `${entries.length} image${entries.length === 1 ? '' : 's'} in the batch.`
      : 'Open one or more images to start.';
    syncButtons();
  }

  function showEmpty(): void {
    empty.hidden = false;
    canvas.hidden = true;
    outSize.textContent = '–';
    inSize.textContent = '–';
  }

  /** Read dimensions cheaply and reject what cannot be rotated. */
  async function admit(file: File): Promise<string | null> {
    const label = file.name || 'Pasted image';
    if (file.type && !file.type.startsWith('image/')) return `${label} is ${file.type}, not an image.`;
    if (file.type === 'image/svg+xml') return `${label} is an SVG. Convert it to PNG first, then rotate it.`;
    if (/\.(heic|heif)$/i.test(file.name) && !file.type) return `${label} is HEIC, which most browsers cannot open. Export it as JPEG first.`;
    if (file.size === 0) return `${label} is empty (0 bytes).`;
    if (file.size > MAX_BYTES) return `${label} is ${formatBytes(file.size)}, over the ${formatBytes(MAX_BYTES)} limit.`;
    let bmp: ImageBitmap;
    try {
      bmp = await decode(file);
    } catch {
      return `${label} could not be read as an image. It may be damaged, or a format this browser cannot open.`;
    }
    const w = bmp.width;
    const h = bmp.height;
    bmp.close();
    if (!w || !h) return `${label} has no pixel size.`;
    if (w > MAX_SIDE || h > MAX_SIDE) return `${label} is ${w} × ${h}, past the ${MAX_SIDE} px per side a browser canvas allows.`;
    if (entries.length >= MAX_FILES) return `${label} was skipped: a batch holds at most ${MAX_FILES} images.`;
    const entry = makeRow(file, w, h);
    entries.push(entry);
    list.append(entry.li);
    if (!current) await select(entry);
    return null;
  }

  function addFiles(files: File[]): void {
    loadError.textContent = '';
    errorEl.textContent = '';
    loadQueue = loadQueue.then(async () => {
      const problems: string[] = [];
      let added = 0;
      for (const f of files) {
        status.textContent = `Opening ${f.name || 'image'}…`;
        const problem = await admit(f);
        if (problem) problems.push(problem);
        else added++;
      }
      loadError.textContent = problems.join(' ');
      status.textContent = entries.length
        ? `${entries.length} image${entries.length === 1 ? '' : 's'} in the batch${added ? `, ${added} just added` : ''}. Settings apply to all of them.`
        : 'Open one or more images to start.';
      syncButtons();
    });
  }

  // ---------------------------------------------------------------------------
  // Transform controls
  // ---------------------------------------------------------------------------

  function turnBy(delta: number): void {
    angle = norm(angle + delta);
    schedule();
  }

  function flip(horizontal: boolean): void {
    // Mirroring the visible result: a left-right flip negates the turn; an
    // up-down flip is a left-right flip followed by a half turn.
    angle = norm(horizontal ? -angle : 180 - angle);
    mirrored = !mirrored;
    schedule();
  }

  leftBtn.addEventListener('click', () => turnBy(-90));
  rightBtn.addEventListener('click', () => turnBy(90));
  halfBtn.addEventListener('click', () => turnBy(180));
  flipHBtn.addEventListener('click', () => flip(true));
  flipVBtn.addEventListener('click', () => flip(false));
  resetBtn.addEventListener('click', () => {
    angle = 0;
    mirrored = false;
    schedule();
  });

  angleRange.addEventListener('input', () => {
    angle = norm(parseFloat(angleRange.value) || 0);
    summary.textContent = shortLabel();
    syncAngleFields(angleRange);
    if (!frame) frame = requestAnimationFrame(drawPreview);
  });

  angleInput.addEventListener('input', () => {
    const v = parseFloat(angleInput.value);
    if (angleInput.value.trim() === '' || !Number.isFinite(v)) return;
    angle = norm(v);
    summary.textContent = shortLabel();
    syncAngleFields(angleInput);
    if (!frame) frame = requestAnimationFrame(drawPreview);
  });
  angleInput.addEventListener('change', () => syncAngleFields());

  for (const el of [fitSel, bgModeSel, formatSel]) {
    el.addEventListener('change', () => {
      syncButtons();
      schedule();
    });
  }
  bgInput.addEventListener('input', schedule);
  quality.addEventListener('input', () => {
    qualityValue.textContent = parseFloat(quality.value).toFixed(2);
  });

  downloadBtn.addEventListener('click', () => {
    if (current) void downloadOne(current);
  });
  zipBtn.addEventListener('click', () => void downloadZip());
  clearBtn.addEventListener('click', () => {
    if (busy) return;
    entries.length = 0;
    list.replaceChildren();
    current = null;
    preview?.close();
    preview = null;
    loadError.textContent = '';
    errorEl.textContent = '';
    status.textContent = 'Open one or more images to start.';
    showEmpty();
    syncButtons();
  });

  wireDropzone(dropzone, addFiles, ACCEPT);

  document.addEventListener('paste', (e) => {
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && (t as HTMLInputElement).type !== 'range') return;
    e.preventDefault();
    addFiles(files);
  });

  let lastWidth = 0;
  new ResizeObserver(() => {
    const w = stage.clientWidth;
    if (w === lastWidth) return;
    lastWidth = w;
    if (current && preview && !frame) frame = requestAnimationFrame(drawPreview);
  }).observe(stage);

  if (typeof createImageBitmap !== 'function') {
    loadError.textContent = 'This browser lacks createImageBitmap, which the tool needs to read images. Try a current version of Chrome, Firefox, Safari or Edge.';
  }

  syncButtons();
}
