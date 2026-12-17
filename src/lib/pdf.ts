/**
 * Shared PDF plumbing for the PDF tools. Everything runs in the browser:
 *
 * - pdf.js (Apache-2.0) READS and RENDERS pages (thumbnails, PDF → image).
 *   Its worker is bundled by Vite; its runtime assets (CMaps, metric fonts,
 *   image decoders, ICC profile) are copied to /vendor/pdfjs/ at build time
 *   by scripts/copy-vendor-assets.mjs. PDF scripting is never enabled.
 * - pdf-lib (MIT) WRITES PDFs (merge, split, images → PDF, stamping).
 * - fflate (MIT) zips multi-file downloads.
 *
 * All three are loaded lazily (dynamic import) the first time a tool needs
 * them, so a PDF tool page costs nothing extra until a file is dropped.
 */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { PDFDocument, PDFPage, PDFPageLeaf, PDFRef } from 'pdf-lib';

type PdfjsModule = typeof import('pdfjs-dist');
/** The pdf-lib module namespace, as returned by loadPdfLib(). */
export type PdfLib = typeof import('pdf-lib');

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
  /** True when a password was supplied (openPdf's `password` option) but was wrong. */
  readonly incorrect: boolean;
  constructor(incorrect = false) {
    super(
      incorrect
        ? 'That password doesn’t open this PDF. Check it and try again.'
        : 'This PDF is password-protected. Remove the password in your PDF reader first, then try again.'
    );
    this.name = 'PdfPasswordError';
    this.incorrect = incorrect;
  }
}

/**
 * Open a PDF with pdf.js for reading/rendering. Throws PdfPasswordError for
 * encrypted files and a plain Error with a readable message for damaged ones.
 * When finished, release it with `doc.loadingTask.destroy()` (pdf.js 6 has
 * no `doc.destroy()`).
 */
