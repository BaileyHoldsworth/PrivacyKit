import type { Block, LoggerMessage, RecognizeOptions, Worker as TessWorker } from 'tesseract.js';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { $, $$, onInput, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { isPdfFile, openPdf, parsePageRanges, PdfPasswordError, readBytes, renderPage } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="image-to-text"]');

if (root) {
  // ---------- Limits ----------
  /** Images and PDF pages are scaled to fit this before OCR. 12 MP keeps an
   * A4 or Letter page at its full 300 dpi (8.7 MP) and a 12 MP phone photo
   * untouched, while a 48 MP photo or a giant scan is brought down to a size
   * Tesseract reads in seconds rather than minutes. */
  const MAX_PIXELS = 12_000_000;
  const MAX_SIDE = 16_000;
  const MAX_IMAGES = 20;
  const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
  const PDF_DPI = 300;
  /** Lines shorter than this (in pixels) are small enough that a 2x
   * enlargement measurably helps the LSTM, which works on lines scaled to a
   * fixed height. */
  const SMALL_LINE_PX = 20;
  const LOW_WORD_CONF = 60;
  const PREVIEW_MAX_W = 1400;
  const PREVIEW_MAX_PIXELS = 2_500_000;
  const VENDOR = '/vendor/tesseract/';

  // ---------- Elements ----------
  const dropzone = $('#ocr-dropzone', root)!;
  const fileEl = $('#ocr-file', root)!;
  const layoutSelect = $<HTMLSelectElement>('#ocr-layout', root)!;
  const labelsInput = $<HTMLInputElement>('#ocr-labels', root)!;
  const pagesFieldset = $<HTMLFieldSetElement>('.ocr-pages', root)!;
  const allRadio = $<HTMLInputElement>('#ocr-pages-all', root)!;
  const someRadio = $<HTMLInputElement>('#ocr-pages-some', root)!;
  const rangeInput = $<HTMLInputElement>('#ocr-range', root)!;
  const rangeError = $('#ocr-range-error', root)!;
  const errorEl = $('#ocr-error', root)!;
  const runBtn = $<HTMLButtonElement>('#ocr-run', root)!;
  const cancelBtn = $<HTMLButtonElement>('#ocr-cancel', root)!;
  const clearBtn = $<HTMLButtonElement>('#ocr-clear', root)!;
  const statusEl = $('#ocr-status', root)!;
  const progressEl = $<HTMLProgressElement>('#ocr-progress', root)!;
  const statConf = $('#ocr-stat-conf', root)!;
  const statWords = $('#ocr-stat-words', root)!;
  const statPagesLabel = $('#ocr-stat-pages-label', root)!;
  const statPages = $('#ocr-stat-pages', root)!;
  const statTime = $('#ocr-stat-time', root)!;
  const confBadge = $('#ocr-conf-badge', root)!;
  const copyBtn = $<HTMLButtonElement>('#ocr-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#ocr-download', root)!;
  const output = $<HTMLTextAreaElement>('#ocr-output', root)!;
  const figure = $('#ocr-figure', root)!;
  const pageSelect = $<HTMLSelectElement>('#ocr-page-select', root)!;
  const outlineSelect = $<HTMLSelectElement>('#ocr-outline', root)!;
  const stage = $('#ocr-stage', root)!;
  const svg = root.querySelector<SVGSVGElement>('#ocr-svg')!;
  // Created here rather than in the markup: an <img> without a src is invalid HTML.
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  stage.prepend(img);

  const INITIAL_STATUS = statusEl.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const INITIAL_FILE = fileEl.textContent ?? '';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // ---------- Types ----------
  interface Box {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  interface OcrWord {
    text: string;
    conf: number;
    bbox: Box;
  }
  interface OcrLine {
    text: string;
    bbox: Box;
    /** Baseline height (y) and Tesseract's row height, for spacing decisions. */
    base: number;
    rowH: number;
    words: OcrWord[];
  }
  interface OcrPara {
    lines: OcrLine[];
  }
  interface OcrBlock {
    paras: OcrPara[];
  }
  interface PageResult {
    /** "Page 3" or the image's file name. */
    label: string;
    /** Size of the image Tesseract read; boxes are in this coordinate space. */
    width: number;
    height: number;
    blocks: OcrBlock[];
    words: number;
    confSum: number;
    previewUrl: string;
    note: string;
    error: string;
  }
  type Source = { kind: 'images'; files: File[] } | { kind: 'pdf'; file: File; doc: PDFDocumentProxy };

  // ---------- State ----------
  let source: Source | null = null;
  const results: PageResult[] = [];
  let running: AbortController | null = null;
  /** Bumped by every new file or Clear so stale async work can bail. */
  let loadToken = 0;
  /** Problems noticed while loading (skipped files) that stay on screen. */
  let loadWarning = '';
  /** True while Tesseract is busy with a job, i.e. cancelling must end it. */
  let inFlight = false;

  // ---------- Tesseract worker (created lazily, reused between files) ----------
  let workerPromise: Promise<TessWorker> | null = null;
  let workerReady = false;
  /** Where logger messages go while a run is listening. */
  let onLog: ((m: LoggerMessage) => void) | null = null;

  function getWorker(): Promise<TessWorker> {
    if (workerPromise) return workerPromise;
    const p = (async () => {
      const mod = await import('tesseract.js');
      const createWorker = mod.createWorker ?? (mod as unknown as { default: typeof mod }).default.createWorker;
      // tesseract.js reports a failed model download through errorHandler
      // only (its createWorker promise never settles), so race the two.
      let failInit: (reason: unknown) => void = () => {};
      const initFailed = new Promise<never>((_, reject) => (failInit = reject));
      initFailed.catch(() => {});
      const created = createWorker('eng', 1 /* OEM.LSTM_ONLY */, {
        workerPath: `${VENDOR}worker.min.js`,
        // A directory: the worker picks the relaxed-SIMD, SIMD or plain build.
        corePath: `${VENDOR}core`,
        langPath: `${VENDOR}lang`,
        gzip: true,
        workerBlobURL: false,
        // Versioned IndexedDB key, so a future model update is not shadowed.
        cachePath: 'privacykit-ocr-eng-4.0.0-best-int',
        logger: (m: LoggerMessage) => onLog?.(m),
        errorHandler: (err: unknown) => failInit(err),
      });
      return Promise.race([created, initFailed]);
    })();
    workerPromise = p;
    p.then(
      () => {
        if (workerPromise === p) workerReady = true;
      },
      () => {
        if (workerPromise === p) workerPromise = null;
      }
    );
    return p;
  }

  /** Stop the worker mid-job (the only way to interrupt Tesseract). */
  function killWorker(): void {
    const p = workerPromise;
    workerPromise = null;
    workerReady = false;
    p?.then((w) => w.terminate()).catch(() => {});
  }

  // ---------- Small helpers ----------
  const nextTick = () => new Promise<void>((r) => setTimeout(r, 0));
  const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-AU')} ${n === 1 ? one : many}`;
  const stemOf = (name: string) => name.replace(/\.[^.]+$/, '').trim() || 'text';

  class Cancelled extends Error {
    constructor() {
      super('Cancelled');
      this.name = 'Cancelled';
    }
  }

  /** Reject as soon as the signal aborts, so a run never waits on a killed worker. */
  function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
    if (signal.aborted) return Promise.reject(new Cancelled());
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(new Cancelled());
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (v) => {
          signal.removeEventListener('abort', onAbort);
          resolve(v);
        },
        (e) => {
          signal.removeEventListener('abort', onAbort);
          reject(e);
        }
      );
    });
  }

  function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
    return new Promise((resolve) => {
      try {
        canvas.toBlob(resolve, type, quality);
      } catch {
        resolve(null);
      }
    });
  }

  function releaseCanvas(c: HTMLCanvasElement | null): void {
    if (!c) return;
    c.width = 0;
    c.height = 0;
  }

  /** Scale that brings w × h within the pixel and side caps (never enlarges). */
  function fitScale(w: number, h: number): number {
    let s = 1;
    if (w * h > MAX_PIXELS) s = Math.sqrt(MAX_PIXELS / (w * h));
    s = Math.min(s, MAX_SIDE / w, MAX_SIDE / h);
    return s;
  }

  /** A white canvas with `src` drawn at w × h. White matters: transparent
   * pixels would otherwise reach Tesseract as black, hiding dark text. */
  function paint(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('This browser could not create a drawing surface for the image.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, w, h);
    return c;
  }

  interface Decoded {
    source: ImageBitmap | HTMLImageElement;
    width: number;
    height: number;
    cleanup: () => void;
  }

  async function decodeImage(file: File): Promise<Decoded> {
    try {
      // EXIF orientation is applied, so boxes line up with the upright photo.
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() };
    } catch {
      // <img> decodes a few things createImageBitmap refuses (SVG, for one).
      const url = URL.createObjectURL(file);
      try {
        const el = new Image();
        el.decoding = 'async';
        el.src = url;
        await el.decode();
        if (!el.naturalWidth || !el.naturalHeight) throw new Error('no size');
        return { source: el, width: el.naturalWidth, height: el.naturalHeight, cleanup: () => URL.revokeObjectURL(url) };
      } catch {
        URL.revokeObjectURL(url);
        throw new Error(decodeFailure(file));
      }
    }
  }

  function decodeFailure(file: File): string {
    const name = file.name || 'This file';
    if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)) {
      return `“${name}” is a HEIC photo, which only Safari can decode. Export it as JPEG (on an iPhone, set Camera > Formats > Most Compatible) and try again.`;
    }
    if (/\.tiff?$/i.test(file.name) || /tiff/i.test(file.type)) {
      return `“${name}” is a TIFF, which most browsers other than Safari cannot open. Save it as PNG or PDF first.`;
    }
    return `“${name}” could not be decoded as an image. It may be damaged, or in a format this browser does not read.`;
  }

  async function makePreview(src: HTMLCanvasElement): Promise<string> {
    let ratio = Math.min(1, PREVIEW_MAX_W / src.width);
    if (src.width * ratio * src.height * ratio > PREVIEW_MAX_PIXELS) {
      ratio = Math.sqrt(PREVIEW_MAX_PIXELS / (src.width * src.height));
    }
    let c: HTMLCanvasElement | null = null;
    try {
      c = paint(src, Math.max(1, Math.round(src.width * ratio)), Math.max(1, Math.round(src.height * ratio)));
      const blob = await toBlob(c, 'image/jpeg', 0.85);
      return blob ? URL.createObjectURL(blob) : '';
    } catch {
      return '';
    } finally {
      releaseCanvas(c);
    }
  }

  // ---------- Turning Tesseract's tree into text ----------

  function simplify(blocks: Block[] | null): { blocks: OcrBlock[]; words: number; confSum: number } {
    let words = 0;
    let confSum = 0;
    const out: OcrBlock[] = [];
    for (const b of blocks ?? []) {
      const paras: OcrPara[] = [];
      for (const p of b.paragraphs ?? []) {
        const lines: OcrLine[] = [];
        for (const l of p.lines ?? []) {
          const ws: OcrWord[] = [];
          for (const w of l.words ?? []) {
            const text = (w.text ?? '').trim();
            if (!text) continue;
            ws.push({ text, conf: w.confidence, bbox: w.bbox });
            words++;
            confSum += w.confidence;
          }
          if (!ws.length) continue;
          const base = l.baseline ? (l.baseline.y0 + l.baseline.y1) / 2 : l.bbox.y1;
          const rowH = l.rowAttributes?.rowHeight || l.bbox.y1 - l.bbox.y0;
          lines.push({ text: ws.map((w) => w.text).join(' '), bbox: l.bbox, base, rowH, words: ws });
        }
        if (lines.length) paras.push({ lines });
      }
      if (paras.length) out.push({ paras });
    }
    return { blocks: out, words, confSum };
  }

  function median(values: number[]): number {
    if (!values.length) return 0;
    const s = values.slice().sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)]!;
  }

  function allLines(r: { blocks: OcrBlock[] }): OcrLine[] {
    const out: OcrLine[] = [];
    for (const b of r.blocks) for (const p of b.paras) out.push(...p.lines);
    return out;
  }

  function lineHeights(r: { blocks: OcrBlock[] }): number[] {
    return allLines(r).map((l) => l.bbox.y1 - l.bbox.y0);
  }

  /**
   * One line per printed line, plus a blank line where the page has one.
   * Spacing is judged baseline to baseline: a step clearly bigger than the
   * page's usual line pitch (or than two row heights) is a paragraph gap, and
   * a step back up the page means a new column.
   */
  function keepText(r: PageResult): string {
    const lines = allLines(r);
    const pitches: number[] = [];
    for (let i = 1; i < lines.length; i++) {
      const d = lines[i]!.base - lines[i - 1]!.base;
      if (d > 0) pitches.push(d);
    }
    const pitch = median(pitches);
    const rowH = median(lines.map((l) => l.rowH)) || 1;
    const gapAt = Math.min(pitch ? pitch * 1.5 : Infinity, rowH * 2.2);
    const out: string[] = [];
    lines.forEach((l, i) => {
      if (i > 0) {
        const d = l.base - lines[i - 1]!.base;
        if (d > gapAt || d < -rowH) out.push('');
      }
      out.push(l.text);
    });
    return out.join('\n');
  }

  /** Lines within a paragraph joined with spaces; "se-" + "quence" mended. */
  function joinText(r: PageResult): string {
    const paras: string[] = [];
    for (const b of r.blocks) {
      for (const p of b.paras) {
        let acc = '';
        for (const l of p.lines) {
          if (!acc) acc = l.text;
          else if (/\p{L}-$/u.test(acc) && /^\p{Ll}/u.test(l.text)) acc = acc.slice(0, -1) + l.text;
          else if (/\p{L}-$/u.test(acc)) acc += l.text;
          else acc += ` ${l.text}`;
        }
        paras.push(acc);
      }
    }
    return paras.join('\n\n');
  }

  function buildText(): string {
    const join = layoutSelect.value === 'join';
    const label = labelsInput.checked && results.length > 1;
    const parts: string[] = [];
    for (const r of results) {
      let body: string;
      if (r.error) body = `(${r.error})`;
      else if (r.words === 0) body = label ? '(no text found)' : '';
      else body = join ? joinText(r) : keepText(r);
      if (!body) continue;
      parts.push(label ? `[${r.label}]\n${body}` : body);
    }
    return parts.join('\n\n');
  }

  // ---------- Output, stats and preview ----------

  function totals() {
    let words = 0;
    let confSum = 0;
    for (const r of results) {
      words += r.words;
      confSum += r.confSum;
    }
    return { words, conf: words ? Math.round(confSum / words) : null };
  }

  function renderOutput(): void {
    const text = buildText();
    output.value = text;
    const { words, conf } = totals();
    const has = text.trim().length > 0;
    copyBtn.disabled = !has;
    downloadBtn.disabled = !has;
    statWords.textContent = results.length ? words.toLocaleString('en-AU') : '–';
    statConf.textContent = conf === null ? '–' : `${conf}%`;
    if (conf === null) {
      confBadge.hidden = true;
    } else {
      confBadge.hidden = false;
      const [cls, label] =
        conf >= 85 ? ['badge-ok', 'High confidence'] : conf >= 60 ? ['badge-warn', 'Check names and numbers'] : ['badge-danger', 'Low confidence'];
      confBadge.className = `badge ${cls}`;
      confBadge.textContent = label;
    }
  }

  function setPagesStat(done: number, total: number): void {
    const isPdf = source?.kind === 'pdf';
    statPagesLabel.textContent = isPdf ? 'Pages read' : 'Images read';
    statPages.textContent = total ? (done === total ? String(done) : `${done} of ${total}`) : '–';
  }

  function formatSeconds(ms: number): string {
    const s = ms / 1000;
    return s < 10 ? `${s.toFixed(1)} s` : s < 90 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  }

  function addPageOption(r: PageResult, index: number): void {
    const opt = document.createElement('option');
    opt.value = String(index);
    opt.disabled = !r.previewUrl;
    opt.textContent = r.error
      ? `${r.label} (failed)`
      : r.words
        ? `${r.label} · ${Math.round(r.confSum / r.words)}%`
        : `${r.label} (no text)`;
    pageSelect.appendChild(opt);
    pageSelect.hidden = results.length < 2;
  }

  function drawPreview(): void {
    const r = results[Number(pageSelect.value) || 0];
    if (!r || !r.previewUrl) {
      figure.hidden = true;
      return;
    }
    figure.hidden = false;
    if (img.getAttribute('src') !== r.previewUrl) img.src = r.previewUrl;
    img.alt = `${r.label}${r.words ? `, with the ${plural(r.words, 'word')} Tesseract read outlined` : ', where no text was found'}`;
    svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    const mode = outlineSelect.value;
    const frag = document.createDocumentFragment();
    const rect = (b: Box, low: boolean, title?: string) => {
      const el = document.createElementNS(SVG_NS, 'rect');
      el.setAttribute('x', String(b.x0));
      el.setAttribute('y', String(b.y0));
      el.setAttribute('width', String(Math.max(1, b.x1 - b.x0)));
      el.setAttribute('height', String(Math.max(1, b.y1 - b.y0)));
      el.setAttribute('class', low ? 'ocr-box ocr-box-low' : 'ocr-box');
      if (title) {
        const t = document.createElementNS(SVG_NS, 'title');
        t.textContent = title;
        el.appendChild(t);
      }
      frag.appendChild(el);
    };
    if (mode !== 'none') {
      for (const b of r.blocks) {
        for (const p of b.paras) {
          for (const l of p.lines) {
            if (mode === 'lines') {
              rect(l.bbox, false);
              // Flag shaky words even in line mode: that is where errors hide.
              for (const w of l.words) if (w.conf < LOW_WORD_CONF) rect(w.bbox, true);
            } else {
              for (const w of l.words) rect(w.bbox, w.conf < LOW_WORD_CONF, `${w.text} (${Math.round(w.conf)}%)`);
            }
          }
        }
      }
    }
    svg.replaceChildren(frag);
  }

  function clearResults(): void {
    for (const r of results) if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
    results.length = 0;
    pageSelect.replaceChildren();
    svg.replaceChildren();
    img.removeAttribute('src');
    figure.hidden = true;
    output.value = '';
    confBadge.hidden = true;
    copyBtn.disabled = true;
    downloadBtn.disabled = true;
    statConf.textContent = '–';
    statWords.textContent = '–';
    statPages.textContent = '–';
    statTime.textContent = '–';
  }

  // ---------- Page selection (PDF) ----------

  function selection(): { pages: number[] } | { error: string } | null {
    if (!source || source.kind !== 'pdf') return null;
    const n = source.doc.numPages;
    if (allRadio.checked) return { pages: Array.from({ length: n }, (_, i) => i + 1) };
    const text = rangeInput.value.trim();
    if (!text) return { error: `Type the pages to read, e.g. 1-3 or 2, 5. This PDF has ${plural(n, 'page')}.` };
    const parsed = parsePageRanges(text, n);
    if ('pages' in parsed && parsed.pages.length === 0) return { error: 'That selection contains no pages.' };
    return parsed;
  }

  function updateControls(): void {
    const sel = selection();
    rangeError.textContent = sel && 'error' in sel && someRadio.checked ? sel.error : '';
    const ready = !!source && (source.kind === 'images' || (!!sel && 'pages' in sel));
    runBtn.disabled = !!running || !ready;
    runBtn.hidden = !!running;
    cancelBtn.hidden = !running;
    clearBtn.disabled = !source && results.length === 0 && !errorEl.textContent;
    pagesFieldset.disabled = !!running;
  }

  function setStatus(text: string): void {
    if (statusEl.textContent !== text) statusEl.textContent = text;
  }

  // ---------- OCR ----------

  const STAGES: Record<string, string> = {
    'loading tesseract core': 'Loading the Tesseract engine…',
    'initializing tesseract': 'Starting the Tesseract engine…',
    'loading language traineddata': 'Loading the English model (2.9 MB on first use, then from your browser’s storage)…',
    'initializing api': 'Preparing the English model…',
  };

  async function recognise(
    worker: TessWorker,
    canvas: HTMLCanvasElement,
    signal: AbortSignal,
    dpi: number | null
  ): Promise<ReturnType<typeof simplify>> {
    const blob = await toBlob(canvas, 'image/png');
    if (!blob) throw new Error(`This browser could not encode a ${canvas.width} × ${canvas.height} px image for OCR.`);
    if (signal.aborted) throw new Cancelled();
    // user_defined_dpi is passed through to Tesseract as a variable for this
    // job only; for images it is left for Tesseract to estimate.
    const opts = (dpi ? { user_defined_dpi: String(dpi) } : {}) as unknown as Partial<RecognizeOptions>;
    inFlight = true;
    try {
      const { data } = await abortable(worker.recognize(blob, opts, { text: false, blocks: true }), signal);
      return simplify(data.blocks);
    } finally {
      inFlight = false;
    }
  }

  /**
   * Read one prepared canvas. Small text gets a second pass at 2x, kept only
   * if Tesseract is more confident about it.
   */
  async function readCanvas(
    worker: TessWorker,
    canvas: HTMLCanvasElement,
    signal: AbortSignal,
    dpi: number | null
  ): Promise<{ r: ReturnType<typeof simplify>; width: number; height: number; enlarged: boolean }> {
    const first = await recognise(worker, canvas, signal, dpi);
    const w = canvas.width;
    const h = canvas.height;
    const typical = median(lineHeights(first));
    const small = first.words > 0 ? typical > 0 && typical < SMALL_LINE_PX : w * h <= 2_000_000;
    if (!small || w * h * 4 > MAX_PIXELS || w * 2 > MAX_SIDE || h * 2 > MAX_SIDE) {
      return { r: first, width: w, height: h, enlarged: false };
    }
    let big: HTMLCanvasElement | null = null;
    try {
      big = paint(canvas, w * 2, h * 2);
      const second = await recognise(worker, big, signal, dpi ? dpi * 2 : null);
      const c1 = first.words ? first.confSum / first.words : 0;
      const c2 = second.words ? second.confSum / second.words : 0;
      if (second.words > 0 && c2 >= c1) return { r: second, width: w * 2, height: h * 2, enlarged: true };
      return { r: first, width: w, height: h, enlarged: false };
    } finally {
      releaseCanvas(big);
    }
  }

  interface Job {
    label: string;
    /** Draws the page or image; returns the canvas Tesseract will read. */
    prepare: () => Promise<{ canvas: HTMLCanvasElement; note: string; dpi: number | null }>;
  }

  function imageJobs(files: File[]): Job[] {
    return files.map((file) => ({
      label: file.name || 'Pasted image',
      prepare: async () => {
        const d = await decodeImage(file);
        try {
          const s = fitScale(d.width, d.height);
          const w = Math.max(1, Math.round(d.width * s));
          const h = Math.max(1, Math.round(d.height * s));
          const note = s < 1 ? `reduced from ${d.width} × ${d.height} to ${w} × ${h} px` : '';
          return { canvas: paint(d.source, w, h), note, dpi: null };
        } finally {
          d.cleanup();
        }
      },
    }));
  }

  function pdfJobs(doc: PDFDocumentProxy, pages: number[]): Job[] {
    return pages.map((n) => ({
      label: `Page ${n}`,
      prepare: async () => {
        let page: PDFPageProxy | null = null;
        try {
          page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const wanted = PDF_DPI / 72;
          const scale = wanted * fitScale(base.width * wanted, base.height * wanted);
          const canvas = await renderPage(page, scale, { maxPixels: MAX_PIXELS });
          const dpi = Math.round((canvas.width / base.width) * 72);
          const note = dpi < PDF_DPI - 1 ? `a large page, read at ${dpi} dpi` : '';
          return { canvas, note, dpi };
        } finally {
          page?.cleanup();
        }
      },
    }));
  }

  async function run(): Promise<void> {
    const src = source;
    if (!src || running) return;
    let jobs: Job[];
    if (src.kind === 'pdf') {
      const sel = selection();
      if (!sel || 'error' in sel) {
        if (sel && 'error' in sel) rangeError.textContent = sel.error;
        updateControls();
        return;
      }
      jobs = pdfJobs(src.doc, sel.pages);
    } else {
      jobs = imageJobs(src.files);
    }
    const total = jobs.length;
    const unit = src.kind === 'pdf' ? 'page' : 'image';

    const ctrl = new AbortController();
    const { signal } = ctrl;
    running = ctrl;
    clearResults();
    errorEl.textContent = loadWarning;
    progressEl.hidden = false;
    progressEl.value = 0;
    setPagesStat(0, total);
    updateControls();
    cancelBtn.focus();

    const started = performance.now();
    let pageIndex = 0;
    let lastStage = '';
    let engineMs = 0;
    const enlarged: string[] = [];
    const notes: string[] = [];
    let failed = 0;

    onLog = (m) => {
      if (running !== ctrl) return;
      if (m.status === 'recognizing text') {
        progressEl.value = Math.min(1, (pageIndex + Math.max(0, Math.min(1, m.progress))) / total);
        return;
      }
      const text = STAGES[m.status];
      if (text && text !== lastStage) {
        lastStage = text;
        setStatus(text);
      }
      if (text) progressEl.value = Math.max(0, Math.min(1, m.progress));
    };

    let worker: TessWorker;
    try {
      if (!workerReady) {
        setStatus(STAGES['loading tesseract core']!);
        progressEl.removeAttribute('value'); // indeterminate until the first log
      }
      const t0 = performance.now();
      const fresh = !workerReady;
      worker = await abortable(getWorker(), signal);
      if (fresh) engineMs = performance.now() - t0;
    } catch (err) {
      finish(ctrl);
      if (err instanceof Cancelled) {
        setStatus('Cancelled before reading started. The engine keeps loading in the background, so the next try starts faster.');
      } else {
        errorEl.textContent =
          'The OCR engine could not be loaded from this site. Check your connection, then press Read text to try again.';
        setStatus(INITIAL_STATUS);
      }
      return;
    }

    for (let i = 0; i < jobs.length; i++) {
      if (signal.aborted) break;
      const job = jobs[i]!;
      pageIndex = i;
      progressEl.value = i / total;
      setStatus(total === 1 ? 'Reading text…' : `Reading ${unit === 'page' ? job.label.toLowerCase() : job.label} (${i + 1} of ${total})…`);
      let canvas: HTMLCanvasElement | null = null;
      const r: PageResult = {
        label: job.label,
        width: 0,
        height: 0,
        blocks: [],
        words: 0,
        confSum: 0,
        previewUrl: '',
        note: '',
        error: '',
      };
      try {
        const prepared = await job.prepare();
        canvas = prepared.canvas;
        if (signal.aborted) break;
        r.note = prepared.note;
        const out = await readCanvas(worker, canvas, signal, prepared.dpi);
        Object.assign(r, { blocks: out.r.blocks, words: out.r.words, confSum: out.r.confSum, width: out.width, height: out.height });
        if (out.enlarged) enlarged.push(job.label);
        r.previewUrl = await makePreview(canvas);
        if (signal.aborted) {
          if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
          break;
        }
        if (r.note) notes.push(total === 1 ? r.note : `${job.label}: ${r.note}`);
      } catch (err) {
        if (err instanceof Cancelled || signal.aborted) break;
        failed++;
        r.error =
          err instanceof Error && /^(“|This )/.test(err.message)
            ? err.message
            : `${job.label} could not be read${err ? `: ${String(err instanceof Error ? err.message : err).slice(0, 120)}` : ''}`;
      } finally {
        releaseCanvas(canvas);
      }
      results.push(r);
      addPageOption(r, results.length - 1);
      // Show the first page that produced a preview; later ones join the list.
      if (figure.hidden && r.previewUrl) {
        pageSelect.value = String(results.length - 1);
        drawPreview();
      }
      renderOutput();
      setPagesStat(results.length, total);
      await nextTick();
    }

    const cancelled = signal.aborted;
    if (running !== ctrl) return; // superseded by a new file or Clear
    finish(ctrl);
    const elapsed = performance.now() - started;
    statTime.textContent = formatSeconds(elapsed);

    const { words, conf } = totals();
    const done = results.length;
    let summary: string;
    if (cancelled) {
      summary = `Cancelled after ${plural(done, unit)} of ${total}.` + (done ? ' The text read so far is below.' : '');
    } else if (failed === total) {
      summary = total === 1 ? 'Nothing could be read.' : `None of the ${total} ${unit}s could be read.`;
    } else if (words === 0) {
      summary =
        'No text found. Tesseract saw no lines it could read. If there is text in the image, try a sharper, better-lit or higher-resolution copy, or crop to just the text.';
    } else {
      summary = `Read ${plural(words, 'word')} from ${plural(done, unit)} at ${conf}% average confidence in ${formatSeconds(elapsed)}.`;
      if (engineMs > 0) summary += ` Loading the engine took ${formatSeconds(engineMs)} of that.`;
    }
    if (enlarged.length && words) {
      summary += ` Small text was enlarged 2× before reading${total > 1 ? ` (${enlarged.length === total ? 'every one' : enlarged.join(', ')})` : ''}.`;
    }
    if (notes.length) summary += ` Scaled to fit: ${notes.join('; ')}.`;
    if (failed && failed < total) {
      const which = results.filter((r) => r.error).map((r) => r.label);
      errorEl.textContent = [loadWarning, `${which.join(', ')} could not be read; the rest was read normally.`].filter(Boolean).join(' ');
    } else if (failed === total && !cancelled) {
      errorEl.textContent = results[0]?.error ?? 'The file could not be read.';
    }
    setStatus(summary);
    if (!cancelled && words) output.focus({ preventScroll: true });
  }

  function finish(ctrl: AbortController): void {
    if (running === ctrl) running = null;
    onLog = null;
    progressEl.hidden = true;
    progressEl.value = 0;
    updateControls();
  }

  function cancel(): void {
    if (!running) return;
    const ctrl = running;
    // Mid-recognition the only way to stop Tesseract is to end its worker; a
    // fresh one is created (from cache) on the next run. While the engine is
    // still loading, it is left to finish so the next run can use it.
    if (inFlight) killWorker();
    ctrl.abort();
    setStatus('Cancelling…');
  }

  // ---------- Loading files ----------

  function closeSource(): void {
    if (source?.kind === 'pdf') void source.doc.loadingTask.destroy();
    source = null;
  }

  function resetAll(): void {
    loadToken++;
    if (running) cancel();
    running = null;
    clearResults();
    closeSource();
    errorEl.textContent = '';
    loadWarning = '';
    rangeError.textContent = '';
    progressEl.hidden = true;
  }

  function isImageLike(f: File): boolean {
    return f.type.startsWith('image/') || /\.(png|jpe?g|jfif|webp|gif|bmp|avif|svg|ico|heic|heif|tiff?)$/i.test(f.name);
  }

  async function handleFiles(list: File[]): Promise<void> {
    if (!list.length) return;
    resetAll();
    const token = loadToken;
    const fail = (msg: string) => {
      if (token !== loadToken) return;
      errorEl.textContent = msg;
      fileEl.textContent = 'Nothing open. Choose another file to try again.';
      setStatus(INITIAL_STATUS);
      updateControls();
    };

    const pdfs: File[] = [];
    const images: File[] = [];
    const skipped: string[] = [];
    for (const f of list) {
      if (await isPdfFile(f)) pdfs.push(f);
      else if (isImageLike(f)) images.push(f);
      else skipped.push(f.name || 'unnamed file');
    }
    if (token !== loadToken) return;

    if (pdfs.length) {
      const file = pdfs[0]!;
      const setAside = list.length - 1;
      const note = setAside ? ` One PDF is read at a time, so ${plural(setAside, 'other file')} ${setAside === 1 ? 'was' : 'were'} set aside.` : '';
      if (file.size === 0) return fail(`“${file.name}” is empty (0 bytes).`);
      fileEl.textContent = `Opening ${file.name}…`;
      let doc: PDFDocumentProxy;
      try {
        doc = await openPdf(await readBytes(file));
      } catch (err) {
        if (err instanceof PdfPasswordError) {
          return fail(`“${file.name}” is password-protected. Open it with the password in your PDF reader, save an unprotected copy, then read that.`);
        }
        return fail(err instanceof Error ? err.message : 'The PDF could not be opened.');
      }
      if (token !== loadToken) {
        void doc.loadingTask.destroy();
        return;
      }
      if (doc.numPages === 0) {
        void doc.loadingTask.destroy();
        return fail('This PDF has no pages.');
      }
      source = { kind: 'pdf', file, doc };
      fileEl.textContent = `${file.name} · ${plural(doc.numPages, 'page')} · ${formatBytes(file.size)}.${note}`;
      void hintTextLayer(doc, token);
    } else if (images.length) {
      const usable: File[] = [];
      const problems: string[] = [];
      for (const f of images) {
        if (f.size === 0) problems.push(`“${f.name}” is empty (0 bytes)`);
        else if (f.size > MAX_IMAGE_BYTES) problems.push(`“${f.name}” is ${formatBytes(f.size)}, over the 50 MB limit`);
        else usable.push(f);
      }
      const extra = usable.length > MAX_IMAGES ? usable.length - MAX_IMAGES : 0;
      usable.length = Math.min(usable.length, MAX_IMAGES);
      if (skipped.length) problems.push(`${skipped.map((s) => `“${s}”`).join(', ')} ${skipped.length === 1 ? 'is not an image or PDF' : 'are not images or PDFs'}`);
      if (extra) problems.push(`only the first ${MAX_IMAGES} images are read at once, so ${extra} ${extra === 1 ? 'was' : 'were'} left out`);
      if (!usable.length) return fail(`${capitalise(problems.join('; '))}.`);
      loadWarning = problems.length ? `${capitalise(problems.join('; '))}.` : '';
      source = { kind: 'images', files: usable };
      const bytes = usable.reduce((n, f) => n + f.size, 0);
      fileEl.textContent =
        usable.length === 1
          ? `${usable[0]!.name || 'Pasted image'} · ${formatBytes(bytes)}`
          : `${plural(usable.length, 'image')} · ${formatBytes(bytes)} in total`;
    } else {
      const name = skipped[0] ?? 'That file';
      return fail(
        `“${name}” isn’t an image or a PDF. This tool reads text from pictures (PNG, JPG, WebP and the like) and from PDFs; a Word or text file already contains its text.`
      );
    }
    updateControls();
    await run();
  }

  function capitalise(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** A PDF that already has a text layer doesn't need OCR; say so. */
  async function hintTextLayer(doc: PDFDocumentProxy, token: number): Promise<void> {
    try {
      const page = await doc.getPage(1);
      const content = await page.getTextContent();
      page.cleanup();
      const chars = content.items.reduce((n, it) => n + ('str' in it ? it.str.trim().length : 0), 0);
      if (token !== loadToken || chars < 20 || source?.kind !== 'pdf') return;
      fileEl.textContent += ' Page 1 already has a selectable text layer, so copying from your PDF reader may be more exact; OCR reads the rendered page regardless.';
    } catch {
      /* the hint is optional */
    }
  }

  // ---------- Wiring ----------

  wireDropzone(dropzone, (files) => void handleFiles(files), 'image/*,application/pdf,.pdf');

  // Paste a screenshot straight from the clipboard.
  document.addEventListener('paste', (e) => {
    const target = e.target as HTMLElement | null;
    if (target && target !== output && (target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(target.tagName))) return;
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    void handleFiles(files);
  });

  layoutSelect.addEventListener('change', () => {
    if (results.length) renderOutput();
  });
  labelsInput.addEventListener('change', () => {
    if (results.length) renderOutput();
  });
  outlineSelect.addEventListener('change', drawPreview);
  pageSelect.addEventListener('change', drawPreview);

  for (const radio of $$<HTMLInputElement>('input[name="ocr-pages"]', root)) {
    radio.addEventListener('change', () => {
      if (someRadio.checked && document.activeElement === someRadio && !rangeInput.value) rangeInput.focus();
      updateControls();
    });
  }
  onInput(
    rangeInput,
    () => {
      if (!someRadio.checked) someRadio.checked = true;
      updateControls();
    },
    150
  );
  rangeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !runBtn.disabled) void run();
  });

  runBtn.addEventListener('click', () => void run());
  cancelBtn.addEventListener('click', cancel);
  clearBtn.addEventListener('click', () => {
    resetAll();
    fileEl.textContent = INITIAL_FILE;
    setStatus(INITIAL_STATUS);
    updateControls();
    dropzone.focus();
  });

  downloadBtn.addEventListener('click', () => {
    const text = output.value;
    if (!text.trim()) {
      showToast('Nothing to save until some text has been read', 'error');
      return;
    }
    let name = 'ocr-text.txt';
    if (source?.kind === 'pdf') name = `${stemOf(source.file.name)}-ocr.txt`;
    else if (source?.kind === 'images' && source.files.length === 1) name = `${stemOf(source.files[0]!.name)}-ocr.txt`;
    downloadText(text.endsWith('\n') ? text : `${text}\n`, name);
  });

  // Normalise the static status text once so later comparisons are exact.
  statusEl.textContent = INITIAL_STATUS;
  updateControls();
}
