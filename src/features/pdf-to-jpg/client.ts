import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { $, $$, onInput, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  isPdfFile,
  loadZip,
  openPdf,
  parsePageRanges,
  PdfPasswordError,
  readBytes,
  renderPage,
  withSuffix,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="pdf-to-jpg"]');

if (root) {
  // iOS Safari refuses (renders blank) any canvas over 16,777,216 pixels, so
  // phones and iPads get the lower ceiling. Elsewhere we keep renderPage's
  // default of 40 MP (~160 MB of RGBA per canvas). Every browser we target
  // also handles 16,384 px per side; beyond that some fail to encode.
  const IS_IOS =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const MAX_PIXELS = IS_IOS ? 16_777_216 : 40_000_000;
  const MAX_SIDE = 16_384;
  // pdf.js paints white when page.render() gets no background, so a fully
  // transparent fill colour is how we ask for an alpha-preserving render.
  const TRANSPARENT = 'rgba(0, 0, 0, 0)';
  const PREVIEW_PX = 320;

  const dropzone = $('#p2j-dropzone', root)!;
  const fileEl = $('#p2j-file', root)!;
  const formatSelect = $<HTMLSelectElement>('#p2j-format', root)!;
  const dpiSelect = $<HTMLSelectElement>('#p2j-dpi', root)!;
  const qualityField = $('#p2j-quality-field', root)!;
  const qualityInput = $<HTMLInputElement>('#p2j-quality', root)!;
  const qualityValue = $('#p2j-quality-value', root)!;
  const transparentRow = $('#p2j-transparent-row', root)!;
  const transparentInput = $<HTMLInputElement>('#p2j-transparent', root)!;
  const allRadio = $<HTMLInputElement>('#p2j-pages-all', root)!;
  const someRadio = $<HTMLInputElement>('#p2j-pages-some', root)!;
  const rangeInput = $<HTMLInputElement>('#p2j-range', root)!;
  const rangeError = $('#p2j-range-error', root)!;
  const srcLabel = $('#p2j-src-label', root)!;
  const srcSize = $('#p2j-src-size', root)!;
  const outLabel = $('#p2j-out-label', root)!;
  const outSize = $('#p2j-out-size', root)!;
  const countEl = $('#p2j-count', root)!;
  const errorEl = $('#p2j-error', root)!;
  const convertBtn = $<HTMLButtonElement>('#p2j-convert', root)!;
  const cancelBtn = $<HTMLButtonElement>('#p2j-cancel', root)!;
  const downloadAllBtn = $<HTMLButtonElement>('#p2j-download-all', root)!;
  const clearBtn = $<HTMLButtonElement>('#p2j-clear', root)!;
  const statusEl = $('#p2j-status', root)!;
  const progressEl = $<HTMLProgressElement>('#p2j-progress', root)!;
  const resultsList = $<HTMLUListElement>('#p2j-results', root)!;

  const INITIAL_STATUS = statusEl.textContent ?? '';

  type Format = 'jpg' | 'png';
  interface Settings {
    format: Format;
    dpi: number;
    quality: number;
    transparent: boolean;
  }
  interface Result {
    page: number;
    name: string;
    blob: Blob;
    previewUrl: string;
  }

  let doc: PDFDocumentProxy | null = null;
  let fileName = '';
  /** Bumped on every new file / clear so stale async work can bail. */
  let loadToken = 0;
  /** Page sizes in PDF points (rotation applied), cached per page number. */
  const pageSizes = new Map<number, { w: number; h: number }>();
  const results: Result[] = [];
  let running: AbortController | null = null;
  let zipping = false;
  /** Settings the current results were made with, to flag stale output. */
  let resultKey = '';
  let lastSummary = '';

  // ---------- Pure helpers ----------

  function readSettings(): Settings {
    const dpi = Number(dpiSelect.value);
    const q = parseFloat(qualityInput.value);
    const format: Format = formatSelect.value === 'png' ? 'png' : 'jpg';
    return {
      format,
      dpi: dpi === 72 || dpi === 300 ? dpi : 150,
      quality: Number.isFinite(q) ? Math.min(1, Math.max(0.5, q)) : 0.9,
      transparent: format === 'png' && transparentInput.checked,
    };
  }

  function settingsKey(s: Settings): string {
    return `${s.format}|${s.dpi}|${s.format === 'jpg' ? s.quality : ''}|${s.transparent}`;
  }

  /**
   * The scale actually used for a page: dpi/72, reduced if the canvas would
   * break the pixel or side cap. Width/height mirror renderPage, which sizes
   * the canvas with Math.floor.
   */
  function plan(wPt: number, hPt: number, dpi: number) {
    const wanted = dpi / 72;
    let scale = wanted;
    const area = wPt * scale * hPt * scale;
    if (area > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / area) * 0.9999;
    scale = Math.min(scale, (MAX_SIDE - 1) / wPt, (MAX_SIDE - 1) / hPt);
    return {
      scale,
      width: Math.floor(wPt * scale),
      height: Math.floor(hPt * scale),
      capped: scale < wanted - 1e-9,
      effectiveDpi: Math.round(scale * 72),
    };
  }

  const PAPER: [string, number, number][] = [
    ['A5', 148, 210],
    ['A4', 210, 297],
    ['A3', 297, 420],
    ['Letter', 215.9, 279.4],
    ['Legal', 215.9, 355.6],
  ];

  function describeSize(wPt: number, hPt: number): string {
    const wMm = (wPt / 72) * 25.4;
    const hMm = (hPt / 72) * 25.4;
    const a = Math.min(wMm, hMm);
    const b = Math.max(wMm, hMm);
    const named = PAPER.find(([, x, y]) => Math.abs(a - x) < 1.5 && Math.abs(b - y) < 1.5);
    const dims = `${Math.round(wMm)} × ${Math.round(hMm)} mm`;
    return named ? `${named[0]} · ${dims}` : dims;
  }

  function pad(n: number, total: number): string {
    return String(n).padStart(String(total).length, '0');
  }

  function stemOf(name: string): string {
    return name.replace(/\.[^.]+$/, '').trim() || 'document';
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

  const nextTick = () => new Promise<void>((r) => setTimeout(r, 0));

  /** Selected page numbers, or an error message. */
  function selection(): { pages: number[] } | { error: string } | null {
    if (!doc) return null;
    const n = doc.numPages;
    if (allRadio.checked) return { pages: Array.from({ length: n }, (_, i) => i + 1) };
    const text = rangeInput.value.trim();
    if (!text) return { error: `Type the pages you want, e.g. 1-3 or 2, 5 — this PDF has ${n} page${n === 1 ? '' : 's'}.` };
    const parsed = parsePageRanges(text, n);
    if ('pages' in parsed && parsed.pages.length === 0) return { error: 'That selection contains no pages.' };
    return parsed;
  }

  async function pageSize(n: number): Promise<{ w: number; h: number }> {
    const cached = pageSizes.get(n);
    if (cached) return cached;
    const page = await doc!.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const size = { w: vp.width, h: vp.height };
    pageSizes.set(n, size);
    return size;
  }

  // ---------- UI state ----------

  function syncFormatControls(): void {
    const s = readSettings();
    qualityField.hidden = s.format !== 'jpg';
    qualityInput.disabled = s.format !== 'jpg';
    transparentRow.hidden = s.format !== 'png';
    transparentInput.disabled = s.format !== 'png';
    convertBtn.textContent = `Convert to ${s.format.toUpperCase()}`;
  }

  function updateButtons(): void {
    const sel = selection();
    const valid = !!sel && 'pages' in sel && sel.pages.length > 0;
    convertBtn.disabled = !doc || !!running || !valid;
    convertBtn.hidden = !!running;
    cancelBtn.hidden = !running;
    downloadAllBtn.disabled = results.length === 0 || !!running || zipping;
    const ext = results[0]?.name.split('.').pop()?.toUpperCase() ?? 'image';
    downloadAllBtn.textContent = results.length === 1 ? `Download ${ext}` : 'Download all (ZIP)';
    clearBtn.disabled = !doc && results.length === 0 && !fileName;
  }

  function setStatus(text: string): void {
    statusEl.textContent = text;
  }

  let estimateToken = 0;
  async function updateEstimate(): Promise<void> {
    const s = readSettings();
    const token = ++estimateToken;
    const sel = selection();
    rangeError.textContent = sel && 'error' in sel && someRadio.checked ? sel.error : '';
    updateButtons();
    if (!doc || !sel || 'error' in sel) {
      outLabel.textContent = `Page 1 at ${s.dpi} dpi`;
      srcLabel.textContent = 'PDF page size';
      srcSize.textContent = '–';
      outSize.textContent = '–';
      countEl.textContent = doc ? `0 of ${doc.numPages}` : '–';
      return;
    }
    const first = sel.pages[0]!;
    countEl.textContent = sel.pages.length === doc.numPages ? String(doc.numPages) : `${sel.pages.length} of ${doc.numPages}`;
    srcLabel.textContent = `Page ${first} in the PDF`;
    outLabel.textContent = `Page ${first} at ${s.dpi} dpi`;
    let size: { w: number; h: number };
    try {
      size = await pageSize(first);
    } catch {
      if (token === estimateToken) outSize.textContent = '–';
      return;
    }
    if (token !== estimateToken) return;
    const p = plan(size.w, size.h, s.dpi);
    srcSize.textContent = describeSize(size.w, size.h);
    outSize.textContent = `${p.width} × ${p.height} px` + (p.capped ? ` (capped to ${p.effectiveDpi} dpi)` : '');

    // Flag stale results without discarding them.
    if (results.length && !running) {
      setStatus(
        settingsKey(s) === resultKey
          ? lastSummary
          : 'Settings changed since these images were made — press Convert to render them again with the new settings.'
      );
    }
  }

  // ---------- Results ----------

  function clearResults(): void {
    for (const r of results) URL.revokeObjectURL(r.previewUrl);
    results.length = 0;
    resultsList.replaceChildren();
    resultKey = '';
    lastSummary = '';
    progressEl.hidden = true;
  }

  function addResultItem(r: Result, width: number, height: number, cappedDpi: number | null): void {
    const li = document.createElement('li');
    li.className = 'p2j-item';

    const thumb = document.createElement('div');
    thumb.className = 'p2j-thumb';
    if (r.previewUrl) {
      const img = document.createElement('img');
      img.src = r.previewUrl;
      img.alt = `Preview of page ${r.page}`;
      img.decoding = 'async';
      const ratio = Math.min(1, PREVIEW_PX / Math.max(width, height));
      img.width = Math.max(1, Math.round(width * ratio));
      img.height = Math.max(1, Math.round(height * ratio));
      thumb.appendChild(img);
    }

    const meta = document.createElement('div');
    meta.className = 'p2j-meta';
    const title = document.createElement('strong');
    title.textContent = `Page ${r.page}`;
    const info = document.createElement('span');
    info.className = 'field-hint';
    info.textContent = `${width} × ${height} px · ${formatBytes(r.blob.size)}`;
    meta.append(title, info);
    if (cappedDpi !== null) {
      const badge = document.createElement('span');
      badge.className = 'badge badge-warn';
      badge.textContent = `Reduced to ${cappedDpi} dpi`;
      badge.title = 'This page was too large to render at the chosen resolution within the browser’s canvas limit.';
      meta.appendChild(badge);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = 'Download';
    btn.setAttribute('aria-label', `Download page ${r.page} as ${r.name}`);
    btn.addEventListener('click', () => downloadBlob(r.blob, r.name));

    li.append(thumb, meta, btn);
    resultsList.appendChild(li);
  }

  function addFailedItem(page: number, message: string): void {
    const li = document.createElement('li');
    li.className = 'p2j-item';
    const meta = document.createElement('div');
    meta.className = 'p2j-meta';
    const title = document.createElement('strong');
    title.textContent = `Page ${page}`;
    const err = document.createElement('span');
    err.className = 'field-error';
    err.textContent = message;
    meta.append(title, err);
    li.appendChild(meta);
    resultsList.appendChild(li);
  }

  async function makePreview(src: HTMLCanvasElement, keepAlpha: boolean): Promise<string> {
    const ratio = Math.min(1, PREVIEW_PX / Math.max(src.width, src.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(src.width * ratio));
    c.height = Math.max(1, Math.round(src.height * ratio));
    try {
      const ctx = c.getContext('2d');
      if (!ctx) return '';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, c.width, c.height);
      const blob = await toBlob(c, keepAlpha ? 'image/png' : 'image/jpeg', 0.8);
      return blob ? URL.createObjectURL(blob) : '';
    } finally {
      c.width = 0;
      c.height = 0;
    }
  }

  function listPages(nums: number[]): string {
    if (nums.length <= 1) return `Page ${nums[0]}`;
    if (nums.length > 6) return `${nums.length} pages`;
    return `Pages ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
  }

  // ---------- Conversion ----------

  async function convert(): Promise<void> {
    if (!doc || running) return;
    const sel = selection();
    if (!sel || 'error' in sel) {
      if (sel && 'error' in sel) rangeError.textContent = sel.error;
      return;
    }
    const pdf = doc;
    const s = readSettings();
    const pages = sel.pages;
    const total = pdf.numPages;
    const stem = stemOf(fileName);
    const mime = s.format === 'jpg' ? 'image/jpeg' : 'image/png';
    const ctrl = new AbortController();

    clearResults();
    errorEl.textContent = '';
    running = ctrl;
    resultKey = settingsKey(s);
    progressEl.max = pages.length;
    progressEl.value = 0;
    progressEl.hidden = false;
    updateButtons();
    cancelBtn.focus();

    const reduced: number[] = [];
    const failed: number[] = [];
    let bytes = 0;

    for (let i = 0; i < pages.length; i++) {
      if (ctrl.signal.aborted) break;
      const n = pages[i]!;
      setStatus(
        pages.length === total
          ? `Rendering page ${n} of ${total}…`
          : `Rendering page ${n} (${i + 1} of ${pages.length})…`
      );
      let page: PDFPageProxy | null = null;
      let canvas: HTMLCanvasElement | null = null;
      try {
        page = await pdf.getPage(n);
        const vp = page.getViewport({ scale: 1 });
        const p = plan(vp.width, vp.height, s.dpi);
        canvas = await renderPage(page, p.scale, {
          background: s.transparent ? TRANSPARENT : '#ffffff',
          maxPixels: MAX_PIXELS,
        });
        if (ctrl.signal.aborted) break;
        if (canvas.width < 1 || canvas.height < 1) throw new Error('This page has no visible area.');
        const blob = await toBlob(canvas, mime, s.format === 'jpg' ? s.quality : undefined);
        if (!blob || blob.size === 0) {
          throw new Error(`This browser could not encode a ${canvas.width} × ${canvas.height} px image.`);
        }
        const previewUrl = await makePreview(canvas, s.transparent);
        if (ctrl.signal.aborted) {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          break;
        }
        const r: Result = { page: n, name: `${stem}-page-${pad(n, total)}.${s.format}`, blob, previewUrl };
        results.push(r);
        bytes += blob.size;
        const cappedDpi = p.capped ? Math.round((canvas.width / vp.width) * 72) : null;
        if (cappedDpi !== null) reduced.push(n);
        addResultItem(r, canvas.width, canvas.height, cappedDpi);
      } catch (err) {
        if (ctrl.signal.aborted) break;
        failed.push(n);
        const msg =
          err instanceof Error && err.message.startsWith('This ')
            ? err.message
            : 'This page could not be drawn — its content may be damaged.';
        addFailedItem(n, msg);
      } finally {
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
        page?.cleanup();
      }
      progressEl.value = i + 1;
      updateButtons();
      // Let the browser paint the progress and handle input between pages.
      await nextTick();
    }

    const cancelled = ctrl.signal.aborted;
    // A newer file or Clear may have replaced this run; leave its UI alone.
    if (running !== ctrl) return;
    running = null;
    progressEl.hidden = true;

    const done = results.length;
    const kind = s.format.toUpperCase();
    let summary = cancelled
      ? `Cancelled after ${done} of ${pages.length} page${pages.length === 1 ? '' : 's'}.` +
        (done ? ` The finished page${done === 1 ? ' is' : 's are'} below.` : '')
      : `Done — ${done} page${done === 1 ? '' : 's'} rendered as ${kind} at ${s.dpi} dpi, ${formatBytes(bytes)} in total.`;
    if (reduced.length) {
      summary += ` ${listPages(reduced)} ${reduced.length === 1 ? 'was' : 'were'} too large for the ${
        MAX_PIXELS / 1_000_000 >= 20 ? '40' : '16.7'
      }-megapixel canvas limit and ${reduced.length === 1 ? 'was' : 'were'} rendered at a lower resolution (marked below).`;
    }
    if (failed.length) {
      summary += ` ${listPages(failed)} could not be rendered.`;
      errorEl.textContent = `${listPages(failed)} failed to render — the rest converted normally.`;
    }
    lastSummary = summary;
    setStatus(summary);
    updateButtons();
    if (done > 0) downloadAllBtn.focus();
    else convertBtn.focus();
  }

  async function downloadAll(): Promise<void> {
    if (results.length === 0) {
      showToast('Nothing to download yet — convert some pages first', 'error');
      return;
    }
    if (results.length === 1) {
      downloadBlob(results[0]!.blob, results[0]!.name);
      return;
    }
    zipping = true;
    updateButtons();
    const previous = statusEl.textContent ?? '';
    setStatus(`Packing ${results.length} images into a ZIP…`);
    try {
      const { Zip, ZipPassThrough } = await loadZip();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      const snapshot = results.slice();
      await new Promise<void>((resolve, reject) => {
        const zip = new Zip((err, data, final) => {
          if (err) return reject(err);
          chunks.push(data as Uint8Array<ArrayBuffer>);
          if (final) resolve();
        });
        (async () => {
          // JPEG and PNG are already compressed, so entries are stored as-is.
          for (const r of snapshot) {
            const entry = new ZipPassThrough(r.name);
            zip.add(entry);
            entry.push(new Uint8Array(await r.blob.arrayBuffer()), true);
            await nextTick();
          }
          zip.end();
        })().catch(reject);
      });
      downloadBlob(new Blob(chunks, { type: 'application/zip' }), withSuffix(fileName || 'document.pdf', '-pages', 'zip'));
      setStatus(previous);
    } catch {
      setStatus(previous);
      errorEl.textContent = 'The ZIP could not be built — the browser may be out of memory. Download the pages one at a time instead.';
    } finally {
      zipping = false;
      updateButtons();
    }
  }

  // ---------- Loading ----------

  function closeDoc(): void {
    if (doc) {
      const d = doc;
      doc = null;
      // pdf.js 6 removed PDFDocumentProxy#destroy; the loading task owns the
      // worker and the parsed document.
      void d.loadingTask.destroy();
    }
    pageSizes.clear();
  }

  function resetAll(): void {
    loadToken++;
    running?.abort();
    running = null;
    clearResults();
    closeDoc();
    fileName = '';
    errorEl.textContent = '';
    rangeError.textContent = '';
  }

  async function handleFiles(files: File[]): Promise<void> {
    if (files.length === 0) return;
    resetAll();
    const token = loadToken;

    let file = files[0]!;
    if (files.length > 1) {
      for (const f of files) {
        if (await isPdfFile(f)) {
          file = f;
          break;
        }
      }
    }
    const name = file.name || 'document.pdf';
    const note = files.length > 1 ? ` Only one PDF at a time — the other ${files.length - 1} file${files.length === 2 ? ' was' : 's were'} set aside.` : '';

    const fail = (message: string) => {
      if (token !== loadToken) return;
      fileEl.textContent = 'No PDF open. Choose another file to try again.';
      errorEl.textContent = message;
      setStatus(INITIAL_STATUS);
      void updateEstimate();
    };

    if (file.size === 0) return fail(`“${name}” is empty (0 bytes), so there are no pages to render.`);
    if (!(await isPdfFile(file))) {
      return fail(`“${name}” isn’t a PDF. This tool reads PDF files only — export or print the document to PDF first.`);
    }

    fileEl.textContent = `Opening ${name}…`;
    let opened: PDFDocumentProxy;
    try {
      const bytes = await readBytes(file);
      opened = await openPdf(bytes);
    } catch (err) {
      if (err instanceof PdfPasswordError) {
        return fail(
          `“${name}” is password-protected. Open it in your PDF reader with the password, save an unprotected copy, then convert that copy.`
        );
      }
      return fail(err instanceof Error ? err.message : 'The PDF could not be opened.');
    }
    if (token !== loadToken) {
      void opened.loadingTask.destroy();
      return;
    }
    doc = opened;
    fileName = name;
    const n = doc.numPages;
    fileEl.textContent = `${name} · ${n} page${n === 1 ? '' : 's'} · ${formatBytes(file.size)}.${note}`;
    setStatus(`Ready. Press Convert to render ${n === 1 ? 'the page' : 'the selected pages'}.`);
    await updateEstimate();
    if (n === 0) fail('This PDF has no pages.');
  }

  // ---------- Wiring ----------

  wireDropzone(dropzone, (files) => void handleFiles(files), 'application/pdf,.pdf');
  // wireDropzone creates a multi-select input; this tool takes one PDF.
  const picker = dropzone.querySelector<HTMLInputElement>('input[type="file"]');
  if (picker) picker.multiple = false;

  onInput(qualityInput, () => {
    const q = parseFloat(qualityInput.value);
    qualityValue.textContent = Number.isFinite(q) ? q.toFixed(2) : '0.90';
    void updateEstimate();
  });

  formatSelect.addEventListener('change', () => {
    syncFormatControls();
    void updateEstimate();
  });
  dpiSelect.addEventListener('change', () => void updateEstimate());
  transparentInput.addEventListener('change', () => void updateEstimate());
  for (const radio of $$<HTMLInputElement>('input[name="p2j-pages"]', root)) {
    radio.addEventListener('change', () => {
      if (someRadio.checked && document.activeElement === someRadio && !rangeInput.value) rangeInput.focus();
      void updateEstimate();
    });
  }
  onInput(rangeInput, () => {
    if (!someRadio.checked) someRadio.checked = true;
    void updateEstimate();
  }, 150);
  rangeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !convertBtn.disabled) void convert();
  });

  convertBtn.addEventListener('click', () => void convert());
  cancelBtn.addEventListener('click', () => {
    if (!running) return;
    running.abort();
    setStatus('Cancelling after the current page…');
  });
  downloadAllBtn.addEventListener('click', () => void downloadAll());
  clearBtn.addEventListener('click', () => {
    resetAll();
    fileEl.textContent = 'No PDF open yet. Choose the format, resolution and pages below, then open a file.';
    setStatus(INITIAL_STATUS);
    void updateEstimate();
    dropzone.focus();
  });

  syncFormatControls();
  void updateEstimate();
}