export async function openPdf(bytes: Uint8Array, { password }: { password?: string } = {}): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data: bytes.slice(), // pdf.js detaches the buffer it receives
    cMapUrl: `${VENDOR}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${VENDOR}standard_fonts/`,
    wasmUrl: `${VENDOR}wasm/`,
    iccUrl: `${VENDOR}iccs/`,
    enableXfa: false,
    ...(password !== undefined ? { password } : {}),
  });
  try {
    return await task.promise;
  } catch (err) {
    void task.destroy(); // a failed open would otherwise leave its worker running
    const name = (err as { name?: string })?.name;
    if (name === 'PasswordException')
      throw new PdfPasswordError(password !== undefined && (err as { code?: number }).code === 2);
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
  // Create the context here, with an alpha channel. Given a bare canvas,
  // pdf.js asks for `{ alpha: false }`, which turns a transparent render black.
  const ctx = canvas.getContext('2d')!;
  if (background) {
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

// ---------------------------------------------------------------------------
// Editing helpers (rotate, organise, stamp). pdf-lib work runs on the main
// thread, so long loops yield with `tick()`.
// ---------------------------------------------------------------------------

/** Yield to the event loop so input and paint can run between chunks of work. */
export const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A PDF opened for rewriting: pdf-lib's document plus (when it opened) pdf.js's view of it. */
export interface EditablePdf {
  lib: PdfLib;
  doc: PDFDocument;
  /** pdf.js document for thumbnails and previews; null if pdf.js couldn't open it. */
  view: PDFDocumentProxy | null;
  pageCount: number;
}

/**
 * Validate a file and open it for editing with pdf-lib while pdf.js reads the
 * same bytes in its worker. Throws an Error whose message is ready to show
 * inline (empty, too large, not a PDF, encrypted, damaged, no pages), or a
 * PdfPasswordError when the file needs a password to open.
 */
export async function openForEditing(
  file: File,
  { maxBytes = 200 * 1024 * 1024, preview = true }: { maxBytes?: number; preview?: boolean } = {}
): Promise<EditablePdf> {
  const label = file.name || 'This file';
  const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;
  if (file.size === 0) throw new Error(`“${label}” is empty (0 bytes), so there are no pages to work with.`);
  if (file.size > maxBytes)
    throw new Error(`“${label}” is ${mb(file.size)}, over the ${mb(maxBytes)} limit for editing a PDF inside the browser.`);
  if (!(await isPdfFile(file).catch(() => false))) {
    throw new Error(
      /^image\//.test(file.type)
        ? `“${label}” is an image, not a PDF. JPG to PDF turns images into a PDF first.`
        : `“${label}” isn’t a PDF. Choose a file ending in .pdf.`
    );
  }
  let bytes: Uint8Array;
  try {
    bytes = await readBytes(file);
  } catch {
    throw new Error(`“${label}” couldn’t be read from disk. Try choosing it again.`);
  }
  let lib: PdfLib;
  try {
    lib = await loadPdfLib();
  } catch {
    throw new Error('The PDF writer failed to load. Check your connection and reload the page.');
  }
  const [libRes, viewRes] = await Promise.allSettled([
    // ignoreEncryption exposes `isEncrypted` instead of throwing pdf-lib's
    // EncryptedPDFError, which fails `instanceof` (an ES5-compiled subclass).
    lib.PDFDocument.load(bytes, { parseSpeed: lib.ParseSpeeds.Fast, updateMetadata: false, ignoreEncryption: true }),
    preview ? openPdf(bytes) : Promise.reject(new Error('skipped')),
  ]);
  const view = viewRes.status === 'fulfilled' ? viewRes.value : null;
  const drop = () => {
    if (view) void view.loadingTask.destroy();
  };
  if (viewRes.status === 'rejected' && viewRes.reason instanceof PdfPasswordError) throw new PdfPasswordError();
  if (libRes.status === 'rejected') {
    drop();
    throw new Error(`“${label}” couldn’t be read as a PDF. It may be damaged, cut short, or not really a PDF.`);
  }
  const doc = libRes.value;
  if (doc.isEncrypted) {
    drop();
    throw new Error(
      `“${label}” opens without a password but is encrypted with permission restrictions, and encrypted files can’t be rewritten here. If your reader allows printing, “Print to PDF” makes an unencrypted copy.`
    );
  }
  let pageCount = 0;
  try {
    pageCount = doc.getPageCount();
    doc.getPages();
  } catch {
    pageCount = 0;
  }
  if (pageCount === 0) {
    drop();
    throw new Error(`“${label}” has no readable pages. Its page tree may be damaged.`);
  }
  return { lib, doc, view, pageCount };
}

/**
 * A /Rotate value as viewers apply it: multiples of 90 folded into 0–270.
 * Anything else is invalid and, like pdf.js, treated as 0.
 */
export function normaliseRotation(angle: number): 0 | 90 | 180 | 270 {
  if (!Number.isFinite(angle) || angle % 90 !== 0) return 0;
  return (((((angle / 90) % 4) + 4) % 4) * 90) as 0 | 90 | 180 | 270;
}

/** A pdf-lib page's own or inherited /Rotate, normalised. */
export function pageRotation(page: PDFPage): 0 | 90 | 180 | 270 {
  try {
    return normaliseRotation(page.getRotation().angle);
  } catch {
    return 0;
  }
}

/** A page as a reader displays it, after its CropBox and /Rotate are applied. */
export interface PageFrame {
  /** Displayed width and height in points. */
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  /** Map a displayed point (origin bottom-left, x right, y up) to PDF user space. */
  toPdf(x: number, y: number): { x: number; y: number };
}

/**
 * Geometry for stamping where the reader will see it. The visible area is the
 * CropBox clipped to the MediaBox (as pdf.js does); /Rotate turns it clockwise
 * for display, so text drawn rotated anticlockwise by `rotation` degrees in
 * user space reads upright on screen.
 */
export function pageFrame(page: PDFPage): PageFrame {
  const rect = (r: { x: number; y: number; width: number; height: number }) => ({
    x0: Math.min(r.x, r.x + r.width),
    y0: Math.min(r.y, r.y + r.height),
    x1: Math.max(r.x, r.x + r.width),
    y1: Math.max(r.y, r.y + r.height),
  });
  const letter = { x0: 0, y0: 0, x1: 612, y1: 792 };
  let box = letter;
  try {
    const media = rect(page.getMediaBox());
    const crop = rect(page.getCropBox());
    const clipped = {
      x0: Math.max(media.x0, crop.x0),
      y0: Math.max(media.y0, crop.y0),
      x1: Math.min(media.x1, crop.x1),
      y1: Math.min(media.y1, crop.y1),
    };
    box = clipped.x1 > clipped.x0 && clipped.y1 > clipped.y0 ? clipped : media;
    if (!(box.x1 > box.x0 && box.y1 > box.y0)) box = letter;
  } catch {
    /* no usable MediaBox: fall back to US Letter, as pdf.js does */
  }
  const { x0, y0, x1, y1 } = box;
  const w = x1 - x0;
  const h = y1 - y0;
  const rotation = pageRotation(page);
  switch (rotation) {
    case 90:
      return { width: h, height: w, rotation, toPdf: (x, y) => ({ x: x1 - y, y: y0 + x }) };
    case 180:
      return { width: w, height: h, rotation, toPdf: (x, y) => ({ x: x1 - x, y: y1 - y }) };
    case 270:
      return { width: h, height: w, rotation, toPdf: (x, y) => ({ x: x0 + y, y: y1 - x }) };
    default:
      return { width: w, height: h, rotation, toPdf: (x, y) => ({ x: x0 + x, y: y0 + y }) };
  }
}

/**
 * Copy pages of `src` (0-based `indices`, in output order, repeats allowed)
 * onto the end of `out` and return the new pages.
 *
 * pdf-lib's copier follows every reference out of a page, so a link or an
 * annotation's /P pointing at another page would drag that page (and the
 * donor's page tree) in as hidden objects. The copier's map is pre-seeded so
 * page-tree nodes and pages not being copied resolve to null, and copied pages
 * resolve to their new references, which keeps links between copied pages
 * working; links left pointing at nothing are removed. A repeated page shares
 * its first copy's content and resources, and gets clones of its annotations
 * (form widgets are dropped, since one field can't sit on two pages).
 */
export async function copyPagesInto(lib: PdfLib, out: PDFDocument, src: PDFDocument, indices: number[]): Promise<PDFPage[]> {
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFNull, PDFObjectCopier } = lib;
  const copier = PDFObjectCopier.for(src.context, out.context);
  const map = (copier as unknown as { traversedObjects?: unknown }).traversedObjects;
  const srcPages = src.getPages();
  const added: PDFPage[] = [];

  if (!(map instanceof Map)) {
    // pdf-lib internals changed: fall back to the public API.
    const copied = await out.copyPages(src, indices);
    for (const page of copied) added.push(out.addPage(page));
    return added;
  }

  const annotRefs = (page: PDFPage): PDFRef[] => {
    const annots = page.node.Annots();
    return annots ? annots.asArray().filter((x): x is PDFRef => x instanceof PDFRef) : [];
  };
  const chosen = new Set(indices);
  const keptAnnots = new Set<PDFRef>();
  for (const i of chosen) for (const ref of annotRefs(srcPages[i]!)) keptAnnots.add(ref);
  const Parent = PDFName.of('Parent');
  srcPages.forEach((page, i) => {
    let parent = page.node.get(Parent);
    while (parent instanceof PDFRef && !map.has(parent)) {
      map.set(parent, PDFNull);
      const node = src.context.lookup(parent);
      parent = node instanceof PDFDict ? node.get(Parent) : undefined;
    }
    if (!chosen.has(i)) {
      map.set(page.ref, PDFNull);
      for (const ref of annotRefs(page)) if (!keptAnnots.has(ref)) map.set(ref, PDFNull);
    }
  });
  const firstRef = new Map<number, PDFRef>();
  for (const i of chosen) {
    const ref = out.context.nextRef();
    map.set(srcPages[i]!.ref, ref);
    firstRef.set(i, ref);
  }

  const Annots = PDFName.of('Annots');
  const Subtype = PDFName.of('Subtype');
  const Widget = PDFName.of('Widget');
  const P = PDFName.of('P');
  const firstLeaf = new Map<number, PDFPageLeaf>();
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k]!;
    const first = firstLeaf.get(i);
    if (!first) {
      const leaf = copier.copy(srcPages[i]!.node);
      const ref = firstRef.get(i)!;
      out.context.assign(ref, leaf);
      firstLeaf.set(i, leaf);
      added.push(out.addPage(lib.PDFPage.of(leaf, ref, out)));
    } else {
      const leaf = first.clone(out.context);
      const ref = out.context.register(leaf);
      const annots = first.lookup(Annots);
      if (annots instanceof PDFArray) {
        const cloned = out.context.obj([]);
        for (let a = 0; a < annots.size(); a++) {
          const annot = annots.lookup(a);
          if (!(annot instanceof PDFDict) || annot.get(Subtype) === Widget) continue;
          const copy = annot.clone(out.context);
          if (copy.has(P)) copy.set(P, ref);
          cloned.push(out.context.register(copy));
        }
        if (cloned.size() > 0) leaf.set(Annots, cloned);
        else leaf.delete(Annots);
      }
      added.push(out.addPage(lib.PDFPage.of(leaf, ref, out)));
    }
    if (k % 25 === 24) await tick();
  }

  // Drop links whose target page was left out (their destination is now null).
  const Link = PDFName.of('Link');
  const GoTo = PDFName.of('GoTo');
  for (const page of added) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let a = annots.size() - 1; a >= 0; a--) {
      const annot = annots.lookup(a);
      if (!(annot instanceof PDFDict) || annot.get(Subtype) !== Link) continue;
      let dest = annot.lookup(PDFName.of('Dest'));
      if (!dest) {
        const action = annot.lookup(PDFName.of('A'));
        if (action instanceof PDFDict && action.get(PDFName.of('S')) === GoTo) dest = action.lookup(PDFName.of('D'));
      }
      if (dest instanceof PDFArray && dest.size() > 0 && dest.get(0) === PDFNull) annots.remove(a);
    }
  }
  return added;
}

