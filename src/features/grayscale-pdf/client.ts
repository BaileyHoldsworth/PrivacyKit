import type { PDFDocumentProxy } from 'pdfjs-dist';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { isPdfFile, loadPdfLib, openPdf, PdfPasswordError, readBytes, renderPage, tick, withSuffix } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="grayscale-pdf"]');

type Mode = 'grey' | 'bw';

const MAX_BYTES = 200 * 1024 * 1024;
/** Pixels converted per slice, so no single task runs long. */
const STRIP_PIXELS = 600_000;

/** ITU-R BT.601 luma, rounded to 0–255. */
const luma = (r: number, g: number, b: number) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);

/**
 * Convert a canvas in place, strip by strip. Greyscale writes Y to all three
 * channels; black-and-white writes 0 or 255 and, when `bits` is given, also
 * packs the result one bit per pixel (1 = white), rows padded to whole bytes.
 */
async function convertCanvas(
  canvas: HTMLCanvasElement,
  mode: Mode,
  threshold: number,
  bits?: Uint8Array,
  alive: () => boolean = () => true
): Promise<boolean> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { width, height } = canvas;
  const rowBytes = (width + 7) >> 3;
  const rows = Math.max(1, Math.floor(STRIP_PIXELS / width));
  for (let y0 = 0; y0 < height; y0 += rows) {
    if (!alive()) return false;
    const h = Math.min(rows, height - y0);
    const img = ctx.getImageData(0, y0, width, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let v = luma(d[i]!, d[i + 1]!, d[i + 2]!);
        if (mode === 'bw') {
          v = v >= threshold ? 255 : 0;
          if (bits && v) {
            const at = (y0 + y) * rowBytes + (x >> 3);
            bits[at] = (bits[at] ?? 0) | (0x80 >> (x & 7));
          }
        }
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
    }
    ctx.putImageData(img, 0, y0);
    await tick();
  }
  return true;
}

