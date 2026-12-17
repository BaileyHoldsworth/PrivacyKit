import { $, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';

const root = document.querySelector<HTMLElement>('[data-tool="combine-images"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_FILES = 30;
  /** Mainstream browsers refuse canvases wider or taller than this. */
  const MAX_SIDE = 16384;
  /** Above this many pixels, phones and some desktops fail to encode. */
  const MAX_AREA = 100_000_000;
  /** Longest side of each cached preview bitmap. */
  const PREVIEW_SIDE = 900;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif';
  const GRIP =
    '<svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true" fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg>';

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#cmb-dropzone', root)!;
  const loadError = $('#cmb-load-error', root)!;
  const list = $<HTMLOListElement>('#cmb-list', root)!;
  const live = $('#cmb-live', root)!;
  const reverseBtn = $<HTMLButtonElement>('#cmb-reverse', root)!;
  const clearBtn = $<HTMLButtonElement>('#cmb-clear', root)!;
  const layoutSel = $<HTMLSelectElement>('#cmb-layout', root)!;
  const colsGroup = $('#cmb-cols-group', root)!;
  const colsInput = $<HTMLInputElement>('#cmb-cols', root)!;
  const matchSel = $<HTMLSelectElement>('#cmb-match', root)!;
  const matchLabel = $('#cmb-match-label', root)!;
  const alignSel = $<HTMLSelectElement>('#cmb-align', root)!;
  const gapInput = $<HTMLInputElement>('#cmb-gap', root)!;
  const gapValue = $('#cmb-gap-value', root)!;
  const outerInput = $<HTMLInputElement>('#cmb-outer', root)!;
  const bgModeSel = $<HTMLSelectElement>('#cmb-bg-mode', root)!;
  const bgInput = $<HTMLInputElement>('#cmb-bg', root)!;
  const limitSel = $<HTMLSelectElement>('#cmb-limit', root)!;
  const stage = $('#cmb-stage', root)!;
  const empty = $('#cmb-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#cmb-canvas', root)!;
  const outSize = $('#cmb-out-size', root)!;
  const mpEl = $('#cmb-mp', root)!;
  const countEl = $('#cmb-count', root)!;
  const sizeNote = $('#cmb-size-note', root)!;
  const formatSel = $<HTMLSelectElement>('#cmb-format', root)!;
  const quality = $<HTMLInputElement>('#cmb-quality', root)!;
  const qualityValue = $('#cmb-quality-value', root)!;
  const downloadBtn = $<HTMLButtonElement>('#cmb-download', root)!;
  const status = $('#cmb-status', root)!;
  const errorEl = $('#cmb-error', root)!;

  const SIZE_NOTE = sizeNote.textContent?.trim() ?? '';

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Item {
    id: number;
    file: File;
    name: string;
    w: number;
    h: number;
    preview: ImageBitmap;
    thumbUrl: string;
    li: HTMLLIElement;
  }

  interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
  }

  interface Layout {
    W: number;
    H: number;
    rects: Rect[];
    /** Final scale applied for the size limit (1 = full size). */
    scale: number;
    capped: 'none' | 'limit' | 'browser';
  }

  let items: Item[] = [];
  let nextId = 1;
  let busy = false;
  let frame = 0;
  let loadQueue: Promise<void> = Promise.resolve();

  // ---------------------------------------------------------------------------
  // Layout maths
  // ---------------------------------------------------------------------------

  function num(el: HTMLInputElement, fallback: number, lo: number, hi: number): number {
    const v = parseFloat(el.value);
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  }

  const placeIn = (space: number, size: number, align: string) =>
    align === 'start' ? 0 : align === 'end' ? space - size : (space - size) / 2;

  /** Positions for every image at full resolution, in output pixels. */
  function computeLayout(): Layout | null {
    if (items.length === 0) return null;
    const layout = layoutSel.value;
    const match = matchSel.value;
    const align = alignSel.value;
    const gap = num(gapInput, 0, 0, 2000);
    const outer = outerInput.checked ? gap : 0;

    // 1. Scale each image so the shared dimension matches.
    const byHeight = layout === 'horizontal';
    const dims = items.map((it) => ({ w: it.w, h: it.h }));
    if (match !== 'none') {
      const sides = dims.map((d) => (byHeight ? d.h : d.w));
      const target = match === 'max' ? Math.max(...sides) : Math.min(...sides);
      for (const d of dims) {
        const k = target / (byHeight ? d.h : d.w);
        d.w *= k;
        d.h *= k;
      }
    }

    // 2. Place them.
    const rects: Rect[] = [];
    let W = 0;
    let H = 0;
    if (layout === 'horizontal') {
      const rowH = Math.max(...dims.map((d) => d.h));
      let x = outer;
      for (const d of dims) {
        rects.push({ x, y: outer + placeIn(rowH, d.h, align), w: d.w, h: d.h });
        x += d.w + gap;
      }
      W = x - gap + outer;
      H = rowH + outer * 2;
    } else if (layout === 'vertical') {
      const colW = Math.max(...dims.map((d) => d.w));
      let y = outer;
      for (const d of dims) {
        rects.push({ x: outer + placeIn(colW, d.w, align), y, w: d.w, h: d.h });
        y += d.h + gap;
      }
      W = colW + outer * 2;
      H = y - gap + outer;
    } else {
      const cols = Math.round(num(colsInput, 2, 1, 10));
      const rows = Math.ceil(dims.length / cols);
      const colW = new Array<number>(Math.min(cols, dims.length)).fill(0);
      const rowH = new Array<number>(rows).fill(0);
      dims.forEach((d, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        colW[c] = Math.max(colW[c]!, d.w);
        rowH[r] = Math.max(rowH[r]!, d.h);
      });
      const colX: number[] = [];
      let x = outer;
      for (const w of colW) {
        colX.push(x);
        x += w + gap;
      }
      const rowY: number[] = [];
      let y = outer;
      for (const h of rowH) {
        rowY.push(y);
        y += h + gap;
      }
      dims.forEach((d, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        rects.push({
          x: colX[c]! + placeIn(colW[c]!, d.w, align),
          y: rowY[r]! + placeIn(rowH[r]!, d.h, align),
          w: d.w,
          h: d.h,
        });
      });
      W = x - gap + outer;
      H = y - gap + outer;
    }

    // 3. Apply the chosen limit and the browser's canvas ceiling.
    let scale = 1;
    let capped: Layout['capped'] = 'none';
    const limit = parseInt(limitSel.value, 10) || 0;
    const long = Math.max(W, H);
    if (limit && long > limit) {
      scale = limit / long;
      capped = 'limit';
    }
    const browserScale = Math.min(MAX_SIDE / long, Math.sqrt(MAX_AREA / (W * H)));
    if (browserScale < scale) {
      scale = browserScale;
      capped = 'browser';
    }
    return {
      W: Math.max(1, Math.round(W * scale)),
      H: Math.max(1, Math.round(H * scale)),
      rects: rects.map((r) => ({ x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale })),
      scale,
      capped,
    };
  }

  function bgFill(): string | null {
    if (bgModeSel.value === 'colour' || formatSel.value === 'image/jpeg') return bgInput.value || '#ffffff';
    return null;
  }

  /** Draw every image into ctx; `k` maps output pixels to canvas pixels. */
  async function paint(
    ctx: CanvasRenderingContext2D,
    lay: Layout,
    k: number,
    source: (it: Item) => Promise<{ img: CanvasImageSource; done: () => void }>
  ): Promise<void> {
    const f = bgFill();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (f) {
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < items.length; i++) {
      const r = lay.rects[i]!;
      // Round edges, not sizes, so neighbours meet with no hairline gap.
      const x0 = Math.round(r.x * k);
      const y0 = Math.round(r.y * k);
      const x1 = Math.round((r.x + r.w) * k);
      const y1 = Math.round((r.y + r.h) * k);
      const { img, done } = await source(items[i]!);
      try {
        ctx.drawImage(img, x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
      } finally {
        done();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Preview
  // ---------------------------------------------------------------------------

  function updateStats(lay: Layout | null): void {
    countEl.textContent = String(items.length);
    if (!lay) {
      outSize.textContent = '–';
      mpEl.textContent = '–';
      sizeNote.textContent = SIZE_NOTE;
      return;
    }
    outSize.textContent = `${lay.W} × ${lay.H}`;
    mpEl.textContent = ((lay.W * lay.H) / 1e6).toFixed(1);
    if (lay.capped === 'browser') {
      sizeNote.textContent = `Full size would pass the browser's canvas limits (16,384 px per side, 100 megapixels), so the result is scaled to ${(lay.scale * 100).toFixed(1)}%.`;
    } else if (lay.capped === 'limit') {
      sizeNote.textContent = `Scaled to ${(lay.scale * 100).toFixed(1)}% to keep the longest side at ${limitSel.value} px.`;
    } else {
      sizeNote.textContent = 'Full size: no image is shrunk beyond what Make sizes match asks for.';
    }
  }

  function drawPreview(): void {
    frame = 0;
    const lay = computeLayout();
    updateStats(lay);
    if (!lay) {
      canvas.hidden = true;
      empty.hidden = false;
      return;
    }
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(60, stage.clientWidth - pad * 2);
    const availH = Math.max(200, Math.min(window.innerHeight * 0.6, 620));
    const fit = Math.min(availW / lay.W, availH / lay.H, 1);
    const cssW = Math.max(1, Math.round(lay.W * fit));
    const cssH = Math.max(1, Math.round(lay.H * fit));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Preview bitmaps are already decoded, so this resolves synchronously
    // apart from the microtask hops.
    void paint(ctx, lay, canvas.width / lay.W, async (it) => ({ img: it.preview, done: () => {} }));
    canvas.hidden = false;
    empty.hidden = true;
    canvas.setAttribute('aria-label', `Preview of ${items.length} images combined, ${lay.W} by ${lay.H} pixels`);
  }

  function schedule(): void {
    syncControls();
    if (!frame) frame = requestAnimationFrame(drawPreview);
  }

  // ---------------------------------------------------------------------------
  // Controls
  // ---------------------------------------------------------------------------

  function syncControls(): void {
    const layout = layoutSel.value;
    colsGroup.hidden = layout !== 'grid';
    const byHeight = layout === 'horizontal';
    const side = byHeight ? 'height' : 'width';
    const small = byHeight ? 'shortest' : 'narrowest';
    const big = byHeight ? 'tallest' : 'widest';
    const opts = matchSel.options;
    opts[0]!.text = `${small[0]!.toUpperCase()}${small.slice(1)} ${side}, no enlarging`;
    opts[1]!.text = `${big[0]!.toUpperCase()}${big.slice(1)} ${side}`;
    matchLabel.textContent = layout === 'grid' ? 'Make sizes match (columns)' : 'Make sizes match';
    const alignOpts = alignSel.options;
    if (layout === 'vertical') {
      alignOpts[0]!.text = 'Left';
      alignOpts[2]!.text = 'Right';
    } else {
      alignOpts[0]!.text = layout === 'grid' ? 'Top left' : 'Top';
      alignOpts[2]!.text = layout === 'grid' ? 'Bottom right' : 'Bottom';
    }
    alignOpts[1]!.text = 'Centre';
    const gap = num(gapInput, 0, 0, 2000);
    gapValue.textContent = `${gap} px`;
    countEl.textContent = String(items.length);
    bgInput.disabled = bgModeSel.value === 'transparent' && formatSel.value !== 'image/jpeg';
    quality.disabled = formatSel.value !== 'image/jpeg';
    qualityValue.textContent = num(quality, 0.9, 0.4, 1).toFixed(2);
    downloadBtn.disabled = busy || items.length < 1;
    downloadBtn.textContent = items.length === 1 ? 'Download image' : 'Download combined image';
    reverseBtn.disabled = items.length < 2 || busy;
    clearBtn.disabled = items.length === 0 || busy;
    for (const [i, it] of items.entries()) {
      const [up, down] = Array.from(it.li.querySelectorAll<HTMLButtonElement>('.cmb-move'));
      if (up) up.disabled = i === 0;
      if (down) down.disabled = i === items.length - 1;
      const pos = it.li.querySelector('.cmb-pos');
      if (pos) pos.textContent = `${i + 1}. `;
    }
    if (items.length === 0) status.textContent = 'Add at least two images to combine them.';
    else if (items.length === 1) status.textContent = 'One image so far. Add another to combine them.';
  }

  // ---------------------------------------------------------------------------
  // List and reordering
  // ---------------------------------------------------------------------------

  function renderList(): void {
    list.replaceChildren(...items.map((it) => it.li));
  }

  function move(id: number, delta: number, focusSel?: string): void {
    const i = items.findIndex((x) => x.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= items.length || Math.abs(delta) !== 1) return;
    const it = items[i]!;
    const other = items[j]!;
    items[i] = other;
    items[j] = it;
    // Move the neighbour, never the row itself: detaching the row would drop
    // keyboard focus and end a pointer drag that is still in progress.
    if (delta < 0) list.insertBefore(other.li, it.li.nextSibling);
    else list.insertBefore(other.li, it.li);
    syncControls();
    if (focusSel) {
      const el = it.li.querySelector<HTMLButtonElement>(focusSel);
      if (el && !el.disabled) el.focus();
      else it.li.querySelector<HTMLElement>('.cmb-handle')?.focus();
    }
    live.textContent = `${it.name} moved to position ${j + 1} of ${items.length}.`;
    schedule();
  }

  function remove(id: number): void {
    const i = items.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [it] = items.splice(i, 1);
    it!.preview.close();
    URL.revokeObjectURL(it!.thumbUrl);
    renderList();
    live.textContent = `${it!.name} removed.`;
    if (items.length >= 2) status.textContent = `${items.length} images ready to combine.`;
    const next = items[Math.min(i, items.length - 1)];
    next?.li.querySelector<HTMLElement>('.cmb-handle')?.focus();
    schedule();
  }

  function makeRow(it: Omit<Item, 'li'>): HTMLLIElement {
    const li = document.createElement('li');
    li.dataset.id = String(it.id);
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'cmb-handle';
    handle.innerHTML = GRIP;
    handle.setAttribute('aria-label', `Reorder ${it.name}. Drag, or press the up and down arrow keys`);
    const thumb = document.createElement('img');
    thumb.className = 'cmb-thumb';
    thumb.src = it.thumbUrl;
    thumb.alt = '';
    thumb.decoding = 'async';
    const meta = document.createElement('div');
    meta.className = 'cmb-meta';
    const name = document.createElement('strong');
    const pos = document.createElement('span');
    pos.className = 'cmb-pos';
    name.append(pos, document.createTextNode(it.name));
    const info = document.createElement('span');
    info.className = 'field-hint';
    info.textContent = `${it.w} × ${it.h} · ${formatBytes(it.file.size)}`;
    meta.append(name, info);
    const actions = document.createElement('div');
    actions.className = 'cmb-actions';
    const mk = (text: string, cls: string, aria: string, fn: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', fn);
      return b;
    };
    actions.append(
      mk('Move up', 'btn btn-ghost btn-sm cmb-move cmb-up', `Move ${it.name} up`, () => move(it.id, -1, '.cmb-up')),
      mk('Move down', 'btn btn-ghost btn-sm cmb-move cmb-down', `Move ${it.name} down`, () => move(it.id, 1, '.cmb-down')),
      mk('Remove', 'btn btn-ghost btn-sm', `Remove ${it.name}`, () => remove(it.id))
    );
    li.append(handle, thumb, meta, actions);

    handle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        move(it.id, -1);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(it.id, 1);
      }
    });

    // Pointer dragging (mouse, pen and touch) on the handle.
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || busy) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      li.classList.add('is-dragging');
      const onMove = (ev: PointerEvent) => {
        const rows = items.map((x) => x.li);
        const idx = items.findIndex((x) => x.id === it.id);
        // Move past a neighbour once the pointer crosses its middle.
        const prev = rows[idx - 1];
        const next = rows[idx + 1];
        if (prev) {
          const b = prev.getBoundingClientRect();
          if (ev.clientY < b.top + b.height / 2) {
            move(it.id, -1);
            return;
          }
        }
        if (next) {
          const b = next.getBoundingClientRect();
          if (ev.clientY > b.top + b.height / 2) move(it.id, 1);
        }
      };
      const end = () => {
        li.classList.remove('is-dragging');
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
    return li;
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  async function decode(file: File): Promise<ImageBitmap> {
    try {
      // 'from-image' applies the EXIF orientation tag, so phone photos sit
      // upright in the combined picture.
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

  async function admit(file: File): Promise<string | null> {
    const label = file.name || 'Pasted image';
    if (file.type && !file.type.startsWith('image/')) return `${label} is ${file.type}, not an image.`;
    if (file.type === 'image/svg+xml') return `${label} is an SVG; convert it to PNG first.`;
    if (file.size === 0) return `${label} is empty (0 bytes).`;
    if (file.size > MAX_BYTES) return `${label} is ${formatBytes(file.size)}, over the ${formatBytes(MAX_BYTES)} limit.`;
    if (items.length >= MAX_FILES) return `${label} was skipped: at most ${MAX_FILES} images can be combined.`;
    let bmp: ImageBitmap;
    try {
      bmp = await decode(file);
    } catch {
      return `${label} could not be read as an image. It may be damaged, or in a format this browser cannot open (such as HEIC outside Safari).`;
    }
    const w = bmp.width;
    const h = bmp.height;
    if (!w || !h) {
      bmp.close();
      return `${label} has no pixel size.`;
    }
    if (w > MAX_SIDE || h > MAX_SIDE) {
      bmp.close();
      return `${label} is ${w} × ${h}, past the ${MAX_SIDE} px per side a browser canvas allows.`;
    }
    const preview = await shrink(bmp);
    const base = { id: nextId++, file, name: label, w, h, preview, thumbUrl: URL.createObjectURL(file) };
    const item: Item = { ...base, li: makeRow(base) };
    items.push(item);
    return null;
  }

  function addFiles(files: File[]): void {
    loadError.textContent = '';
    errorEl.textContent = '';
    loadQueue = loadQueue.then(async () => {
      const problems: string[] = [];
      for (const f of files) {
        status.textContent = `Opening ${f.name || 'image'}…`;
        const p = await admit(f);
        if (p) problems.push(p);
      }
      loadError.textContent = problems.join(' ');
      renderList();
      schedule();
      if (items.length >= 2) status.textContent = `${items.length} images ready to combine.`;
    });
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  downloadBtn.addEventListener('click', async () => {
    const lay = computeLayout();
    if (!lay || busy) return;
    busy = true;
    syncControls();
    errorEl.textContent = '';
    status.textContent = 'Combining at full size…';
    try {
      const out = document.createElement('canvas');
      out.width = lay.W;
      out.height = lay.H;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('The browser could not create a canvas this large.');
      let n = 0;
      // Decode one original at a time, so memory peaks at one full image.
      await paint(ctx, lay, 1, async (it) => {
        status.textContent = `Drawing image ${++n} of ${items.length}…`;
        const bmp = await decode(it.file);
        return { img: bmp, done: () => bmp.close() };
      });
      const mime = formatSel.value;
      const q = mime === 'image/jpeg' ? num(quality, 0.9, 0.4, 1) : undefined;
      status.textContent = 'Encoding…';
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, q));
      out.width = 0;
      out.height = 0;
      if (!blob || blob.size === 0) throw new Error('The browser could not encode an image this large. Choose a smaller Longest side.');
      const name = `combined-${lay.W}x${lay.H}.${mime === 'image/jpeg' ? 'jpg' : 'png'}`;
      downloadBlob(blob, name);
      status.textContent = `Saved ${name} (${formatBytes(blob.size)}).`;
    } catch (err) {
      status.textContent = '';
      errorEl.textContent = err instanceof Error ? err.message : 'Combining failed.';
    } finally {
      busy = false;
      syncControls();
    }
  });

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  wireDropzone(dropzone, addFiles, ACCEPT);

  document.addEventListener('paste', (e) => {
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    addFiles(files);
  });

  layoutSel.addEventListener('change', () => {
    // Top/bottom and left/right swap meaning between layouts; centre stays.
    schedule();
  });
  for (const el of [matchSel, alignSel, bgModeSel, limitSel, formatSel]) el.addEventListener('change', schedule);
  for (const el of [colsInput, gapInput, bgInput, quality]) el.addEventListener('input', schedule);
  outerInput.addEventListener('change', schedule);

  reverseBtn.addEventListener('click', () => {
    items.reverse();
    renderList();
    live.textContent = 'Order reversed.';
    schedule();
  });
  clearBtn.addEventListener('click', () => {
    if (busy) return;
    for (const it of items) {
      it.preview.close();
      URL.revokeObjectURL(it.thumbUrl);
    }
    items = [];
    renderList();
    loadError.textContent = '';
    errorEl.textContent = '';
    schedule();
  });

  let lastWidth = 0;
  new ResizeObserver(() => {
    const w = stage.clientWidth;
    if (w === lastWidth) return;
    lastWidth = w;
    if (items.length && !frame) frame = requestAnimationFrame(drawPreview);
  }).observe(stage);

  if (typeof createImageBitmap !== 'function') {
    loadError.textContent = 'This browser lacks createImageBitmap, which the tool needs to read images. Try a current version of Chrome, Firefox, Safari or Edge.';
  }

  syncControls();
}