/** Delete every indirect object the document no longer reaches from its trailer. */
export async function sweepUnreachable(lib: PdfLib, doc: PDFDocument): Promise<number> {
  const ctx = doc.context;
  const reachable = new Set<PDFRef>();
  const stack: unknown[] = [ctx.trailerInfo.Root, ctx.trailerInfo.Info];
  let steps = 0;
  while (stack.length) {
    const obj = stack.pop();
    if (obj instanceof lib.PDFRef) {
      if (reachable.has(obj)) continue;
      reachable.add(obj);
      stack.push(ctx.lookup(obj));
    } else if (obj instanceof lib.PDFDict) {
      for (const [, value] of obj.entries()) stack.push(value);
    } else if (obj instanceof lib.PDFArray) {
      for (const value of obj.asArray()) stack.push(value);
    } else if (obj instanceof lib.PDFStream) {
      stack.push(obj.dict);
    }
    if (++steps % 5000 === 0) await tick();
  }
  let removed = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) {
    if (!reachable.has(ref)) {
      ctx.delete(ref);
      removed++;
    }
  }
  return removed;
}

/**
 * Lazily renders page thumbnails as JPEG blob URLs: one at a time, lowest page
 * first, and only for elements scrolled near view. Several elements may show
 * the same page (duplicates); each page is rendered once.
 */
