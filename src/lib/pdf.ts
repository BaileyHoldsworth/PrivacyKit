/**
 * Shared PDF plumbing for the PDF tools. Everything runs in the browser:
 *
 * - pdf.js (Apache-2.0) READS and RENDERS pages (thumbnails, PDF → image).
 *   Its worker is bundled by Vite; its runtime assets (CMaps, metric fonts,
 *   image decoders, ICC profile) are copied to /vendor/pdfjs/ at build time
 *   by scripts/copy-pdfjs-assets.mjs. Scripting and eval stay disabled.
 * - pdf-lib (MIT) WRITES PDFs (merge, split, images → PDF, stamping).
 * - fflate (MIT) zips multi-file downloads.
 *
 * All three are loaded lazily (dynamic import) the first time a tool needs
 * them, so a PDF tool page costs nothing extra until a file is dropped.
 */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

type PdfjsModule = typeof import('pdfjs-dist');

const VENDOR = '/vendor/pdfjs/';

let pdfjsPromise: Promise<PdfjsModule> | null = null;

/** pdf.js with its worker configured. Cached after the first call. */
export function loadPdfjs(): Promise<PdfjsModule> {
  pdfjsPromise ??= (async () => {
    const [lib, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  })().catch((err) => {
    pdfjsPromise = null; // allow a retry (e.g. after going back online)
    throw err;
  });
  return pdfjsPromise;
}

/** pdf-lib, loaded on demand. */
export const loadPdfLib = () => import('pdf-lib');

/** fflate's zipSync, loaded on demand. */
export const loadZip = () => import('fflate');

/** True if the file looks like a PDF (by type, extension or magic bytes). */
export async function isPdfFile(file: File): Promise<boolean> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return true;
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...head) === '%PDF-';
}

/** Read a File into bytes. pdf.js transfers (detaches) the buffer it is
 * given, so pass it a copy (`bytes.slice()`) if you also need the bytes for
 * pdf-lib. */
export async function readBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export class PdfPasswordError extends Error {
  constructor() {
    super('This PDF is password-protected. Remove the password in your PDF reader first, then try again.');
    this.name = 'PdfPasswordError';
  }
}

/**
 * Open a PDF with pdf.js for reading/rendering. Throws PdfPasswordError for
 * encrypted files and a plain Error with a readable message for damaged ones.
 * When finished, release it with `doc.loadingTask.destroy()` (pdf.js 6 has
 * no `doc.destroy()`).
 */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data: bytes.slice(), // pdf.js detaches the buffer it receives
    cMapUrl: `${VENDOR}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${VENDOR}standard_fonts/`,
    wasmUrl: `${VENDOR}wasm/`,
    iccUrl: `${VENDOR}iccs/`,
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (err) {
    void task.destroy(); // a failed open would otherwise leave its worker running
    const name = (err as { name?: string })?.name;
    if (name === 'PasswordException') throw new PdfPasswordError();
    if (name === 'InvalidPDFException') throw new Error('This file isn’t a readable PDF. It may be damaged, or not a PDF at all.');
    throw new Error('The PDF could not be opened. It may be damaged or use features this browser can’t read.');
  }
}

/**
 * Render one page to a new canvas at `scale` (1 = 72 dpi; 2 ≈ 144 dpi).
 * `maxPixels` caps width × height so a huge page can't exhaust memory; the
 * scale is reduced to fit when needed. `background` defaults to white (JPEG
 * has no alpha); pass `null` for a transparent canvas (PNG).
 */
export async function renderPage(
  page: PDFPageProxy,
  scale: number,
  { background = '#ffffff', maxPixels = 40_000_000 }: { background?: string | null; maxPixels?: number } = {}
): Promise<HTMLCanvasElement> {
  let viewport = page.getViewport({ scale });
  const pixels = viewport.width * viewport.height;
  if (pixels > maxPixels) viewport = page.getViewport({ scale: scale * Math.sqrt(maxPixels / pixels) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  if (background) {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  // pdf.js paints white when no background is given, so transparency has to
  // be requested explicitly.
  await page.render({ canvas, viewport, background: background ?? 'rgba(0, 0, 0, 0)' }).promise;
  return canvas;
}

/** Render a small thumbnail of page `n` (1-based) that fits `maxWidth` CSS px. */
export async function renderThumbnail(doc: PDFDocumentProxy, n: number, maxWidth = 160): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const scale = (maxWidth * Math.min(2, window.devicePixelRatio || 1)) / base.width;
  const canvas = await renderPage(page, scale);
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  page.cleanup();
  return canvas;
}

/**
 * Parse a page selection such as "1-3, 5, 8-" against a page count.
 * Returns 1-based page numbers in the order written (duplicates removed), or
 * an error message. Empty input selects nothing.
 */
export function parsePageRanges(input: string, pageCount: number): { pages: number[] } | { error: string } {
  const pages: number[] = [];
  const seen = new Set<number>();
  const parts = input.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const m = /^(\d+)?\s*(-)?\s*(\d+)?$/.exec(part);
    if (!m || (!m[1] && !m[3])) return { error: `“${part}” isn’t a page or range. Use forms like 3, 1-4 or 7-.` };
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : pageCount) : from;
    if (from < 1 || to < 1) return { error: 'Page numbers start at 1.' };
    if (from > pageCount || to > pageCount)
      return { error: `“${part}” goes past the last page: this PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}.` };
    const step = from <= to ? 1 : -1;
    for (let p = from; step > 0 ? p <= to : p >= to; p += step) {
      if (!seen.has(p)) {
        seen.add(p);
        pages.push(p);
      }
    }
  }
  return { pages };
}

/** Filename helper: "report.pdf" → "report-merged.pdf". */
export function withSuffix(name: string, suffix: string, ext = 'pdf'): string {
  const stem = name.replace(/\.[^.]+$/, '') || 'document';
  return `${stem}${suffix}.${ext}`;
}
