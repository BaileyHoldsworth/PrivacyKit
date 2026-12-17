import { $, $$, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';

const root = document.querySelector<HTMLElement>('[data-tool="image-watermark"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_LOGO_BYTES = 20 * 1024 * 1024;
  const MAX_FILES = 30;
  /** Mainstream browsers refuse canvases wider or taller than this. */
  const MAX_SIDE = 16384;
  /** Longest side of the cached bitmap the live preview is drawn from. */
  const PREVIEW_SIDE = 1600;
  /** Ceiling on tiles per photo; past it the spacing is widened. */
  const MAX_TILES = 3000;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';
  const ENCODABLE: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const LABEL: Record<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#wm-dropzone', root)!;
  const loadError = $('#wm-load-error', root)!;
  const kindSel = $<HTMLSelectElement>('#wm-kind', root)!;
  const textGroup = $('#wm-text-group', root)!;
  const imageGroup = $('#wm-image-group', root)!;
  const textInput = $<HTMLInputElement>('#wm-text', root)!;
  const fontSel = $<HTMLSelectElement>('#wm-font', root)!;
  const colourInput = $<HTMLInputElement>('#wm-colour', root)!;
  const sizeInput = $<HTMLInputElement>('#wm-size', root)!;
  const sizeValue = $('#wm-size-value', root)!;
  const boldInput = $<HTMLInputElement>('#wm-bold', root)!;
  const shadowInput = $<HTMLInputElement>('#wm-shadow', root)!;
  const logoDrop = $('#wm-logo-drop', root)!;
  const logoLabel = $('#wm-logo-label', root)!;
  const logoError = $('#wm-logo-error', root)!;
  const scaleInput = $<HTMLInputElement>('#wm-scale', root)!;
  const scaleValue = $('#wm-scale-value', root)!;
  const opacityInput = $<HTMLInputElement>('#wm-opacity', root)!;
  const opacityValue = $('#wm-opacity-value', root)!;
  const rotationInput = $<HTMLInputElement>('#wm-rotation', root)!;
  const rotationValue = $('#wm-rotation-value', root)!;
  const layoutSel = $<HTMLSelectElement>('#wm-layout', root)!;
  const singleGroup = $('#wm-single-group', root)!;
  const tileGroup = $('#wm-tile-group', root)!;
  const posInputs = $$<HTMLInputElement>('input[name="wm-pos"]', root);
  const marginInput = $<HTMLInputElement>('#wm-margin', root)!;
  const marginValue = $('#wm-margin-value', root)!;
  const gapInput = $<HTMLInputElement>('#wm-gap', root)!;
  const gapValue = $('#wm-gap-value', root)!;
  const stage = $('#wm-stage', root)!;
  const empty = $('#wm-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#wm-canvas', root)!;
  const previewNote = $('#wm-preview-note', root)!;
  const formatSel = $<HTMLSelectElement>('#wm-format', root)!;
  const quality = $<HTMLInputElement>('#wm-quality', root)!;
  const qualityValue = $('#wm-quality-value', root)!;
  const downloadBtn = $<HTMLButtonElement>('#wm-download', root)!;
  const zipBtn = $<HTMLButtonElement>('#wm-zip', root)!;
  const clearBtn = $<HTMLButtonElement>('#wm-clear', root)!;
  const status = $('#wm-status', root)!;
  const errorEl = $('#wm-error', root)!;
  const list = $<HTMLUListElement>('#wm-list', root)!;
  const listEmpty = $('#wm-list-empty', root)!;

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
  }

  interface Mark {
    kind: 'text' | 'image';
    text: string;
    font: string;
    bold: boolean;
    colour: string;
    size: number;
    shadow: boolean;
    scale: number;
    opacity: number;
    rotation: number;
    layout: 'single' | 'tile';
    pos: string;
    margin: number;
    gap: number;
  }

  const entries: Entry[] = [];
  let current: Entry | null = null;
  let preview: ImageBitmap | null = null;
  let logo: ImageBitmap | null = null;
  let logoName = '';
  let busy = false;
  let loadQueue: Promise<void> = Promise.resolve();
  let frame = 0;

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------

  function num(el: HTMLInputElement, fallback: number): number {
    const v = parseFloat(el.value);
    return Number.isFinite(v) ? v : fallback;
  }

  function readMark(): Mark {
    return {
      kind: kindSel.value === 'image' ? 'image' : 'text',
      text: textInput.value.trim(),
      font: fontSel.value,
      bold: boldInput.checked,
      colour: colourInput.value || '#ffffff',
      size: num(sizeInput, 6),
      shadow: shadowInput.checked,
      scale: num(scaleInput, 20),
      opacity: num(opacityInput, 55) / 100,
      rotation: num(rotationInput, 0),
      layout: layoutSel.value === 'tile' ? 'tile' : 'single',
      pos: posInputs.find((i) => i.checked)?.value ?? 'br',
      margin: num(marginInput, 4),
      gap: num(gapInput, 12),
    };
  }

  /** Why nothing can be drawn yet, or null when the mark is ready. */
  function markProblem(m: Mark): string | null {
    if (m.kind === 'text' && !m.text) return 'Type the watermark text to place it.';
    if (m.kind === 'image' && !logo) return 'Choose a logo image to place it.';
    return null;
  }

  function fontString(m: Mark, px: number): string {
    return `${m.bold ? 700 : 400} ${px}px ${m.font}`;
  }

  /** Make sure a web font is ready before a canvas draws with it. */
  async function ensureFont(m: Mark): Promise<void> {
    if (m.kind !== 'text' || !document.fonts?.load) return;
    try {
      await document.fonts.load(fontString(m, 48), m.text || 'A');
    } catch {
      // A missing font simply falls back to the next family in the stack.
    }
  }

  function relativeLuminance(hex: string): number {
    const n = parseInt(hex.replace('#', ''), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------

  /**
   * Draw the watermark onto a W x H picture already in `ctx`. Every length is
   * relative to the picture, so the preview (drawn small) and the export
   * (drawn full size) match exactly.
   */
  function drawMark(ctx: CanvasRenderingContext2D, W: number, H: number, m: Mark): number {
    const short = Math.min(W, H);
    ctx.save();
    ctx.globalAlpha = m.opacity;
    let mw: number;
    let mh: number;
    let paintOne: () => void;

    if (m.kind === 'text') {
      const px = Math.max(1, (short * m.size) / 100);
      ctx.font = fontString(m, px);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const t = ctx.measureText(m.text);
      const left = t.actualBoundingBoxLeft || 0;
      const right = t.actualBoundingBoxRight || t.width;
      const asc = t.actualBoundingBoxAscent || px * 0.75;
      const desc = t.actualBoundingBoxDescent || px * 0.2;
      mw = Math.max(1, left + right);
      mh = Math.max(1, asc + desc);
      // Centre the inked area (not the advance box) on the origin.
      const x0 = (left - right) / 2;
      const y0 = (asc - desc) / 2;
      ctx.fillStyle = m.colour;
      if (m.shadow) {
        const light = relativeLuminance(m.colour) > 0.4;
        ctx.shadowColor = light ? 'rgba(0, 0, 0, 0.55)' : 'rgba(255, 255, 255, 0.55)';
        ctx.shadowBlur = px * 0.14;
        ctx.shadowOffsetY = px * 0.03;
      }
      paintOne = () => ctx.fillText(m.text, x0, y0);
    } else {
      const lg = logo!;
      mw = Math.max(1, (W * m.scale) / 100);
      mh = Math.max(1, (mw * lg.height) / lg.width);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      paintOne = () => ctx.drawImage(lg, -mw / 2, -mh / 2, mw, mh);
    }

    const r = (m.rotation * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    // Bounding box of the rotated mark, used for placement and spacing.
    const bw = Math.abs(mw * c) + Math.abs(mh * s);
    const bh = Math.abs(mw * s) + Math.abs(mh * c);

    const at = (x: number, y: number) => {
      ctx.setTransform(c, s, -s, c, x, y);
      paintOne();
    };

    let count = 0;
    if (m.layout === 'single') {
      const gap = (short * m.margin) / 100;
      const col = m.pos[1];
      const row = m.pos[0];
      const x = col === 'l' ? gap + bw / 2 : col === 'r' ? W - gap - bw / 2 : W / 2;
      const y = row === 't' ? gap + bh / 2 : row === 'b' ? H - gap - bh / 2 : H / 2;
      at(x, y);
      count = 1;
    } else {
      const g = (short * m.gap) / 100;
      let stepX = bw + g;
      let stepY = bh + g;
      const est = (W / stepX + 2) * (H / stepY + 2);
      if (est > MAX_TILES) {
        const k = Math.sqrt(est / MAX_TILES);
        stepX *= k;
        stepY *= k;
      }
      // Centre the pattern so the margins left and right match.
      const cols = Math.ceil(W / stepX) + 2;
      const rows = Math.ceil(H / stepY) + 2;
      const ox = W / 2 - (cols / 2) * stepX;
      const oy = H / 2 - (rows / 2) * stepY;
      for (let j = 0; j <= rows; j++) {
        const shift = j % 2 ? stepX / 2 : 0;
        for (let i = 0; i <= cols; i++) {
          at(ox + i * stepX + shift, oy + j * stepY);
          count++;
        }
      }
    }
    ctx.restore();
    return count;
  }

  function drawPreview(): void {
    frame = 0;
    if (!current || !preview) return;
    const W = current.width;
    const H = current.height;
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(60, stage.clientWidth - pad * 2);
    const availH = Math.max(200, Math.min(window.innerHeight * 0.65, 680));
    const fit = Math.min(availW / W, availH / H, 3);
    const cssW = Math.max(1, Math.round(W * fit));
    const cssH = Math.max(1, Math.round(H * fit));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(preview, 0, 0, canvas.width, canvas.height);
    const m = readMark();
    const problem = markProblem(m);
    if (problem) {
      previewNote.textContent = problem;
    } else {
      const n = drawMark(ctx, canvas.width, canvas.height, m);
      previewNote.textContent =
        m.layout === 'tile'
          ? `${n} tiles on this ${W} × ${H} photo.`
          : `One mark on this ${W} × ${H} photo.`;
    }
    canvas.setAttribute('aria-label', `Preview of ${current.file.name || 'the photo'} with the watermark, ${W} by ${H} pixels`);
  }

  function schedule(): void {
    syncLabels();
    syncButtons();
    if (!frame) frame = requestAnimationFrame(drawPreview);
  }

  function syncLabels(): void {
    sizeValue.textContent = `${num(sizeInput, 6)}%`;
    scaleValue.textContent = `${num(scaleInput, 20)}%`;
    opacityValue.textContent = `${num(opacityInput, 55)}%`;
    rotationValue.textContent = `${String(num(rotationInput, 0)).replace('-', '−')}°`;
    marginValue.textContent = `${num(marginInput, 4)}%`;
    gapValue.textContent = `${num(gapInput, 12)}%`;
    qualityValue.textContent = num(quality, 0.9).toFixed(2);
  }

  // ---------------------------------------------------------------------------
  // Decoding
  // ---------------------------------------------------------------------------

  async function decode(file: File): Promise<ImageBitmap> {
    try {
      // 'from-image' applies the EXIF orientation tag, so a portrait phone
      // photo is marked the right way up.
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

  async function shrink(bmp: ImageBitmap): Promise<ImageBitmap> {
    const long = Math.max(bmp.width, bmp.height);
    if (long <= PREVIEW_SIDE) return bmp;
    const k = PREVIEW_SIDE / long;
    try {
      const small = await createImageBitmap(bmp, {
        resizeWidth: Math.max(1, Math.round(bmp.width * k)),
        resizeHeight: Math.max(1, Math.round(bmp.height * k)),
        resizeQuality: 'high',
      });
      bmp.close();
      return small;
    } catch {
      return bmp;
    }
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  function outMime(file: File): string {
    if (formatSel.value !== 'keep') return formatSel.value;
    return ENCODABLE[file.type] ? file.type : 'image/png';
  }

  function savedName(e: Entry, blob: Blob): string {
    const mime = ENCODABLE[blob.type] ? blob.type : 'image/png';
    return `${e.base}-watermarked.${ENCODABLE[mime]}`;
  }

  async function render(e: Entry, m: Mark): Promise<Blob> {
    const bmp = await decode(e.file);
    try {
      const out = document.createElement('canvas');
      out.width = bmp.width;
      out.height = bmp.height;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('The browser could not create a canvas for this photo.');
      const mime = outMime(e.file);
      if (mime === 'image/jpeg') {
        // JPEG has no transparency: flatten see-through areas onto white.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
      }
      ctx.drawImage(bmp, 0, 0);
      drawMark(ctx, out.width, out.height, m);
      const q = mime === 'image/png' ? undefined : num(quality, 0.9);
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, q));
      out.width = 0;
      out.height = 0;
      if (!blob || blob.size === 0) throw new Error('The browser could not encode a photo this large.');
      return blob;
    } finally {
      bmp.close();
    }
  }

  function fallbackNote(e: Entry, blob: Blob): string {
    const wanted = outMime(e.file);
    if (blob.type === wanted || !ENCODABLE[blob.type]) return '';
    return ` This browser cannot write ${LABEL[wanted] ?? wanted}, so it was saved as ${LABEL[blob.type] ?? 'PNG'}.`;
  }

  async function downloadOne(e: Entry): Promise<void> {
    if (busy) return;
    const m = readMark();
    const problem = markProblem(m);
    if (problem) {
      errorEl.textContent = problem;
      return;
    }
    busy = true;
    syncButtons();
    errorEl.textContent = '';
    status.textContent = `Marking ${e.file.name || 'photo'}…`;
    try {
      await ensureFont(m);
      const blob = await render(e, m);
      const name = savedName(e, blob);
      downloadBlob(blob, name);
      status.textContent = `Saved ${name} (${formatBytes(blob.size)}).${fallbackNote(e, blob)}`;
    } catch (err) {
      status.textContent = '';
      errorEl.textContent = err instanceof Error ? err.message : 'Watermarking this photo failed.';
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
    const m = readMark();
    const problem = markProblem(m);
    if (problem) {
      errorEl.textContent = problem;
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
      await ensureFont(m);
      const snapshot = entries.slice();
      for (let i = 0; i < snapshot.length; i++) {
        const e = snapshot[i]!;
        status.textContent = `Marking ${i + 1} of ${snapshot.length}: ${e.file.name || 'photo'}…`;
        try {
          const blob = await render(e, m);
          const first = savedName(e, blob);
          let name = first;
          for (let n = 2; used.has(name.toLowerCase()); n++) name = first.replace(/(\.[a-z]+)$/, `-${n}$1`);
          used.add(name.toLowerCase());
          files[name] = new Uint8Array(await blob.arrayBuffer());
          total += blob.size;
        } catch (err) {
          failed.push(`${e.file.name || 'photo'} (${err instanceof Error ? err.message : 'failed'})`);
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      const count = Object.keys(files).length;
      if (count === 0) {
        status.textContent = '';
        errorEl.textContent = `None of the photos could be marked. ${failed.join(' ')}`;
        return;
      }
      status.textContent = `Packing ${count} photos into a ZIP…`;
      const { zipSync } = await import('fflate');
      // Already-compressed image formats are stored, not deflated again.
      const zipped = zipSync(files, { level: 0 });
      downloadBlob(new Blob([zipped as BlobPart], { type: 'application/zip' }), 'watermarked-photos.zip');
      status.textContent = `Saved watermarked-photos.zip: ${count} photo${count === 1 ? '' : 's'}, ${formatBytes(total)} in all.`;
      if (failed.length) errorEl.textContent = `Left out: ${failed.join('; ')}`;
    } catch {
      status.textContent = '';
      errorEl.textContent = 'The ZIP could not be built. The browser may be short of memory, so save the photos one at a time instead.';
    } finally {
      busy = false;
      syncButtons();
    }
  }

  // ---------------------------------------------------------------------------
  // Batch list
  // ---------------------------------------------------------------------------

  function syncButtons(): void {
    const ready = !markProblem(readMark());
    downloadBtn.disabled = !current || busy || !ready;
    zipBtn.disabled = entries.length === 0 || busy || !ready;
    zipBtn.textContent = entries.length > 1 ? `Download all ${entries.length} as ZIP` : 'Download all as ZIP';
    clearBtn.disabled = entries.length === 0 || busy;
    for (const e of entries) e.saveBtn.disabled = busy || !ready;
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
      const bmp = await shrink(await decode(e.file));
      if (current !== e) {
        bmp.close();
        return;
      }
      preview?.close();
      preview = bmp;
      empty.hidden = true;
      canvas.hidden = false;
      schedule();
    } catch {
      errorEl.textContent = `${e.file.name || 'That photo'} could not be decoded for the preview.`;
    }
  }

  function makeRow(file: File, w: number, h: number): Entry {
    const label = file.name || 'pasted image';
    const li = document.createElement('li');
    const meta = document.createElement('div');
    meta.className = 'wm-row-meta';
    const name = document.createElement('strong');
    name.textContent = label;
    const info = document.createElement('span');
    info.className = 'field-hint';
    info.textContent = `${w} × ${h} · ${formatBytes(file.size)}`;
    meta.append(name, info);
    const actions = document.createElement('div');
    actions.className = 'wm-row-actions';
    const mk = (text: string, cls: string, aria: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      b.setAttribute('aria-label', aria);
      return b;
    };
    const previewBtn = mk('Preview', 'btn btn-ghost btn-sm', `Preview ${label}`);
    previewBtn.setAttribute('aria-pressed', 'false');
    const saveBtn = mk('Download', 'btn btn-sm', `Download ${label} with the watermark`);
    const remove = mk('Remove', 'btn btn-ghost btn-sm', `Remove ${label}`);
    actions.append(previewBtn, saveBtn, remove);
    li.append(meta, actions);
    const base = (file.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';
    const entry: Entry = { file, base, width: w, height: h, li, previewBtn, saveBtn };
    previewBtn.addEventListener('click', () => void select(entry));
    saveBtn.addEventListener('click', () => void downloadOne(entry));
    remove.addEventListener('click', () => removeEntry(entry));
    return entry;
  }

  function showEmpty(): void {
    empty.hidden = false;
    canvas.hidden = true;
    previewNote.textContent = '';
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
      ? `${entries.length} photo${entries.length === 1 ? '' : 's'} in the batch.`
      : 'Open one or more photos to start.';
    syncButtons();
  }

  async function admit(file: File): Promise<string | null> {
    const label = file.name || 'Pasted image';
    if (file.type && !file.type.startsWith('image/')) return `${label} is ${file.type}, not an image.`;
    if (file.type === 'image/svg+xml') return `${label} is an SVG. Convert it to PNG first; SVG works fine as a logo, though.`;
    if (file.size === 0) return `${label} is empty (0 bytes).`;
    if (file.size > MAX_BYTES) return `${label} is ${formatBytes(file.size)}, over the ${formatBytes(MAX_BYTES)} limit.`;
    if (entries.length >= MAX_FILES) return `${label} was skipped: a batch holds at most ${MAX_FILES} photos.`;
    let bmp: ImageBitmap;
    try {
      bmp = await decode(file);
    } catch {
      return `${label} could not be read as an image. It may be damaged, or in a format this browser cannot open (such as HEIC outside Safari).`;
    }
    const w = bmp.width;
    const h = bmp.height;
    bmp.close();
    if (!w || !h) return `${label} has no pixel size.`;
    if (w > MAX_SIDE || h > MAX_SIDE) return `${label} is ${w} × ${h}, past the ${MAX_SIDE} px per side a browser canvas allows.`;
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
        status.textContent = `Opening ${f.name || 'photo'}…`;
        const problem = await admit(f);
        if (problem) problems.push(problem);
        else added++;
      }
      loadError.textContent = problems.join(' ');
      status.textContent = entries.length
        ? `${entries.length} photo${entries.length === 1 ? '' : 's'} in the batch${added ? `, ${added} just added` : ''}. One watermark setting applies to all.`
        : 'Open one or more photos to start.';
      syncButtons();
    });
  }

  async function loadLogo(file: File): Promise<void> {
    logoError.textContent = '';
    if (file.type && !file.type.startsWith('image/')) {
      logoError.textContent = `${file.name} is not an image.`;
      return;
    }
    if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
      logoError.textContent = file.size === 0 ? `${file.name} is empty.` : `Logos are limited to ${formatBytes(MAX_LOGO_BYTES)}.`;
      return;
    }
    try {
      const bmp = await decode(file);
      if (!bmp.width || !bmp.height) throw new Error('no size');
      logo?.close();
      // Logos far larger than any photo only cost memory.
      logo = bmp.width > 4096 || bmp.height > 4096 ? await shrinkTo(bmp, 4096) : bmp;
      logoName = file.name || 'pasted logo';
      logoLabel.textContent = `Logo: ${logoName} (${bmp.width} × ${bmp.height}). Choose another`;
      schedule();
    } catch {
      logoError.textContent = `${file.name || 'That file'} could not be opened as an image. An SVG without a width and height cannot be sized; export it as PNG.`;
    }
  }

  async function shrinkTo(bmp: ImageBitmap, side: number): Promise<ImageBitmap> {
    const k = side / Math.max(bmp.width, bmp.height);
    const small = await createImageBitmap(bmp, {
      resizeWidth: Math.max(1, Math.round(bmp.width * k)),
      resizeHeight: Math.max(1, Math.round(bmp.height * k)),
      resizeQuality: 'high',
    });
    bmp.close();
    return small;
  }

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  function syncGroups(): void {
    const isText = kindSel.value !== 'image';
    textGroup.hidden = !isText;
    imageGroup.hidden = isText;
    const tile = layoutSel.value === 'tile';
    singleGroup.hidden = tile;
    tileGroup.hidden = !tile;
  }

  kindSel.addEventListener('change', () => {
    syncGroups();
    schedule();
  });
  layoutSel.addEventListener('change', () => {
    syncGroups();
    schedule();
  });
  fontSel.addEventListener('change', () => {
    void ensureFont(readMark()).then(schedule);
    schedule();
  });
  boldInput.addEventListener('change', () => {
    void ensureFont(readMark()).then(schedule);
    schedule();
  });
  for (const el of [textInput, colourInput, sizeInput, scaleInput, opacityInput, rotationInput, marginInput, gapInput]) {
    el.addEventListener('input', schedule);
  }
  for (const el of [shadowInput, ...posInputs]) el.addEventListener('change', schedule);
  formatSel.addEventListener('change', syncButtons);
  quality.addEventListener('input', syncLabels);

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
    status.textContent = 'Open one or more photos to start.';
    showEmpty();
    syncButtons();
  });

  wireDropzone(dropzone, addFiles, ACCEPT);
  wireDropzone(logoDrop, (files) => void loadLogo(files[0]!), 'image/*');

  document.addEventListener('paste', (e) => {
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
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
    loadError.textContent = 'This browser lacks createImageBitmap, which the tool needs to read photos. Try a current version of Chrome, Firefox, Safari or Edge.';
  }

  syncGroups();
  syncLabels();
  syncButtons();
  void ensureFont(readMark());
}
