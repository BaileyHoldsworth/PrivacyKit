import type { PDFDocumentProxy } from 'pdfjs-dist';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { openForEditing, pageFrame, parsePageRanges, readBytes, renderPage, withSuffix, type PdfLib } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="crop-pdf"]');

type Unit = 'mm' | 'in' | 'pt';
type Edge = 't' | 'r' | 'b' | 'l';
type Margins = Record<Edge, number>;

/** Points per unit. */
const PER: Record<Unit, number> = { mm: 72 / 25.4, in: 72, pt: 1 };
/** Smallest crop box allowed, in points (about 6 mm). */
const MIN = 18;

if (root) {
  const dropzone = $('#cpdf-dropzone', root)!;
  const dropTitle = $('#cpdf-drop-title', root)!;
  const statName = $('#cpdf-stat-name', root)!;
  const sizeLabel = $('#cpdf-size-label', root)!;
  const statSize = $('#cpdf-stat-size', root)!;
  const statCrop = $('#cpdf-stat-crop', root)!;
  const errorEl = $('#cpdf-error', root)!;
  const prevBtn = $<HTMLButtonElement>('#cpdf-prev', root)!;
  const nextBtn = $<HTMLButtonElement>('#cpdf-next', root)!;
  const pageLabel = $('#cpdf-page-label', root)!;
  const viewport = $('#cpdf-viewport', root)!;
  const stage = $('#cpdf-stage', root)!;
  const sheet = $('#cpdf-sheet', root)!;
  const box = $('#cpdf-box', root)!;
  const dim = $('#cpdf-dim', root)!;
  const placeholder = $('#cpdf-placeholder', root)!;
  const inputs: Record<Edge, HTMLInputElement> = {
    t: $<HTMLInputElement>('#cpdf-top', root)!,
    r: $<HTMLInputElement>('#cpdf-right', root)!,
    b: $<HTMLInputElement>('#cpdf-bottom', root)!,
    l: $<HTMLInputElement>('#cpdf-left', root)!,
  };
  const unitSel = $<HTMLSelectElement>('#cpdf-unit', root)!;
  const marginError = $('#cpdf-margin-error', root)!;
  const fitBtn = $<HTMLButtonElement>('#cpdf-fit', root)!;
  const resetBtn = $<HTMLButtonElement>('#cpdf-reset', root)!;
  const scopeSel = $<HTMLSelectElement>('#cpdf-scope', root)!;
  const rangeField = $('#cpdf-range-field', root)!;
  const rangeInput = $<HTMLInputElement>('#cpdf-range', root)!;
  const rangeError = $('#cpdf-range-error', root)!;
  const mediaBox = $<HTMLInputElement>('#cpdf-media', root)!;
  const saveBtn = $<HTMLButtonElement>('#cpdf-save', root)!;
  const clearBtn = $<HTMLButtonElement>('#cpdf-clear', root)!;
  const statusEl = $('#cpdf-status', root)!;
  const IDLE_STATUS = statusEl.textContent?.trim() ?? '';

  let gen = 0;
  let renderGen = 0;
  let busy = false;
  let lib: PdfLib | null = null;
  let bytes: Uint8Array | null = null;
  let view: PDFDocumentProxy | null = null;
  let fileName = '';
  /** Displayed size (after CropBox and /Rotate) of every page, in points. */
  let frames: { w: number; h: number }[] = [];
  let current = 1;
  let margins: Margins = { t: 0, r: 0, b: 0, l: 0 };
  let unit: Unit = 'mm';

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const decimals = () => (unit === 'in' ? 2 : 1);
  const toUnit = (pt: number) => Number((pt / PER[unit]).toFixed(decimals()));
  const fmtSize = (w: number, h: number) => {
    const d = unit === 'in' ? 2 : unit === 'mm' ? 0 : 0;
    return `${(w / PER[unit]).toFixed(d)} × ${(h / PER[unit]).toFixed(d)} ${unit}`;
  };
  const frame = () => frames[current - 1] ?? { w: 612, h: 792 };

  // ---------- Margins, box and readouts ----------

  /** Margins clamped so at least MIN points of the current page stay visible. */
  function clamped(m: Margins, f = frame()): Margins {
    const c = { ...m };
    for (const k of ['t', 'r', 'b', 'l'] as Edge[]) c[k] = Math.max(0, c[k]);
    if (c.l + c.r > f.w - MIN) {
      const over = c.l + c.r - (f.w - MIN);
      const share = c.l / (c.l + c.r || 1);
      c.l -= over * share;
      c.r -= over * (1 - share);
    }
    if (c.t + c.b > f.h - MIN) {
      const over = c.t + c.b - (f.h - MIN);
      const share = c.t / (c.t + c.b || 1);
      c.t -= over * share;
      c.b -= over * (1 - share);
    }
    return c;
  }

  function drawBox(): void {
    const f = frame();
    const m = clamped(margins, f);
    for (const el of [box, dim]) {
      el.style.left = `${(m.l / f.w) * 100}%`;
      el.style.top = `${(m.t / f.h) * 100}%`;
      el.style.width = `${((f.w - m.l - m.r) / f.w) * 100}%`;
      el.style.height = `${((f.h - m.t - m.b) / f.h) * 100}%`;
    }
    sizeLabel.textContent = frames.length > 1 ? `Page ${current} size` : 'Page size';
    statSize.textContent = frames.length ? fmtSize(f.w, f.h) : '–';
    statCrop.textContent = frames.length ? fmtSize(f.w - m.l - m.r, f.h - m.t - m.b) : '–';
  }

  function syncInputs(): void {
    for (const k of ['t', 'r', 'b', 'l'] as Edge[]) inputs[k].value = String(toUnit(margins[k]));
    marginError.textContent = '';
  }

  const isZero = () => margins.t + margins.r + margins.b + margins.l < 0.01;

  function readInputs(): void {
    const next = { ...margins };
    for (const k of ['t', 'r', 'b', 'l'] as Edge[]) {
      const raw = inputs[k].value.trim();
      const v = raw === '' ? 0 : Number(raw);
      if (!Number.isFinite(v) || v < 0) {
        marginError.textContent = 'Margins must be numbers of zero or more.';
        return;
      }
      next[k] = v * PER[unit];
    }
    const f = frame();
    if (next.l + next.r > f.w - MIN || next.t + next.b > f.h - MIN) {
      marginError.textContent = `Those margins leave less than ${toUnit(MIN)} ${unit} of page ${current}, which is ${fmtSize(f.w, f.h)}. Make them smaller.`;
      return;
    }
    marginError.textContent = '';
    margins = next;
    drawBox();
    refresh();
    idleStatus();
  }

  // ---------- Preview ----------

  async function drawPage(): Promise<void> {
    if (!view) return;
    const my = ++renderGen;
    pageLabel.textContent = `Page ${current} of ${frames.length}`;
    prevBtn.disabled = current <= 1;
    nextBtn.disabled = current >= frames.length;
    try {
      const page = await view.getPage(current);
      const base = page.getViewport({ scale: 1 });
      const availW = Math.max(160, viewport.clientWidth - 32);
      const availH = Math.max(240, Math.min(window.innerHeight * 0.7, 760));
      const s = Math.min(availW / base.width, availH / base.height);
      const canvas = await renderPage(page, s * Math.min(2, window.devicePixelRatio || 1), { maxPixels: 8_000_000 });
      page.cleanup();
      if (my !== renderGen) return;
      stage.style.width = `${Math.round(base.width * s)}px`;
      stage.style.height = `${Math.round(base.height * s)}px`;
      canvas.setAttribute('aria-hidden', 'true');
      sheet.replaceChildren(canvas);
      stage.hidden = false;
      placeholder.hidden = true;
      drawBox();
    } catch {
      if (my !== renderGen) return;
      stage.hidden = true;
      placeholder.hidden = false;
      placeholder.textContent = `Page ${current} couldn’t be drawn, but the margin fields still work.`;
    }
  }

  // ---------- Dragging ----------

  interface Drag {
    mode: 'move' | 'resize' | 'draw';
    handle: string;
    startX: number;
    startY: number;
    from: Margins;
    id: number;
  }
  let drag: Drag | null = null;

  /** Pointer position in page points, origin top-left of the displayed page. */
  function toPt(e: PointerEvent): { x: number; y: number } {
    const r = stage.getBoundingClientRect();
    const f = frame();
    return {
      x: Math.min(f.w, Math.max(0, ((e.clientX - r.left) / r.width) * f.w)),
      y: Math.min(f.h, Math.max(0, ((e.clientY - r.top) / r.height) * f.h)),
    };
  }

  stage.addEventListener('pointerdown', (e) => {
    if (busy || !frames.length || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const handle = target.closest<HTMLElement>('.cpdf-h')?.dataset.h ?? '';
    const onBox = !!target.closest('.cpdf-box');
    const p = toPt(e);
    margins = clamped(margins);
    drag = { mode: handle ? 'resize' : onBox ? 'move' : 'draw', handle, startX: p.x, startY: p.y, from: { ...margins }, id: e.pointerId };
    stage.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const f = frame();
    const p = toPt(e);
    const m = drag.from;
    let x0 = m.l;
    let y0 = m.t;
    let x1 = f.w - m.r;
    let y1 = f.h - m.b;
    if (drag.mode === 'move') {
      const w = x1 - x0;
      const h = y1 - y0;
      x0 = Math.min(f.w - w, Math.max(0, x0 + p.x - drag.startX));
      y0 = Math.min(f.h - h, Math.max(0, y0 + p.y - drag.startY));
      x1 = x0 + w;
      y1 = y0 + h;
    } else if (drag.mode === 'resize') {
      const h = drag.handle;
      if (h.includes('w')) x0 = Math.min(p.x, x1 - MIN);
      if (h.includes('e')) x1 = Math.max(p.x, x0 + MIN);
      if (h.includes('n')) y0 = Math.min(p.y, y1 - MIN);
      if (h.includes('s')) y1 = Math.max(p.y, y0 + MIN);
    } else {
      if (Math.abs(p.x - drag.startX) < MIN || Math.abs(p.y - drag.startY) < MIN) return;
      x0 = Math.min(p.x, drag.startX);
      x1 = Math.max(p.x, drag.startX);
      y0 = Math.min(p.y, drag.startY);
      y1 = Math.max(p.y, drag.startY);
    }
    margins = { l: x0, t: y0, r: f.w - x1, b: f.h - y1 };
    drawBox();
    syncInputs();
  });

  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    refresh();
    idleStatus();
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  box.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 10 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d || !frames.length) return;
    e.preventDefault();
    const f = frame();
    const m = clamped(margins);
    const w = f.w - m.l - m.r;
    const h = f.h - m.t - m.b;
    const l = Math.min(f.w - w, Math.max(0, m.l + d[0]!));
    const t = Math.min(f.h - h, Math.max(0, m.t + d[1]!));
    margins = { l, t, r: f.w - w - l, b: f.h - h - t };
    drawBox();
    syncInputs();
    refresh();
    idleStatus();
  });

  // ---------- Trim white margins ----------

  async function fitToContent(): Promise<void> {
    if (!view || busy) return;
    const my = gen;
    fitBtn.disabled = true;
    try {
      const page = await view.getPage(current);
      const base = page.getViewport({ scale: 1 });
      const s = Math.min(1, 700 / Math.max(base.width, base.height));
      const canvas = await renderPage(page, s);
      page.cleanup();
      if (my !== gen) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let minX = width;
      let minY = height;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < height; y++) {
        const row = y * width * 4;
        for (let x = 0; x < width; x++) {
          const i = row + x * 4;
          // Anything noticeably darker than paper white counts as content.
          if (data[i]! < 235 || data[i + 1]! < 235 || data[i + 2]! < 235) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      canvas.width = 0;
      canvas.height = 0;
      if (maxX < 0) {
        statusEl.textContent = `Page ${current} looks blank, so there is no content to trim around.`;
        return;
      }
      const f = frame();
      const kx = f.w / width;
      const ky = f.h / height;
      const pad = 6;
      margins = clamped({
        l: Math.max(0, minX * kx - pad),
        t: Math.max(0, minY * ky - pad),
        r: Math.max(0, f.w - (maxX + 1) * kx - pad),
        b: Math.max(0, f.h - (maxY + 1) * ky - pad),
      });
      drawBox();
      syncInputs();
      statusEl.textContent = `Fitted to the content of page ${current} with a ${toUnit(pad)} ${unit} border. Check other pages before cropping them all.`;
    } catch {
      statusEl.textContent = 'This page couldn’t be scanned for its margins. Set them by hand instead.';
    } finally {
      refresh();
    }
  }

  // ---------- Pages to crop ----------

  function targets(): number[] | null {
    const n = frames.length;
    const scope = scopeSel.value;
    rangeError.textContent = '';
    if (scope === 'this') return [current - 1];
    if (scope === 'odd') return frames.map((_, i) => i).filter((i) => i % 2 === 0);
    if (scope === 'even') return frames.map((_, i) => i).filter((i) => i % 2 === 1);
    if (scope === 'list') {
      const res = parsePageRanges(rangeInput.value, n);
      if ('error' in res) {
        rangeError.textContent = res.error;
        return null;
      }
      if (!res.pages.length) {
        rangeError.textContent = 'List at least one page, such as 1-3 or 2, 5.';
        return null;
      }
      return res.pages.map((p) => p - 1);
    }
    return frames.map((_, i) => i);
  }

  // ---------- Saving ----------

  async function save(): Promise<void> {
    if (!lib || !bytes || busy || isZero()) return;
    const pages = targets();
    if (!pages) return;
    if (!pages.length) {
      statusEl.textContent = 'That choice covers no pages in this file.';
      return;
    }
    const my = gen;
    busy = true;
    errorEl.textContent = '';
    refresh();
    statusEl.textContent = `Cropping ${plural(pages.length, 'page')}…`;
    try {
      const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false });
      const all = doc.getPages();
      const m = margins;
      const skipped: number[] = [];
      for (const i of pages) {
        const page = all[i];
        if (!page) continue;
        const f = pageFrame(page);
        const x0 = m.l;
        const x1 = f.width - m.r;
        const y0 = m.b;
        const y1 = f.height - m.t;
        if (x1 - x0 < 1 || y1 - y0 < 1) {
          skipped.push(i + 1);
          continue;
        }
        // Displayed corners (origin bottom-left) mapped back through /Rotate.
        const a = f.toPdf(x0, y0);
        const b = f.toPdf(x1, y1);
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        const w = Math.abs(a.x - b.x);
        const h = Math.abs(a.y - b.y);
        page.setCropBox(x, y, w, h);
        if (mediaBox.checked) page.setMediaBox(x, y, w, h);
      }
      const cropped = pages.length - skipped.length;
      if (!cropped) throw new Error('none');
      const out = await doc.save({ updateFieldAppearances: false, objectsPerTick: 100 });
      if (my !== gen) return;
      const name = withSuffix(fileName, '-cropped');
      downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), name);
      showToast(`Saved ${name}`);
      statusEl.textContent =
        `Saved ${name} (${formatBytes(out.length)}): ${plural(cropped, 'page')} cropped` +
        (mediaBox.checked ? ', CropBox and MediaBox both set.' : ' by CropBox.') +
        (skipped.length ? ` Skipped ${plural(skipped.length, 'page')} too small for these margins: ${skipped.slice(0, 12).join(', ')}${skipped.length > 12 ? '…' : ''}.` : '');
    } catch (err) {
      if (my !== gen) return;
      errorEl.textContent =
        err instanceof Error && err.message === 'none'
          ? 'Every chosen page is smaller than these margins allow, so nothing was cropped.'
          : 'Writing the cropped PDF failed. Part of the file may be damaged; re-saving it from a PDF reader first often helps.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        refresh();
      }
    }
  }

  // ---------- State ----------

  function refresh(): void {
    const loaded = bytes !== null && frames.length > 0;
    for (const k of ['t', 'r', 'b', 'l'] as Edge[]) inputs[k].disabled = busy || !loaded;
    scopeSel.disabled = busy || !loaded;
    fitBtn.disabled = busy || !view;
    resetBtn.disabled = busy || !loaded || isZero();
    saveBtn.disabled = busy || !loaded || isZero();
    saveBtn.textContent = busy ? 'Cropping…' : 'Crop and download';
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    rangeField.hidden = scopeSel.value !== 'list';
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
  }

  /** Describe the current crop in the status line (after an edit, not after saving). */
  function idleStatus(): void {
    if (!frames.length || busy) return;
    statusEl.textContent = isZero()
      ? 'Drag across the page to mark the area to keep, or type the margins to cut.'
      : `Ready to crop page ${current} to ${statCrop.textContent}. Choose the pages, then press Crop and download.`;
  }

  function reset(): void {
    gen++;
    renderGen++;
    if (view) void view.loadingTask.destroy();
    view = null;
    lib = null;
    bytes = null;
    frames = [];
    current = 1;
    margins = { t: 0, r: 0, b: 0, l: 0 };
    fileName = '';
    statName.textContent = '–';
    statSize.textContent = '–';
    statCrop.textContent = '–';
    sizeLabel.textContent = 'Page size';
    errorEl.textContent = '';
    rangeError.textContent = '';
    marginError.textContent = '';
    syncInputs();
    sheet.replaceChildren();
    stage.hidden = true;
    placeholder.hidden = false;
    placeholder.textContent =
      'Open a PDF and its first page appears here. Drag across the page to draw the area to keep, or pull the edges and corners of the box.';
    pageLabel.textContent = 'Page – of –';
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    statusEl.textContent = IDLE_STATUS;
  }

  async function loadFile(file: File): Promise<void> {
    reset();
    const my = gen;
    statusEl.textContent = `Reading ${file.name || 'the file'}…`;
    refresh();
    try {
      const opened = await openForEditing(file);
      if (my !== gen) {
        if (opened.view) void opened.view.loadingTask.destroy();
        return;
      }
      bytes = await readBytes(file);
      if (my !== gen) return;
      lib = opened.lib;
      view = opened.view;
      frames = opened.doc.getPages().map((p) => {
        const f = pageFrame(p);
        return { w: f.width, h: f.height };
      });
    } catch (err) {
      if (my !== gen) return;
      const msg = err instanceof Error ? err.message : 'The PDF could not be opened.';
      errorEl.textContent = /password|encrypted/i.test(msg) ? `${msg} Unlock PDF can make an unprotected copy first.` : msg;
      statusEl.textContent = 'Nothing was opened.';
      refresh();
      return;
    }
    fileName = file.name || 'document.pdf';
    statName.textContent = fileName;
    const sizes = new Set(frames.map((f) => `${Math.round(f.w)}x${Math.round(f.h)}`));
    drawBox();
    refresh();
    idleStatus();
    if (sizes.size > 1)
      statusEl.textContent = `This PDF mixes ${sizes.size} page sizes. The same margins are cut from each edge of every chosen page, so check a few pages with Next page.`;
    if (view) await drawPage();
    else {
      placeholder.textContent = 'This PDF couldn’t be drawn for a preview, but typed margins still crop it.';
      pageLabel.textContent = `Page ${current} of ${frames.length}`;
      nextBtn.disabled = frames.length < 2;
    }
  }

  // ---------- Wiring ----------

  wireDropzone(
    dropzone,
    (files) => {
      if (busy) return;
      const pick = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0];
      if (pick) void loadFile(pick);
    },
    'application/pdf,.pdf'
  );

  for (const k of ['t', 'r', 'b', 'l'] as Edge[]) inputs[k].addEventListener('input', readInputs);
  unitSel.addEventListener('change', () => {
    unit = unitSel.value as Unit;
    for (const k of ['t', 'r', 'b', 'l'] as Edge[]) inputs[k].step = unit === 'in' ? '0.05' : '1';
    syncInputs();
    drawBox();
    refresh();
  });
  scopeSel.addEventListener('change', () => {
    rangeError.textContent = '';
    refresh();
    if (scopeSel.value === 'list') rangeInput.focus();
  });
  rangeInput.addEventListener('input', () => void targets());
  prevBtn.addEventListener('click', () => {
    if (current > 1) {
      current--;
      drawBox();
      void drawPage();
    }
  });
  nextBtn.addEventListener('click', () => {
    if (current < frames.length) {
      current++;
      drawBox();
      void drawPage();
    }
  });
  fitBtn.addEventListener('click', () => void fitToContent());
  resetBtn.addEventListener('click', () => {
    margins = { t: 0, r: 0, b: 0, l: 0 };
    syncInputs();
    drawBox();
    refresh();
    idleStatus();
  });
  saveBtn.addEventListener('click', () => void save());
  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    refresh();
    dropzone.focus();
  });

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => void drawPage(), 200);
  });

  refresh();
}
