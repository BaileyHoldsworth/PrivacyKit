import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { $, wireDropzone } from '../../lib/dom';
import { bytesToHex, formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { isPdfFile, loadPdfjs, loadZip, openPdf, PdfPasswordError, readBytes, tick, withSuffix } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="extract-images-from-pdf"]');

/** An image as pdf.js hands it over: an ImageBitmap, or raw pixels of a given kind. */
interface PdfImage {
  width: number;
  height: number;
  bitmap?: ImageBitmap;
  data?: Uint8Array | Uint8ClampedArray;
  kind?: number;
}

interface Found {
  key: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  pages: number[];
  name: string;
  li: HTMLLIElement;
  pagesEl: HTMLElement;
}

const MAX_BYTES = 200 * 1024 * 1024;
/** Largest image converted, in pixels; canvases beyond this fail on phones. */
const MAX_PIXELS = 50_000_000;

if (root) {
  const dropzone = $('#eip-dropzone', root)!;
  const dropTitle = $('#eip-drop-title', root)!;
  const statName = $('#eip-stat-name', root)!;
  const statPages = $('#eip-stat-pages', root)!;
  const statImages = $('#eip-stat-images', root)!;
  const statDupes = $('#eip-stat-dupes', root)!;
  const errorEl = $('#eip-error', root)!;
  const minSel = $<HTMLSelectElement>('#eip-min', root)!;
  const zipBtn = $<HTMLButtonElement>('#eip-zip', root)!;
  const cancelBtn = $<HTMLButtonElement>('#eip-cancel', root)!;
  const clearBtn = $<HTMLButtonElement>('#eip-clear', root)!;
  const statusEl = $('#eip-status', root)!;
  const progress = $<HTMLProgressElement>('#eip-progress', root)!;
  const grid = $<HTMLUListElement>('#eip-grid', root)!;
  const IDLE_STATUS = statusEl.textContent?.trim() ?? '';

  let gen = 0;
  let scanning = false;
  let zipping = false;
  let stopRequested = false;
  let doc: PDFDocumentProxy | null = null;
  let fileName = '';
  let found: Found[] = [];
  let byHash = new Map<string, Found>();
  let repeats = 0;
  let masks = 0;
  let tooBig = 0;
  let failed = 0;
  let lastSummary: [number, number, boolean] = [0, 0, false];

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const stem = () => (fileName.replace(/\.[^.]+$/, '') || 'document').replace(/[\\/:*?"<>|]+/g, '-');

  // ---------- Pixels to PNG ----------

  /** Draw a pdf.js image onto a canvas, expanding packed pixel formats. */
  function toCanvas(img: PdfImage): HTMLCanvasElement | null {
    const { width, height } = img;
    if (!(width > 0 && height > 0)) return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (img.bitmap) {
      ctx.drawImage(img.bitmap, 0, 0);
      return canvas;
    }
    const src = img.data;
    if (!src) return null;
    const out = new ImageData(width, height);
    const dst = out.data;
    if (img.kind === 3) {
      dst.set(src.subarray(0, dst.length));
    } else if (img.kind === 2) {
      for (let s = 0, d = 0; d < dst.length; s += 3, d += 4) {
        dst[d] = src[s]!;
        dst[d + 1] = src[s + 1]!;
        dst[d + 2] = src[s + 2]!;
        dst[d + 3] = 255;
      }
    } else if (img.kind === 1) {
      // 1 bit per pixel, rows padded to whole bytes; a set bit is white (as pdf.js paints it).
      const rowBytes = (width + 7) >> 3;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const bit = (src[y * rowBytes + (x >> 3)]! >> (7 - (x & 7))) & 1;
          const d = (y * width + x) * 4;
          const v = bit ? 255 : 0;
          dst[d] = v;
          dst[d + 1] = v;
          dst[d + 2] = v;
          dst[d + 3] = 255;
        }
      }
    } else {
      return null;
    }
    ctx.putImageData(out, 0, 0);
    return canvas;
  }

  const pngOf = (canvas: HTMLCanvasElement) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  /** Resolve an image object the operator list refers to by id. */
  function lookup(page: PDFPageProxy, id: string): Promise<PdfImage | null> {
    const store = id.startsWith('g_') ? page.commonObjs : page.objs;
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 8000);
      try {
        store.get(
          id,
          (data: PdfImage) => {
            clearTimeout(timer);
            resolve(data ?? null);
          },
          () => {
            clearTimeout(timer);
            resolve(null);
          }
        );
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
  }

  // ---------- Results ----------

  const pagesText = (pages: number[]) =>
    pages.length === 1 ? `Page ${pages[0]}` : pages.length <= 6 ? `Pages ${pages.join(', ')}` : `${pages.length} pages, first on ${pages[0]}`;

  function addItem(item: Omit<Found, 'li' | 'pagesEl'>): Found {
    const li = document.createElement('li');
    li.className = 'eip-item';
    const thumb = document.createElement('div');
    thumb.className = 'eip-thumb';
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = `Image from page ${item.pages[0]}, ${item.width} by ${item.height} pixels`;
    img.decoding = 'async';
    img.loading = 'lazy';
    thumb.append(img);
    const meta = document.createElement('div');
    meta.className = 'eip-meta';
    const dims = document.createElement('span');
    dims.className = 'eip-dims';
    dims.textContent = `${item.width} × ${item.height} px`;
    const pagesEl = document.createElement('span');
    pagesEl.textContent = pagesText(item.pages);
    const size = document.createElement('span');
    size.textContent = `PNG, ${formatBytes(item.blob.size)}`;
    meta.append(dims, pagesEl, size);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = 'Download PNG';
    btn.setAttribute('aria-label', `Download ${item.name}`);
    btn.addEventListener('click', () => downloadBlob(item.blob, item.name));
    li.append(thumb, meta, btn);
    const full: Found = { ...item, li, pagesEl };
    li.hidden = !visible(full);
    grid.append(li);
    return full;
  }

  function visible(f: Pick<Found, 'width' | 'height'>): boolean {
    return Math.max(f.width, f.height) >= Number(minSel.value);
  }

  function shown(): Found[] {
    return found.filter(visible);
  }

  function refresh(): void {
    const loaded = doc !== null;
    const count = shown().length;
    zipBtn.disabled = scanning || zipping || count === 0;
    zipBtn.textContent = zipping ? 'Packing ZIP…' : count > 1 ? `Download all ${count} (ZIP)` : 'Download all (ZIP)';
    cancelBtn.hidden = !scanning;
    clearBtn.disabled = scanning || zipping || (!loaded && !errorEl.textContent && !found.length);
    dropzone.classList.toggle('is-compact', loaded || found.length > 0);
    dropTitle.textContent = loaded || found.length ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
    statImages.textContent = loaded || found.length ? String(found.length) : '–';
    statDupes.textContent = loaded || found.length ? String(repeats) : '–';
  }

  function summary(pagesDone: number, total: number, stopped: boolean): string {
    const hidden = found.length - shown().length;
    if (!found.length) {
      return (
        `No embedded raster images on ${plural(pagesDone, 'page')}.` +
        ' Text, vector drawings and most charts are drawing instructions rather than pictures, so there is nothing to pull out; PDF to JPG captures whole pages as images instead.' +
        (masks ? ` (${plural(masks, 'one-colour stencil mask')} skipped.)` : '')
      );
    }
    return (
      `${stopped ? `Stopped after ${pagesDone} of ${total} pages. ` : ''}Found ${plural(found.length, 'unique image')}` +
      (repeats ? `, plus ${plural(repeats, 'repeat')} of images already listed` : '') +
      '.' +
      (hidden ? ` ${hidden} smaller than the size filter ${hidden === 1 ? 'is' : 'are'} hidden.` : '') +
      (masks ? ` ${plural(masks, 'one-colour stencil mask')} skipped.` : '') +
      (tooBig ? ` ${plural(tooBig, 'image')} over 50 megapixels skipped.` : '') +
      (failed ? ` ${plural(failed, 'image')} couldn’t be decoded.` : '')
    );
  }

  // ---------- Scanning ----------

  async function scan(my: number): Promise<void> {
    if (!doc) return;
    const pdfjs = await loadPdfjs();
    const { OPS } = pdfjs;
    const total = doc.numPages;
    const globalSeen = new Map<string, Found | null>();
    scanning = true;
    stopRequested = false;
    progress.hidden = false;
    progress.max = total;
    progress.value = 0;
    refresh();
    let n = 1;
    for (; n <= total; n++) {
      if (my !== gen || stopRequested) break;
      statusEl.textContent = `Scanning page ${n} of ${total}… ${plural(found.length, 'image')} so far.`;
      let page: PDFPageProxy;
      try {
        page = await doc.getPage(n);
      } catch {
        continue;
      }
      try {
        const ops = await page.getOperatorList();
        if (my !== gen) return;
        const seenHere = new Set<string>();
        let k = 0;
        for (let i = 0; i < ops.fnArray.length; i++) {
          const fn = ops.fnArray[i];
          let img: PdfImage | null = null;
          let id: string | null = null;
          if (fn === OPS.paintImageXObject || fn === OPS.paintImageXObjectRepeat) {
            const arg = ops.argsArray[i]?.[0];
            if (typeof arg !== 'string') continue;
            id = arg;
          } else if (fn === OPS.paintInlineImageXObject || fn === OPS.paintInlineImageXObjectGroup) {
            img = (ops.argsArray[i]?.[0] as PdfImage) ?? null;
          } else if (fn === OPS.paintImageMaskXObject || fn === OPS.paintImageMaskXObjectGroup || fn === OPS.paintImageMaskXObjectRepeat) {
            masks++;
            continue;
          } else continue;

          if (id) {
            if (seenHere.has(id)) continue;
            seenHere.add(id);
            if (globalSeen.has(id)) {
              const prev = globalSeen.get(id);
              if (prev && !prev.pages.includes(n)) {
                prev.pages.push(n);
                prev.pagesEl.textContent = pagesText(prev.pages);
                repeats++;
              }
              continue;
            }
            img = await lookup(page, id);
          }
          if (!img) {
            failed++;
            continue;
          }
          if (img.width * img.height > MAX_PIXELS) {
            tooBig++;
            continue;
          }
          const canvas = toCanvas(img);
          if (!canvas) {
            failed++;
            continue;
          }
          const blob = await pngOf(canvas);
          canvas.width = 0;
          canvas.height = 0;
          if (my !== gen) return;
          if (!blob) {
            failed++;
            continue;
          }
          const hash = bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())));
          if (my !== gen) return;
          const twin = byHash.get(hash);
          if (twin) {
            if (!twin.pages.includes(n)) twin.pages.push(n);
            twin.pagesEl.textContent = pagesText(twin.pages);
            repeats++;
            if (id?.startsWith('g_')) globalSeen.set(id, twin);
            continue;
          }
          k++;
          const item = addItem({
            key: hash,
            blob,
            url: URL.createObjectURL(blob),
            width: img.width,
            height: img.height,
            pages: [n],
            name: `${stem()}-p${n}-image${k}.png`,
          });
          found.push(item);
          byHash.set(hash, item);
          if (id?.startsWith('g_')) globalSeen.set(id, item);
          refresh();
          await tick();
        }
      } catch {
        failed++;
      } finally {
        page.cleanup();
      }
      progress.value = n;
      statPages.textContent = `${n} of ${total}`;
      await tick();
    }
    if (my !== gen) return;
    const done = Math.min(n - 1, total);
    scanning = false;
    progress.hidden = true;
    statPages.textContent = done === total ? String(total) : `${done} of ${total}`;
    lastSummary = [done, total, stopRequested && done < total];
    statusEl.textContent = summary(...lastSummary);
    refresh();
  }

  // ---------- ZIP ----------

  async function downloadAll(): Promise<void> {
    const list = shown();
    if (!list.length || zipping) return;
    if (list.length === 1) {
      downloadBlob(list[0]!.blob, list[0]!.name);
      return;
    }
    zipping = true;
    refresh();
    const previous = statusEl.textContent ?? '';
    statusEl.textContent = `Packing ${list.length} PNG files into a ZIP…`;
    try {
      const { Zip, ZipPassThrough } = await loadZip();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      await new Promise<void>((resolve, reject) => {
        const zip = new Zip((err, data, final) => {
          if (err) return reject(err);
          chunks.push(data as Uint8Array<ArrayBuffer>);
          if (final) resolve();
        });
        (async () => {
          // PNG is already deflated, so entries are stored rather than recompressed.
          for (const f of list) {
            const entry = new ZipPassThrough(f.name);
            zip.add(entry);
            entry.push(new Uint8Array(await f.blob.arrayBuffer()), true);
            await tick();
          }
          zip.end();
        })().catch(reject);
      });
      const name = withSuffix(fileName || 'document.pdf', '-images', 'zip');
      downloadBlob(new Blob(chunks, { type: 'application/zip' }), name);
      showToast(`Saved ${name}`);
      statusEl.textContent = previous;
    } catch {
      statusEl.textContent = previous;
      errorEl.textContent = 'The ZIP couldn’t be built, probably for lack of memory. Download the images one at a time instead.';
    } finally {
      zipping = false;
      refresh();
    }
  }

  // ---------- Loading ----------

  function reset(): void {
    gen++;
    stopRequested = true;
    scanning = false;
    if (doc) void doc.loadingTask.destroy();
    doc = null;
    for (const f of found) URL.revokeObjectURL(f.url);
    found = [];
    byHash = new Map();
    repeats = 0;
    masks = 0;
    tooBig = 0;
    failed = 0;
    fileName = '';
    grid.replaceChildren();
    statName.textContent = '–';
    statPages.textContent = '–';
    errorEl.textContent = '';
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
    if (file.size === 0) return fail(`“${label}” is empty (0 bytes), so there are no images in it.`);
    if (file.size > MAX_BYTES) return fail(`“${label}” is ${formatBytes(file.size)}, over the 200 MB limit for reading a PDF inside the browser.`);
    if (!(await isPdfFile(file).catch(() => false))) return fail(`“${label}” isn’t a PDF. Choose a file ending in .pdf.`);
    statusEl.textContent = `Opening ${label}…`;
    try {
      const bytes = await readBytes(file);
      const opened = await openPdf(bytes);
      if (my !== gen) {
        void opened.loadingTask.destroy();
        return;
      }
      doc = opened;
    } catch (err) {
      return fail(
        err instanceof PdfPasswordError
          ? 'This PDF needs a password to open. Make an unprotected copy with Unlock PDF, then open that copy here.'
          : err instanceof Error
            ? err.message
            : 'The PDF could not be opened.'
      );
    }
    fileName = file.name || 'document.pdf';
    statName.textContent = fileName;
    statPages.textContent = `0 of ${doc.numPages}`;
    await scan(my);
  }

  // ---------- Wiring ----------

  wireDropzone(
    dropzone,
    (files) => {
      if (zipping) return;
      const pick = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0];
      if (pick) void loadFile(pick);
    },
    'application/pdf,.pdf'
  );

  minSel.addEventListener('change', () => {
    for (const f of found) f.li.hidden = !visible(f);
    if (!scanning && doc) statusEl.textContent = summary(...lastSummary);
    refresh();
  });
  zipBtn.addEventListener('click', () => void downloadAll());
  cancelBtn.addEventListener('click', () => {
    stopRequested = true;
    statusEl.textContent = 'Stopping after this page…';
  });
  clearBtn.addEventListener('click', () => {
    reset();
    refresh();
    dropzone.focus();
  });

  refresh();
}
