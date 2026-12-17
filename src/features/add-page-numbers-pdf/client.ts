import type { PDFDocument, PDFFont } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { $, $$, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { openForEditing, pageFrame, readBytes, renderPage, tick, withSuffix, type PageFrame, type PdfLib } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="add-page-numbers-pdf"]');

if (root) {
  const MM = 72 / 25.4;
  type Pos = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';
  type FontKey = 'Helvetica' | 'TimesRoman' | 'Courier';
  const CSS_FONT: Record<FontKey, string> = {
    Helvetica: 'Helvetica, Arial, "Liberation Sans", sans-serif',
    TimesRoman: '"Times New Roman", Times, "Liberation Serif", serif',
    Courier: '"Courier New", Courier, "Liberation Mono", monospace',
  };

  const dropzone = $('#pnum-dropzone', root)!;
  const dropTitle = $('#pnum-drop-title', root)!;
  const statName = $('#pnum-stat-name', root)!;
  const statPages = $('#pnum-stat-pages', root)!;
  const statRange = $('#pnum-stat-range', root)!;
  const errorEl = $('#pnum-error', root)!;
  const posInputs = $$<HTMLInputElement>('input[name="pnum-pos"]', root);
  const mirrorInput = $<HTMLInputElement>('#pnum-mirror', root)!;
  const formatSelect = $<HTMLSelectElement>('#pnum-format', root)!;
  const startInput = $<HTMLInputElement>('#pnum-start', root)!;
  const skipInput = $<HTMLInputElement>('#pnum-skip', root)!;
  const fontSelect = $<HTMLSelectElement>('#pnum-font', root)!;
  const sizeInput = $<HTMLInputElement>('#pnum-size', root)!;
  const marginInput = $<HTMLInputElement>('#pnum-margin', root)!;
  const colorInput = $<HTMLInputElement>('#pnum-color', root)!;
  const optError = $('#pnum-opt-error', root)!;
  const previewPage = $<HTMLInputElement>('#pnum-preview-page', root)!;
  const canvas = $<HTMLCanvasElement>('#pnum-canvas', root)!;
  const stageEmpty = $('#pnum-stage-empty', root)!;
  const previewNote = $('#pnum-preview-note', root)!;
  const runBtn = $<HTMLButtonElement>('#pnum-run', root)!;
  const clearBtn = $<HTMLButtonElement>('#pnum-clear', root)!;
  const statusEl = $('#pnum-status', root)!;
  const IDLE_STATUS = statusEl.textContent ?? '';

  interface Options {
    pos: Pos;
    mirror: boolean;
    format: string;
    start: number;
    skip: number;
    font: FontKey;
    size: number;
    margin: number; // points
    color: [number, number, number];
  }

  let gen = 0;
  let lib: PdfLib | null = null;
  let doc: PDFDocument | null = null;
  let view: PDFDocumentProxy | null = null;
  let frames: PageFrame[] = [];
  let fileName = '';
  let currentFile: File | null = null;
  let busy = false;
  /** Fonts in a scratch document, used only for measuring text in the preview. */
  let metrics: Partial<Record<FontKey, PDFFont>> = {};
  let scratch: PDFDocument | null = null;
  /** Rendered page bitmaps for the preview, by page number. */
  const bitmaps = new Map<number, { canvas: HTMLCanvasElement; scale: number }>();
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  // ---------- Options ----------

  function readOptions(): Options | string {
    const int = (el: HTMLInputElement) => (/^\s*\d+\s*$/.test(el.value) ? Number(el.value) : NaN);
    const num = (el: HTMLInputElement) => (el.value.trim() === '' ? NaN : Number(el.value));
    const start = int(startInput);
    const skip = int(skipInput);
    const size = num(sizeInput);
    const margin = num(marginInput);
    if (!Number.isInteger(start) || start > 99999) return 'First number must be a whole number from 0 to 99999.';
    if (!Number.isInteger(skip)) return 'Pages to skip must be a whole number, 0 or more.';
    if (!(size >= 4 && size <= 144)) return 'Size must be between 4 and 144 points.';
    if (!(margin >= 0 && margin <= 200)) return 'Margin must be between 0 and 200 mm.';
    if (doc && skip >= doc.getPageCount())
      return `This PDF has ${doc.getPageCount()} page${doc.getPageCount() === 1 ? '' : 's'}, so skipping ${skip} leaves nothing to number.`;
    const hex = /^#([0-9a-f]{6})$/i.exec(colorInput.value)?.[1] ?? '1a1a1a';
    const color: [number, number, number] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ];
    return {
      pos: (posInputs.find((i) => i.checked)?.value as Pos) ?? 'bc',
      mirror: mirrorInput.checked,
      format: formatSelect.value,
      start,
      skip,
      font: (fontSelect.value as FontKey) || 'Helvetica',
      size,
      margin: margin * MM,
      color,
    };
  }

  function label(o: Options, index: number, count: number): string | null {
    if (index < o.skip) return null;
    const n = o.start + index - o.skip;
    const total = o.start + count - o.skip - 1;
    switch (o.format) {
      case 'page':
        return `Page ${n}`;
      case 'pageof':
        return `Page ${n} of ${total}`;
      case 'slash':
        return `${n} / ${total}`;
      default:
        return String(n);
    }
  }

  /** Where the text's baseline starts, in displayed page points (origin bottom-left). */
  function place(o: Options, index: number, frame: { width: number; height: number }, width: number, ascent: number) {
    let pos = o.pos;
    // Page 1 is a right-hand page, so even pages are left-hand ones.
    if (o.mirror && index % 2 === 1) pos = pos.replace(/l$/, 'x').replace(/r$/, 'l').replace(/x$/, 'r') as Pos;
    const x =
      pos.endsWith('l') ? o.margin : pos.endsWith('r') ? frame.width - o.margin - width : (frame.width - width) / 2;
    const y = pos.startsWith('t') ? frame.height - o.margin - ascent : o.margin;
    return { x, y };
  }

  async function metricFont(key: FontKey): Promise<PDFFont> {
    if (!lib) throw new Error('not loaded');
    scratch ??= await lib.PDFDocument.create();
    metrics[key] ??= await scratch.embedFont(lib.StandardFonts[key]);
    return metrics[key]!;
  }

  // ---------- Preview ----------

  async function pageBitmap(n: number): Promise<{ canvas: HTMLCanvasElement; scale: number } | null> {
    const hit = bitmaps.get(n);
    if (hit) return hit;
    if (!view || n > view.numPages) return null;
    const page = await view.getPage(n);
    const base = page.getViewport({ scale: 1 });
    // Fit about 560 CSS px on the longer side, sharp on high-DPI screens.
    const scale = (560 * Math.min(2, window.devicePixelRatio || 1)) / Math.max(base.width, base.height);
    const c = await renderPage(page, scale, { maxPixels: 4_000_000 });
    page.cleanup();
    const entry = { canvas: c, scale: c.width / base.width };
    bitmaps.set(n, entry);
    return entry;
  }

  function schedulePreview(delay = 120): void {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => void drawPreview(), delay);
  }

  async function drawPreview(): Promise<void> {
    const my = gen;
    if (!doc) return;
    const count = frames.length;
    const o = readOptions();
    const n = Math.min(count, Math.max(1, Math.round(Number(previewPage.value)) || 1));
    const frame = frames[n - 1]!;
    const bmp = await pageBitmap(n).catch(() => null);
    if (my !== gen) return;
    if (!bmp) {
      canvas.hidden = true;
      stageEmpty.hidden = false;
      stageEmpty.textContent = 'This page couldn’t be drawn for a preview, but numbers can still be added to it.';
      return;
    }
    canvas.width = bmp.canvas.width;
    canvas.height = bmp.canvas.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp.canvas, 0, 0);
    canvas.hidden = false;
    stageEmpty.hidden = true;
    if (typeof o === 'string') {
      previewNote.textContent = 'Fix the setting above to update the preview.';
      return;
    }
    const text = label(o, n - 1, count);
    if (text === null) {
      previewNote.textContent = `Page ${n} is skipped, so it gets no number. The first numbered page is ${o.skip + 1}.`;
      canvas.setAttribute('aria-label', `Preview of page ${n}, which is skipped and has no number`);
      return;
    }
    const font = await metricFont(o.font);
    if (my !== gen) return;
    const width = font.widthOfTextAtSize(text, o.size);
    const ascent = font.heightAtSize(o.size, { descender: false });
    const at = place(o, n - 1, frame, width, ascent);
    const s = bmp.scale;
    ctx.save();
    ctx.fillStyle = colorInput.value;
    ctx.font = `${o.size * s}px ${CSS_FONT[o.font]}`;
    ctx.textBaseline = 'alphabetic';
    // Stretch the browser's stand-in font to the PDF font's exact width.
    const drawn = ctx.measureText(text).width || 1;
    ctx.translate(at.x * s, (frame.height - at.y) * s);
    ctx.scale((width * s) / drawn, 1);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    const off = at.x < 0 || at.x + width > frame.width || at.y < 0 || at.y + ascent > frame.height;
    previewNote.textContent =
      `Page ${n} of ${count} will read “${text}”.` +
      (off ? ' Part of it falls outside the page: reduce the margin or the size.' : '');
    canvas.setAttribute('aria-label', `Preview of page ${n} showing “${text}”`);
  }

  // ---------- State ----------

  function refresh(): void {
    const loaded = doc !== null;
    const o = readOptions();
    optError.textContent = typeof o === 'string' ? o : '';
    runBtn.disabled = busy || !loaded || typeof o === 'string';
    runBtn.textContent = busy ? 'Adding numbers…' : 'Add page numbers';
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    previewPage.disabled = !loaded;
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
    if (loaded && typeof o !== 'string') {
      const count = frames.length;
      const first = label(o, o.skip, count)!;
      const last = label(o, count - 1, count)!;
      statRange.textContent = count - o.skip === 1 ? first : `${o.start}–${o.start + count - o.skip - 1}`;
      if (!busy)
        statusEl.textContent = `${count - o.skip} of ${count} pages will be numbered, from “${first}” to “${last}”.`;
    } else statRange.textContent = '–';
  }

  function reset(): void {
    gen++;
    clearTimeout(previewTimer);
    if (view) void view.loadingTask.destroy();
    view = null;
    doc = null;
    frames = [];
    fileName = '';
    currentFile = null;
    for (const b of bitmaps.values()) b.canvas.width = 0;
    bitmaps.clear();
    canvas.hidden = true;
    stageEmpty.hidden = false;
    stageEmpty.textContent = 'Open a PDF to see where the number will land on a real page.';
    previewNote.textContent = '';
    statName.textContent = '–';
    statPages.textContent = '–';
    errorEl.textContent = '';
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
      lib = opened.lib;
      doc = opened.doc;
      view = opened.view;
    } catch (err) {
      if (my !== gen) return;
      errorEl.textContent = err instanceof Error ? err.message : 'The PDF could not be opened.';
      statusEl.textContent = 'Nothing was opened.';
      refresh();
      return;
    }
    fileName = file.name || 'document.pdf';
    currentFile = file;
    frames = doc.getPages().map((p) => pageFrame(p));
    statName.textContent = fileName;
    statPages.textContent = String(frames.length);
    previewPage.max = String(frames.length);
    const o = readOptions();
    previewPage.value = String(typeof o === 'string' ? 1 : Math.min(frames.length, o.skip + 1));
    refresh();
    if (view) void drawPreview();
    else {
      stageEmpty.textContent = 'Previews couldn’t be drawn for this file, but numbers can still be added.';
    }
  }

  // ---------- Stamping ----------

  async function run(): Promise<void> {
    if (!doc || !lib || busy) return;
    const o = readOptions();
    if (typeof o === 'string') return;
    const my = gen;
    busy = true;
    errorEl.textContent = '';
    refresh();
    try {
      // Stamp a fresh parse of the original so repeated runs never pile numbers
      // on top of earlier ones.
      statusEl.textContent = 'Preparing the document…';
      const bytes = await readBytes(currentFile!);
      const out = await lib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed: lib.ParseSpeeds.Fast });
      const font = await out.embedFont(lib.StandardFonts[o.font]);
      const ascent = font.heightAtSize(o.size, { descender: false });
      const color = lib.rgb(...o.color);
      const pages = out.getPages();
      for (let i = 0; i < pages.length; i++) {
        const text = label(o, i, pages.length);
        if (text === null) continue;
        const page = pages[i]!;
        const frame = pageFrame(page);
        const width = font.widthOfTextAtSize(text, o.size);
        const at = place(o, i, frame, width, ascent);
        const p = frame.toPdf(at.x, at.y);
        page.drawText(text, { x: p.x, y: p.y, size: o.size, font, color, rotate: lib.degrees(frame.rotation) });
        if (i % 25 === 24) {
          statusEl.textContent = `Numbering page ${i + 1} of ${pages.length}…`;
          await tick();
          if (my !== gen) return;
        }
      }
      statusEl.textContent = 'Saving…';
      const result = await out.save({ updateFieldAppearances: false, objectsPerTick: 100 });
      if (my !== gen) return;
      const name = withSuffix(fileName, '-numbered');
      downloadBlob(new Blob([result as BlobPart], { type: 'application/pdf' }), name);
      statusEl.textContent = `Saved ${name} (${formatBytes(result.length)}): ${pages.length - o.skip} pages numbered “${label(o, o.skip, pages.length)}” to “${label(o, pages.length - 1, pages.length)}”.`;
      showToast(`Saved ${name}`);
    } catch {
      if (my !== gen) return;
      errorEl.textContent =
        'Adding the numbers failed. The PDF’s structure may be damaged in a way pdf-lib can’t rewrite; re-saving it from a PDF reader first often helps.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        const keep = statusEl.textContent;
        refresh();
        statusEl.textContent = keep;
      }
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

  const onChange = () => {
    refresh();
    if (doc && view) schedulePreview();
  };
  for (const el of [...posInputs, mirrorInput, formatSelect, fontSelect, colorInput]) {
    el.addEventListener('change', onChange);
    el.addEventListener('input', onChange);
  }
  for (const el of [startInput, sizeInput, marginInput]) el.addEventListener('input', onChange);
  skipInput.addEventListener('input', () => {
    const o = readOptions();
    if (doc && typeof o !== 'string') previewPage.value = String(Math.min(frames.length, o.skip + 1));
    onChange();
  });
  previewPage.addEventListener('input', () => {
    if (doc && view) schedulePreview(60);
  });

  runBtn.addEventListener('click', () => void run());
  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    refresh();
    dropzone.focus();
  });

  refresh();
}