/** zlib-wrapped deflate via the browser's own compressor (off the main thread). */
async function zlib(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

if (root) {
  const dropzone = $('#gpdf-dropzone', root)!;
  const dropTitle = $('#gpdf-drop-title', root)!;
  const statName = $('#gpdf-stat-name', root)!;
  const statPages = $('#gpdf-stat-pages', root)!;
  const statBefore = $('#gpdf-stat-before', root)!;
  const statAfter = $('#gpdf-stat-after', root)!;
  const errorEl = $('#gpdf-error', root)!;
  const modeSel = $<HTMLSelectElement>('#gpdf-mode', root)!;
  const dpiSel = $<HTMLSelectElement>('#gpdf-dpi', root)!;
  const qualityField = $('#gpdf-quality-field', root)!;
  const quality = $<HTMLInputElement>('#gpdf-quality', root)!;
  const qualityValue = $('#gpdf-quality-value', root)!;
  const thresholdField = $('#gpdf-threshold-field', root)!;
  const threshold = $<HTMLInputElement>('#gpdf-threshold', root)!;
  const thresholdValue = $('#gpdf-threshold-value', root)!;
  const thresholdHint = $('#gpdf-threshold-hint', root)!;
  const before = $('#gpdf-before', root)!;
  const after = $('#gpdf-after', root)!;
  const afterCap = $('#gpdf-after-cap', root)!;
  const goBtn = $<HTMLButtonElement>('#gpdf-go', root)!;
  const cancelBtn = $<HTMLButtonElement>('#gpdf-cancel', root)!;
  const clearBtn = $<HTMLButtonElement>('#gpdf-clear', root)!;
  const statusEl = $('#gpdf-status', root)!;
  const progress = $<HTMLProgressElement>('#gpdf-progress', root)!;
  const IDLE_STATUS = statusEl.textContent?.trim() ?? '';
  const BEFORE_EMPTY = before.innerHTML;
  const AFTER_EMPTY = after.innerHTML;

  let gen = 0;
  let previewGen = 0;
  let busy = false;
  let cancelled = false;
  let doc: PDFDocumentProxy | null = null;
  let fileName = '';
  let fileSize = 0;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const mode = () => modeSel.value as Mode;

  function syncOptions(): void {
    const bw = mode() === 'bw';
    qualityField.hidden = bw;
    thresholdField.hidden = !bw;
    thresholdHint.hidden = !bw;
    qualityValue.textContent = Number(quality.value).toFixed(2);
    thresholdValue.textContent = threshold.value;
    afterCap.textContent = `${bw ? 'Black and white' : 'Greyscale'} page 1, at preview size (thin text looks rougher than in the saved file)`;
  }

  function refresh(): void {
    const loaded = doc !== null;
    goBtn.disabled = busy || !loaded;
    goBtn.textContent = busy ? 'Converting…' : 'Convert and download';
    cancelBtn.hidden = !busy;
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    for (const el of [modeSel, dpiSel, quality, threshold]) el.disabled = busy;
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
  }

  // ---------- Preview ----------

  async function drawPreview(withOriginal: boolean): Promise<void> {
    if (!doc) return;
    const my = ++previewGen;
    try {
      const page = await doc.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, (560 / Math.max(base.width, base.height)) * Math.min(2, window.devicePixelRatio || 1));
      const original = await renderPage(page, scale);
      page.cleanup();
      if (my !== previewGen) return;
      const converted = document.createElement('canvas');
      converted.width = original.width;
      converted.height = original.height;
      converted.getContext('2d')!.drawImage(original, 0, 0);
      const ok = await convertCanvas(converted, mode(), Number(threshold.value), undefined, () => my === previewGen);
      if (!ok || my !== previewGen) return;
      original.setAttribute('aria-hidden', 'true');
      converted.setAttribute('role', 'img');
      converted.setAttribute('aria-label', `Page 1 after conversion to ${mode() === 'bw' ? 'black and white' : 'greyscale'}`);
      if (withOriginal) before.replaceChildren(original);
      after.replaceChildren(converted);
    } catch {
      if (my !== previewGen) return;
      after.textContent = 'Page 1 couldn’t be drawn for a preview.';
    }
  }

  function schedulePreview(): void {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => void drawPreview(false), 180);
  }

  // ---------- Converting ----------

  async function convert(): Promise<void> {
    if (!doc || busy) return;
    const my = gen;
    const m = mode();
    const dpi = Number(dpiSel.value);
    const q = Number(quality.value);
    const t = Number(threshold.value);
    busy = true;
    cancelled = false;
    errorEl.textContent = '';
    statAfter.textContent = '–';
    refresh();
    progress.hidden = false;
    progress.max = doc.numPages;
    progress.value = 0;
    const alive = () => my === gen && !cancelled;
    try {
      const lib = await loadPdfLib();
      const out = await lib.PDFDocument.create();
      for (let n = 1; n <= doc.numPages; n++) {
        if (!alive()) break;
        statusEl.textContent = `Converting page ${n} of ${doc.numPages} at ${dpi} dpi…`;
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const canvas = await renderPage(page, dpi / 72);
        page.cleanup();
        const rowBytes = (canvas.width + 7) >> 3;
        const bits = m === 'bw' ? new Uint8Array(rowBytes * canvas.height) : undefined;
        if (!(await convertCanvas(canvas, m, t, bits, alive))) break;
        const sheet = out.addPage([base.width, base.height]);
        if (m === 'grey') {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
          if (!blob) throw new Error('encode');
          const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
          sheet.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
        } else {
          const data = await zlib(bits!);
          const ref = out.context.register(
            out.context.stream(data, {
              Type: 'XObject',
              Subtype: 'Image',
              Width: canvas.width,
              Height: canvas.height,
              ColorSpace: 'DeviceGray',
              BitsPerComponent: 1,
              Filter: 'FlateDecode',
            })
          );
          const name = sheet.node.newXObject('Im', ref);
          sheet.pushOperators(
            lib.pushGraphicsState(),
            lib.concatTransformationMatrix(base.width, 0, 0, base.height, 0, 0),
            lib.drawObject(name),
            lib.popGraphicsState()
          );
        }
        canvas.width = 0;
        canvas.height = 0;
        progress.value = n;
        await tick();
      }
      if (my !== gen) return;
      if (cancelled) {
        statusEl.textContent = 'Cancelled. Nothing was downloaded.';
        return;
      }
      const bytes = await out.save({ objectsPerTick: 50 });
      if (my !== gen) return;
      const name = withSuffix(fileName, m === 'bw' ? '-black-and-white' : '-greyscale');
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
      showToast(`Saved ${name}`);
      statAfter.textContent = formatBytes(bytes.length);
      const ratio = fileSize ? bytes.length / fileSize : 1;
      const change = Math.round((ratio - 1) * 100);
      const versus =
        ratio >= 2
          ? `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)} times the original’s size`
          : change === 0
            ? 'about the same size as the original'
            : change > 0
              ? `${change}% larger than the original`
              : `${-change}% smaller than the original`;
      statusEl.textContent =
        `Saved ${name}: ${plural(doc.numPages, 'page')} at ${dpi} dpi, ${formatBytes(bytes.length)}, ${versus}.` +
        (change > 0 ? ' Typed PDFs grow because each page is now a picture; black and white mode or a lower resolution shrinks it.' : '');
    } catch {
      if (my !== gen) return;
      errorEl.textContent = 'Converting failed, most likely for lack of memory on a large page. Try a lower resolution.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        progress.hidden = true;
        refresh();
      }
    }
  }

  // ---------- Loading ----------

  function reset(): void {
    gen++;
    previewGen++;
    clearTimeout(previewTimer);
    if (doc) void doc.loadingTask.destroy();
    doc = null;
    fileName = '';
    fileSize = 0;
    statName.textContent = '–';
    statPages.textContent = '–';
    statBefore.textContent = '–';
    statAfter.textContent = '–';
    errorEl.textContent = '';
    before.innerHTML = BEFORE_EMPTY;
    after.innerHTML = AFTER_EMPTY;
    progress.hidden = true;
    statusEl.textContent = IDLE_STATUS;
  }

  async function loadFile(file: File): Promise<void> {
    reset();
    const my = gen;
    const label = file.name || 'This file';
    const fail = (msg: string) => {
      if (my !== gen) return;
      errorEl.textContent = msg;
      statusEl.textContent = 'Nothing was opened.';
      refresh();
    };
    refresh();
    if (file.size === 0) return fail(`“${label}” is empty (0 bytes), so there are no pages to convert.`);
    if (file.size > MAX_BYTES) return fail(`“${label}” is ${formatBytes(file.size)}, over the 200 MB limit for converting a PDF inside the browser.`);
    if (!(await isPdfFile(file).catch(() => false))) return fail(`“${label}” isn’t a PDF. Choose a file ending in .pdf.`);
    statusEl.textContent = `Opening ${label}…`;
    try {
      const opened = await openPdf(await readBytes(file));
      if (my !== gen) {
        void opened.loadingTask.destroy();
        return;
      }
      doc = opened;
    } catch (err) {
      return fail(
        err instanceof PdfPasswordError
          ? 'This PDF needs a password to open. Make an unprotected copy with Unlock PDF, then convert that copy.'
          : err instanceof Error
            ? err.message
            : 'The PDF could not be opened.'
      );
    }
    fileName = file.name || 'document.pdf';
    fileSize = file.size;
    statName.textContent = fileName;
    statPages.textContent = String(doc.numPages);
    statBefore.textContent = formatBytes(file.size);
    statusEl.textContent = `Ready: ${plural(doc.numPages, 'page')}. Check page 1 below, then press Convert and download.`;
    refresh();
    await drawPreview(true);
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

  modeSel.addEventListener('change', () => {
    syncOptions();
    statAfter.textContent = '–';
    schedulePreview();
  });
  threshold.addEventListener('input', () => {
    syncOptions();
    schedulePreview();
  });
  quality.addEventListener('input', () => {
    syncOptions();
    statAfter.textContent = '–';
  });
  dpiSel.addEventListener('change', () => {
    statAfter.textContent = '–';
  });
  goBtn.addEventListener('click', () => void convert());
  cancelBtn.addEventListener('click', () => {
    cancelled = true;
    statusEl.textContent = 'Cancelling after this page…';
  });
  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    refresh();
    dropzone.focus();
  });

  syncOptions();
  refresh();
}
