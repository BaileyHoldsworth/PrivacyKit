import { $, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';

const root = document.querySelector<HTMLElement>('[data-tool="image-splitter"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  /** Mainstream browsers refuse canvases wider or taller than this. */
  const MAX_SIDE = 16384;
  const MAX_GRID = 10;
  /** Ceiling on tiles in tile-size mode; past it the ZIP gets unwieldy. */
  const MAX_TILES = 400;
  const PREVIEW_SIDE = 1600;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';
  const ENCODABLE: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const LABEL: Record<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#spl-dropzone', root)!;
  const loadError = $('#spl-load-error', root)!;
  const presetSel = $<HTMLSelectElement>('#spl-preset', root)!;
  const modeSel = $<HTMLSelectElement>('#spl-mode', root)!;
  const gridGroup = $('#spl-grid-group', root)!;
  const sizeGroup = $('#spl-size-group', root)!;
  const rowsInput = $<HTMLInputElement>('#spl-rows', root)!;
  const colsInput = $<HTMLInputElement>('#spl-cols', root)!;
  const tileWInput = $<HTMLInputElement>('#spl-tile-w', root)!;
  const tileHInput = $<HTMLInputElement>('#spl-tile-h', root)!;
  const inputError = $('#spl-input-error', root)!;
  const orderSel = $<HTMLSelectElement>('#spl-order', root)!;
  const stage = $('#spl-stage', root)!;
  const empty = $('#spl-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#spl-canvas', root)!;
  const countEl = $('#spl-count', root)!;
  const tileSizeEl = $('#spl-tile-size', root)!;
  const imgSizeEl = $('#spl-img-size', root)!;
  const sizeNote = $('#spl-size-note', root)!;
  const formatSel = $<HTMLSelectElement>('#spl-format', root)!;
  const quality = $<HTMLInputElement>('#spl-quality', root)!;
  const qualityValue = $('#spl-quality-value', root)!;
  const downloadBtn = $<HTMLButtonElement>('#spl-download', root)!;
  const status = $('#spl-status', root)!;
  const errorEl = $('#spl-error', root)!;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Tile {
    row: number;
    col: number;
    x: number;
    y: number;
    w: number;
    h: number;
    /** 1-based position in the file names. */
    n: number;
  }

  interface Plan {
    rows: number;
    cols: number;
    tiles: Tile[];
  }

  let file: File | null = null;
  let imgW = 0;
  let imgH = 0;
  let preview: ImageBitmap | null = null;
  let baseName = 'image';
  let busy = false;
  let frame = 0;

  // ---------------------------------------------------------------------------
  // Planning
  // ---------------------------------------------------------------------------

  function readInt(el: HTMLInputElement): number | null {
    const v = Number(el.value);
    if (el.value.trim() === '' || !Number.isFinite(v)) return null;
    return Math.round(v);
  }

  /** Cut positions along one side: n pieces from size, or fixed steps. */
  function edgesByCount(size: number, n: number): number[] {
    const out: number[] = [];
    for (let i = 0; i <= n; i++) out.push(Math.round((i * size) / n));
    return out;
  }

  function edgesByStep(size: number, step: number): number[] {
    const out: number[] = [];
    for (let x = 0; x < size; x += step) out.push(x);
    out.push(size);
    return out;
  }

  function plan(): Plan | string {
    let xs: number[];
    let ys: number[];
    if (modeSel.value === 'size') {
      const tw = readInt(tileWInput);
      const th = readInt(tileHInput);
      if (!tw || !th || tw < 1 || th < 1) return 'Enter a tile width and height of at least 1 pixel.';
      if (!imgW) return '';
      const cols = Math.ceil(imgW / tw);
      const rows = Math.ceil(imgH / th);
      if (cols * rows > MAX_TILES) {
        return `${cols} × ${rows} = ${cols * rows} tiles is more than the ${MAX_TILES} this tool makes in one go. Choose a bigger tile size.`;
      }
      xs = edgesByStep(imgW, tw);
      ys = edgesByStep(imgH, th);
    } else {
      const rows = readInt(rowsInput);
      const cols = readInt(colsInput);
      if (!rows || !cols || rows < 1 || cols < 1 || rows > MAX_GRID || cols > MAX_GRID) {
        return `Rows and columns must each be a whole number from 1 to ${MAX_GRID}.`;
      }
      if (!imgW) return '';
      if (cols > imgW || rows > imgH) return `A ${imgW} × ${imgH} image cannot be cut into ${cols} columns and ${rows} rows of at least one pixel.`;
      xs = edgesByCount(imgW, cols);
      ys = edgesByCount(imgH, rows);
    }
    const cols = xs.length - 1;
    const rows = ys.length - 1;
    const tiles: Tile[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        tiles.push({ row: r, col: c, x: xs[c]!, y: ys[r]!, w: xs[c + 1]! - xs[c]!, h: ys[r + 1]! - ys[r]!, n: 0 });
      }
    }
    // Reading order numbers row by row; Instagram order is its exact reverse,
    // because each new post pushes the earlier ones along the grid.
    const reverse = orderSel.value === 'instagram';
    tiles.forEach((t, i) => (t.n = reverse ? tiles.length - i : i + 1));
    return { rows, cols, tiles };
  }

  function sizeLabel(values: number[]): string {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return lo === hi ? String(lo) : `${lo}–${hi}`;
  }

  // ---------------------------------------------------------------------------
  // Preview
  // ---------------------------------------------------------------------------

  function drawPreview(): void {
    frame = 0;
    const p = plan();
    if (typeof p === 'string') {
      inputError.textContent = p;
      downloadBtn.disabled = true;
      if (preview && p) {
        countEl.textContent = '–';
        tileSizeEl.textContent = '–';
      }
      return;
    }
    inputError.textContent = '';
    if (!preview || !file) return;
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(60, stage.clientWidth - pad * 2);
    const availH = Math.max(200, Math.min(window.innerHeight * 0.65, 680));
    const fit = Math.min(availW / imgW, availH / imgH, 4);
    const cssW = Math.max(1, Math.round(imgW * fit));
    const cssH = Math.max(1, Math.round(imgH * fit));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const k = canvas.width / imgW;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(preview, 0, 0, canvas.width, canvas.height);

    // Cut lines: a dark line under a light one reads on any photo.
    const lineW = Math.max(1, Math.round(dpr));
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (const t of p.tiles) {
      if (t.x > 0) xs.add(t.x);
      if (t.y > 0) ys.add(t.y);
    }
    for (const [colour, width] of [
      ['rgba(0, 0, 0, 0.55)', lineW * 3],
      ['rgba(255, 255, 255, 0.95)', lineW],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const x of xs) {
        const px = Math.round(x * k) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, canvas.height);
      }
      for (const y of ys) {
        const py = Math.round(y * k) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(canvas.width, py);
      }
      ctx.stroke();
    }

    // File numbers, when tiles are big enough on screen to hold them.
    const minTile = Math.min(...p.tiles.map((t) => Math.min(t.w, t.h))) * k;
    if (minTile >= 22 * dpr) {
      const r = Math.min(minTile * 0.22, 22 * dpr);
      ctx.font = `600 ${Math.round(r * 1.05)}px InterVariable, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of p.tiles) {
        const cx = (t.x + t.w / 2) * k;
        const cy = (t.y + t.h / 2) * k;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(t.n), cx, cy + r * 0.04);
      }
    }

    countEl.textContent = `${p.tiles.length} (${p.cols} × ${p.rows})`;
    tileSizeEl.textContent = `${sizeLabel(p.tiles.map((t) => t.w))} × ${sizeLabel(p.tiles.map((t) => t.h))}`;
    imgSizeEl.textContent = `${imgW} × ${imgH}`;
    const uneven = p.tiles.some((t) => t.w !== p.tiles[0]!.w || t.h !== p.tiles[0]!.h);
    if (modeSel.value === 'size' && uneven) {
      sizeNote.textContent = 'The image is not an exact multiple of the tile size, so the tiles on the right and bottom edges are smaller.';
    } else if (uneven) {
      sizeNote.textContent = `${imgW} × ${imgH} does not divide exactly, so tiles differ by at most one pixel. Crop to a multiple first for identical tiles.`;
    } else {
      sizeNote.textContent = 'Every tile is exactly the same size.';
    }
    canvas.setAttribute(
      'aria-label',
      `Preview of ${file.name || 'the image'} cut into ${p.cols} columns and ${p.rows} rows, numbered in ${orderSel.value === 'instagram' ? 'Instagram posting' : 'reading'} order`
    );
    downloadBtn.disabled = busy;
    downloadBtn.textContent = `Download ${p.tiles.length} tiles as ZIP`;
  }

  function schedule(): void {
    qualityValue.textContent = (parseFloat(quality.value) || 0.92).toFixed(2);
    quality.disabled = formatSel.value === 'image/png';
    gridGroup.hidden = modeSel.value !== 'grid';
    sizeGroup.hidden = modeSel.value !== 'size';
    if (!frame) frame = requestAnimationFrame(drawPreview);
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  async function decode(f: File): Promise<ImageBitmap> {
    try {
      // 'from-image' applies the EXIF orientation tag, so tiles are cut from
      // the picture as it looks, not from its sideways sensor data.
      return await createImageBitmap(f, { imageOrientation: 'from-image' });
    } catch {
      const url = URL.createObjectURL(f);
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

  async function loadFile(f: File): Promise<void> {
    loadError.textContent = '';
    errorEl.textContent = '';
    const label = f.name || 'Pasted image';
    if (f.type && !f.type.startsWith('image/')) {
      loadError.textContent = `${label} is ${f.type}, not an image.`;
      return;
    }
    if (f.type === 'image/svg+xml') {
      loadError.textContent = `${label} is an SVG. Convert it to PNG first, then split it.`;
      return;
    }
    if (f.size === 0) {
      loadError.textContent = `${label} is empty (0 bytes).`;
      return;
    }
    if (f.size > MAX_BYTES) {
      loadError.textContent = `${label} is ${formatBytes(f.size)}, over the ${formatBytes(MAX_BYTES)} limit.`;
      return;
    }
    status.textContent = `Opening ${label}…`;
    let bmp: ImageBitmap;
    try {
      bmp = await decode(f);
    } catch {
      status.textContent = file ? 'Kept the previous image.' : 'Open an image to split it.';
      loadError.textContent = `${label} could not be read as an image. It may be damaged, or in a format this browser cannot open (such as HEIC outside Safari).`;
      return;
    }
    if (bmp.width > MAX_SIDE || bmp.height > MAX_SIDE || !bmp.width || !bmp.height) {
      const dims = `${bmp.width} × ${bmp.height}`;
      bmp.close();
      status.textContent = file ? 'Kept the previous image.' : 'Open an image to split it.';
      loadError.textContent = `${label} is ${dims}, outside the 1 to ${MAX_SIDE} px per side a browser canvas allows.`;
      return;
    }
    imgW = bmp.width;
    imgH = bmp.height;
    let small = bmp;
    const long = Math.max(imgW, imgH);
    if (long > PREVIEW_SIDE) {
      const k = PREVIEW_SIDE / long;
      try {
        small = await createImageBitmap(bmp, {
          resizeWidth: Math.max(1, Math.round(imgW * k)),
          resizeHeight: Math.max(1, Math.round(imgH * k)),
          resizeQuality: 'high',
        });
        bmp.close();
      } catch {
        small = bmp;
      }
    }
    preview?.close();
    preview = small;
    file = f;
    baseName = (f.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';
    empty.hidden = true;
    canvas.hidden = false;
    status.textContent = `${label}: ${imgW} × ${imgH}, ${formatBytes(f.size)}.`;
    schedule();
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  function outMime(): string {
    if (formatSel.value !== 'keep') return formatSel.value;
    return file && ENCODABLE[file.type] ? file.type : 'image/png';
  }

  downloadBtn.addEventListener('click', async () => {
    if (!file || busy) return;
    const p = plan();
    if (typeof p === 'string') {
      errorEl.textContent = p;
      return;
    }
    busy = true;
    downloadBtn.disabled = true;
    errorEl.textContent = '';
    let bmp: ImageBitmap | null = null;
    try {
      status.textContent = 'Decoding the full-size image…';
      bmp = await decode(file);
      const mime = outMime();
      const q = mime === 'image/png' ? undefined : parseFloat(quality.value) || 0.92;
      const pad = String(p.tiles.length).length < 2 ? 2 : String(p.tiles.length).length;
      const files: Record<string, Uint8Array> = {};
      let total = 0;
      let actualMime = mime;
      const ordered = p.tiles.slice().sort((a, b) => a.n - b.n);
      const out = document.createElement('canvas');
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('The browser could not create a canvas.');
      for (const t of ordered) {
        status.textContent = `Cutting tile ${t.n} of ${ordered.length}…`;
        out.width = t.w;
        out.height = t.h;
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, t.w, t.h);
        } else {
          ctx.clearRect(0, 0, t.w, t.h);
        }
        // A straight copy of source pixels: no scaling, no smoothing.
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bmp, t.x, t.y, t.w, t.h, 0, 0, t.w, t.h);
        const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, q));
        if (!blob || blob.size === 0) throw new Error(`Tile ${t.n} could not be encoded.`);
        actualMime = ENCODABLE[blob.type] ? blob.type : 'image/png';
        const name = `${baseName}-${String(t.n).padStart(pad, '0')}-row${t.row + 1}-col${t.col + 1}.${ENCODABLE[actualMime]}`;
        files[name] = new Uint8Array(await blob.arrayBuffer());
        total += blob.size;
      }
      out.width = 0;
      out.height = 0;
      status.textContent = 'Packing the ZIP…';
      const { zipSync } = await import('fflate');
      const zipped = zipSync(files, { level: 0 });
      const zipName = `${baseName}-${p.cols}x${p.rows}${orderSel.value === 'instagram' ? '-instagram' : ''}.zip`;
      downloadBlob(new Blob([zipped as BlobPart], { type: 'application/zip' }), zipName);
      status.textContent = `Saved ${zipName}: ${ordered.length} tiles, ${formatBytes(total)} in all.${
        actualMime !== mime ? ` This browser cannot write ${LABEL[mime]}, so the tiles are ${LABEL[actualMime]}.` : ''
      }`;
    } catch (err) {
      status.textContent = '';
      errorEl.textContent =
        err instanceof Error && err.message ? err.message : 'The tiles could not be made. The browser may be short of memory.';
    } finally {
      bmp?.close();
      busy = false;
      schedule();
    }
  });

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  const PRESETS: Record<string, [number, number]> = {
    '3x3': [3, 3],
    '2x3': [2, 3],
    '1x3': [1, 3],
    '2x2': [2, 2],
    '1x2': [1, 2],
    '2x1': [2, 1],
  };

  presetSel.addEventListener('change', () => {
    const p = PRESETS[presetSel.value];
    if (p) {
      rowsInput.value = String(p[0]);
      colsInput.value = String(p[1]);
      modeSel.value = 'grid';
      // Profile grids are posted last tile first; a carousel is one post
      // whose slides run left to right.
      orderSel.value = presetSel.value === '3x3' || presetSel.value === '2x3' ? 'instagram' : 'reading';
    }
    schedule();
  });
  for (const el of [rowsInput, colsInput]) {
    el.addEventListener('input', () => {
      const match = Object.entries(PRESETS).find(([, [r, c]]) => String(r) === rowsInput.value && String(c) === colsInput.value);
      presetSel.value = match ? match[0] : 'custom';
      schedule();
    });
  }
  for (const el of [tileWInput, tileHInput, quality]) el.addEventListener('input', schedule);
  modeSel.addEventListener('change', () => {
    if (modeSel.value === 'size') presetSel.value = 'custom';
    schedule();
  });
  orderSel.addEventListener('change', schedule);
  formatSel.addEventListener('change', schedule);

  wireDropzone(dropzone, (files) => void loadFile(files[0]!), ACCEPT);
  document.addEventListener('paste', (e) => {
    const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith('image/'));
    if (!f) return;
    e.preventDefault();
    void loadFile(f);
  });

  let lastWidth = 0;
  new ResizeObserver(() => {
    const w = stage.clientWidth;
    if (w === lastWidth) return;
    lastWidth = w;
    if (preview && !frame) frame = requestAnimationFrame(drawPreview);
  }).observe(stage);

  if (typeof createImageBitmap !== 'function') {
    loadError.textContent = 'This browser lacks createImageBitmap, which the tool needs to read images. Try a current version of Chrome, Firefox, Safari or Edge.';
  }

  schedule();
}