export class ThumbnailQueue {
  private urls = new Map<number, string>();
  private failed = new Set<number>();
  private wanted = new Set<number>();
  private pageOf = new WeakMap<Element, number>();
  private observer: IntersectionObserver;
  private running = false;
  private dead = false;
  private view: PDFDocumentProxy;
  private width: number;
  private onReady: (page: number, url: string | null) => void;

  constructor(
    view: PDFDocumentProxy,
    opts: {
      /** Scroll container to observe within (null = the viewport). */
      root: Element | null;
      /** Thumbnail width in CSS pixels. */
      width?: number;
      /** Called once per page when its thumbnail is ready (url) or has failed (null). */
      onReady: (page: number, url: string | null) => void;
    }
  ) {
    this.view = view;
    this.width = opts.width ?? 128;
    this.onReady = opts.onReady;
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = this.pageOf.get(entry.target);
          if (page === undefined || !entry.isIntersecting) continue;
          this.observer.unobserve(entry.target);
          if (!this.urls.has(page) && !this.failed.has(page)) this.wanted.add(page);
        }
        void this.pump();
      },
      { root: opts.root, rootMargin: '300px 0px' }
    );
  }

  /** Render `page` (1-based) once `el` comes near view. */
  watch(el: Element, page: number): void {
    if (this.dead || this.urls.has(page) || this.failed.has(page)) return;
    this.pageOf.set(el, page);
    this.observer.observe(el);
  }

  /** The thumbnail URL for a page, if it has been rendered. */
  get(page: number): string | undefined {
    return this.urls.get(page);
  }

  /** Stop rendering and revoke every URL handed out. */
  destroy(): void {
    this.dead = true;
    this.observer.disconnect();
    this.wanted.clear();
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (!this.dead && this.wanted.size > 0) {
        const page = Math.min(...this.wanted);
        this.wanted.delete(page);
        if (this.urls.has(page) || this.failed.has(page)) continue;
        let url: string | null = null;
        try {
          if (page > this.view.numPages) throw new Error('missing');
          const canvas = await renderThumbnail(this.view, page, this.width);
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
          canvas.width = 0;
          canvas.height = 0;
          if (blob) url = URL.createObjectURL(blob);
        } catch {
          url = null;
        }
        if (this.dead) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (url) this.urls.set(page, url);
        else this.failed.add(page);
        this.onReady(page, url);
        await tick();
      }
    } finally {
      this.running = false;
    }
  }
}
