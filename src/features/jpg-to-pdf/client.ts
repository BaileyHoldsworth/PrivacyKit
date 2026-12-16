import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { loadPdfLib } from '../../lib/pdf';
import type { PDFDocument, PDFImage, PDFPage } from 'pdf-lib';

// ---------------------------------------------------------------------------
// Limits & units
// ---------------------------------------------------------------------------

const MAX_IMAGES = 150;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_BYTES = 400 * 1024 * 1024;
/** JPEG/PNG headers are read before decoding; anything bigger is refused. */
const MAX_PIXELS = 100_000_000;
/** Re-encoded images go through a canvas. 4096² is the iOS Safari ceiling. */
const CANVAS_MAX_PIXELS = 16_777_216;
const CANVAS_MAX_SIDE = 16_384;
/** PNGs above this go through the canvas path instead of pdf-lib's decoder. */
const PNG_DIRECT_MAX_PIXELS = 40_000_000;
/** Above this many pixels an opaque re-encode is saved as JPEG, not PNG. */
const JPEG_REENCODE_MIN_PIXELS = 1_000_000;
const JPEG_QUALITY = 0.92;

/** CSS reference pixel: 96 per inch; PDF user space: 72 points per inch. */
const PT_PER_PX = 72 / 96;
const PT_PER_MM = 72 / 25.4;
/** Acrobat's page-size ceiling (200 in); larger pages are shrunk to fit. */
const MAX_PAGE_PT = 14_400;
const MIN_PAGE_PT = 3;

const PAGE_SIZES = {
  a4: { w: 595.28, h: 841.89, label: 'A4' },
  letter: { w: 612, h: 792, label: 'Letter' },
} as const;
const MARGINS = { none: 0, small: 10 * PT_PER_MM, large: 20 * PT_PER_MM } as const;

const THUMB_CSS_PX = 56;

type SizeKey = 'fit' | keyof typeof PAGE_SIZES;
type OrientKey = 'auto' | 'portrait' | 'landscape';
type MarginKey = keyof typeof MARGINS;

interface Options {
  size: SizeKey;
  orient: OrientKey;
  margin: number;
  enlarge: boolean;
  strip: boolean;
}

interface Layout {
  pageW: number;
  pageH: number;
  drawW: number;
  drawH: number;
  x: number;
  y: number;
}

/** 'jpeg' and 'png' embed directly; 'other' is decoded and re-encoded. */
type Kind = 'jpeg' | 'png' | 'other';

interface Item {
  id: number;
  file: File;
  kind: Kind;
  label: string;
  /** Upright size in pixels (after EXIF orientation). */
  width: number;
  height: number;
  /** EXIF orientation 1–8 of the stored JPEG pixels; 1 for everything else. */
  orientation: number;
  li: HTMLLIElement;
  pos: HTMLElement;
  layoutLine: HTMLElement;
  up: HTMLButtonElement;
  down: HTMLButtonElement;
  remove: HTMLButtonElement;
}

// ---------------------------------------------------------------------------
// Pure helpers: sniffing, JPEG segment surgery, layout maths
// ---------------------------------------------------------------------------

function ascii(b: Uint8Array, from: number, to: number): string {
  let s = '';
  for (let i = from; i < to && i < b.length; i++) s += String.fromCharCode(b[i]!);
  return s;
}

type Sniffed = 'jpeg' | 'png' | 'heic' | 'pdf' | 'unknown';

function sniff(b: Uint8Array): Sniffed {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && ascii(b, 1, 8) === 'PNG\r\n\x1a\n') return 'png';
  if (ascii(b, 0, 5) === '%PDF-') return 'pdf';
  // ISO-BMFF: "ftyp" + major brand. AVIF can also say mif1, so this is only
  // used to word the error once decoding has already failed.
  if (ascii(b, 4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(ascii(b, 8, 12)))
    return 'heic';
  return 'unknown';
}

const LABELS: Record<string, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/gif': 'GIF',
  'image/avif': 'AVIF',
  'image/bmp': 'BMP',
  'image/x-ms-bmp': 'BMP',
  'image/tiff': 'TIFF',
  'image/svg+xml': 'SVG',
  'image/heic': 'HEIC',
  'image/heif': 'HEIF',
};

function typeLabel(file: File, kind: Sniffed): string {
  if (kind === 'jpeg') return 'JPEG';
  if (kind === 'png') return 'PNG';
  if (LABELS[file.type]) return LABELS[file.type]!;
  const ext = /\.([a-z0-9]{2,5})$/i.exec(file.name)?.[1];
  return ext ? ext.toUpperCase() : 'image';
}

function isSof(m: number): boolean {
  return m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
}

/** Markers that stand alone, with no length field. */
function isStandalone(m: number): boolean {
  return m === 0x01 || m === 0xd8 || (m >= 0xd0 && m <= 0xd7);
}

/** Stored pixel size from the JPEG frame header (SOFn). */
function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let p = 2;
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) return null;
    const m = b[p + 1]!;
    if (m === 0xff) {
      p++;
      continue;
    }
    if (isStandalone(m)) {
      p += 2;
      continue;
    }
    if (m === 0xd9 || m === 0xda) return null;
    const len = (b[p + 2]! << 8) | b[p + 3]!;
    if (isSof(m)) {
      if (p + 9 > b.length) return null;
      const height = (b[p + 5]! << 8) | b[p + 6]!;
      const width = (b[p + 7]! << 8) | b[p + 8]!;
      return width && height ? { width, height } : null;
    }
    p += 2 + len;
  }
  return null;
}

function pngSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 24 || ascii(b, 12, 16) !== 'IHDR') return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { width: dv.getUint32(16), height: dv.getUint32(20) };
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * Copy a JPEG without its metadata: APP1–APP13 and APP15 (EXIF, XMP, ICC,
 * IPTC/Photoshop, maker data), COM comments, and anything stored after the
 * end-of-image marker (MPF secondary images, phone-maker trailers). APP0
 * (JFIF) and APP14 (Adobe, which says how CMYK/YCCK data is stored) stay.
 * Frame headers, tables and the compressed scan data are copied unchanged,
 * so nothing is re-encoded. Returns null if the structure can't be followed.
 */
function stripJpegMetadata(b: Uint8Array): { bytes: Uint8Array; removed: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let removed = 0;
  let p = 2;
  while (p < b.length) {
    if (b[p] !== 0xff) return null;
    if (p + 1 >= b.length) break;
    const m = b[p + 1]!;
    if (m === 0xff) {
      p++; // fill byte
      continue;
    }
    if (m === 0xd9) {
      parts.push(b.subarray(p, p + 2));
      removed += b.length - (p + 2); // trailing data after EOI is dropped
      return { bytes: concat(parts), removed };
    }
    if (isStandalone(m)) {
      parts.push(b.subarray(p, p + 2));
      p += 2;
      continue;
    }
    if (p + 4 > b.length) return null;
    const len = (b[p + 2]! << 8) | b[p + 3]!;
    const end = p + 2 + len;
    if (len < 2 || end > b.length) return null;
    const drop = (m >= 0xe1 && m <= 0xed) || m === 0xef || m === 0xfe;
    if (drop) removed += end - p;
    else parts.push(b.subarray(p, end));
    p = end;
    if (m === 0xda) {
      // Entropy-coded data runs to the next marker that isn't a stuffed
      // 0xFF00 or a restart marker (RST0–7).
      let q = p;
      for (;;) {
        q = b.indexOf(0xff, q);
        if (q === -1 || q + 1 >= b.length) {
          q = b.length;
          break;
        }
        const n = b[q + 1]!;
        if (n === 0x00 || (n >= 0xd0 && n <= 0xd7) || n === 0xff) {
          q += n === 0xff ? 1 : 2;
          continue;
        }
        break;
      }
      parts.push(b.subarray(p, q));
      p = q;
    }
  }
  // Truncated file without an EOI marker: keep what was there.
  return { bytes: concat(parts), removed };
}

/**
 * When metadata is kept, set the EXIF Orientation tag to 1 in place. The
 * page drawing already turns the pixels upright, and a reader that honoured
 * the tag as well would turn them a second time.
 */
function resetExifOrientation(b: Uint8Array): void {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const m = b[p + 1]!;
    if (m === 0xda || m === 0xd9) return;
    if (m === 0xff || isStandalone(m)) {
      p += m === 0xff ? 1 : 2;
      continue;
    }
    const len = dv.getUint16(p + 2);
    const end = p + 2 + len;
    if (m === 0xe1 && len > 16 && ascii(b, p + 4, p + 10) === 'Exif\0\0') {
      const t = p + 10;
      const little = b[t] === 0x49 && b[t + 1] === 0x49;
      if (!little && !(b[t] === 0x4d && b[t + 1] === 0x4d)) return;
      const ifd0 = t + dv.getUint32(t + 4, little);
      if (ifd0 + 2 > end) return;
      const count = dv.getUint16(ifd0, little);
      for (let i = 0; i < count; i++) {
        const e = ifd0 + 2 + i * 12;
        if (e + 12 > end) return;
        if (dv.getUint16(e, little) === 0x0112) {
          dv.setUint16(e + 8, 1, little);
          return;
        }
      }
      return;
    }
    p = end;
  }
}

/**
 * Where a stored pixel (sx, sy) lands in the upright picture, both measured
 * 0–1 from the top-left corner, for each EXIF orientation value.
 */
function orientPoint(o: number, sx: number, sy: number): [number, number] {
  switch (o) {
    case 2: return [1 - sx, sy]; // mirrored horizontally
    case 3: return [1 - sx, 1 - sy]; // 180°
    case 4: return [sx, 1 - sy]; // mirrored vertically
    case 5: return [sy, sx]; // transposed
    case 6: return [1 - sy, sx]; // stored 90° anticlockwise: turn clockwise
    case 7: return [1 - sy, 1 - sx]; // transversed
    case 8: return [sy, 1 - sx]; // stored 90° clockwise: turn anticlockwise
    default: return [sx, sy];
  }
}

const ORIENT_NOTE: Record<number, string> = {
  2: 'mirrored back per EXIF',
  3: 'turned 180° per EXIF',
  4: 'flipped back per EXIF',
  5: 'mirrored and turned per EXIF',
  6: 'turned 90° clockwise per EXIF',
  7: 'mirrored and turned per EXIF',
  8: 'turned 90° anticlockwise per EXIF',
};

function computeLayout(w: number, h: number, o: Options): Layout {
  const natW = w * PT_PER_PX;
  const natH = h * PT_PER_PX;
  const m = o.margin;
  if (o.size === 'fit') {
    const room = MAX_PAGE_PT - 2 * m;
    const s = Math.min(1, room / natW, room / natH);
    const drawW = natW * s;
    const drawH = natH * s;
    const pageW = Math.max(MIN_PAGE_PT, drawW + 2 * m);
    const pageH = Math.max(MIN_PAGE_PT, drawH + 2 * m);
    return { pageW, pageH, drawW, drawH, x: (pageW - drawW) / 2, y: (pageH - drawH) / 2 };
  }
  const paper = PAGE_SIZES[o.size];
  const landscape = o.orient === 'landscape' || (o.orient === 'auto' && w > h);
  const pageW = landscape ? paper.h : paper.w;
  const pageH = landscape ? paper.w : paper.h;
  const boxW = Math.max(1, pageW - 2 * m);
  const boxH = Math.max(1, pageH - 2 * m);
  let s = Math.min(boxW / natW, boxH / natH);
  if (!o.enlarge) s = Math.min(s, 1);
  const drawW = natW * s;
  const drawH = natH * s;
  return { pageW, pageH, drawW, drawH, x: (pageW - drawW) / 2, y: (pageH - drawH) / 2 };
}

const mm = (pt: number) => {
  const v = pt / PT_PER_MM;
  return v >= 100 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, '');
};

/** Round for the content stream and turn -0 into 0. */
const r4 = (n: number) => Math.round(n * 1e4) / 1e4 + 0;

function outputName(raw: string): string {
  let s = raw
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, '-')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/^[.\s-]+/, '')
    .trim();
  if (!s) s = 'images';
  return `${s.slice(0, 120)}.pdf`;
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** An error whose message is written for the person using the tool. */
class ToolError extends Error {}

// ---------------------------------------------------------------------------
// Browser decoding
// ---------------------------------------------------------------------------

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Older engines reject the options bag; a genuinely broken file fails again.
    return await createImageBitmap(file);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** True when every pixel's alpha is 255. Reads in strips so the tab stays responsive. */
async function isOpaque(ctx: CanvasRenderingContext2D, w: number, h: number): Promise<boolean> {
  const rows = Math.max(1, Math.floor(1_048_576 / w));
  for (let y = 0; y < h; y += rows) {
    const data = ctx.getImageData(0, y, w, Math.min(rows, h - y)).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false;
    await pause();
  }
  return true;
}

function canvasScale(w: number, h: number): number {
  return Math.min(1, CANVAS_MAX_SIDE / w, CANVAS_MAX_SIDE / h, Math.sqrt(CANVAS_MAX_PIXELS / (w * h)));
}

/**
 * Decode any browser-readable image and re-encode it for embedding: JPEG at
 * 0.92 when it is opaque and over a megapixel, otherwise lossless PNG.
 */
async function rasterise(file: Blob): Promise<{ bytes: Uint8Array; type: 'jpeg' | 'png' }> {
  const bmp = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    const s = canvasScale(bmp.width, bmp.height);
    canvas.width = Math.max(1, Math.floor(bmp.width * s));
    canvas.height = Math.max(1, Math.floor(bmp.height * s));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('This browser could not create a canvas for the image.');
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const big = canvas.width * canvas.height >= JPEG_REENCODE_MIN_PIXELS;
    const asJpeg = big && (await isOpaque(ctx, canvas.width, canvas.height));
    const blob = await toBlob(canvas, asJpeg ? 'image/jpeg' : 'image/png', asJpeg ? JPEG_QUALITY : undefined);
    if (!blob || blob.size === 0) throw new Error('This browser could not re-encode the image.');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type: asJpeg ? 'jpeg' : 'png' };
  } finally {
    bmp.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

function thumbnail(bmp: ImageBitmap): HTMLCanvasElement {
  const box = THUMB_CSS_PX * Math.min(2, window.devicePixelRatio || 1);
  const s = Math.min(1, box / bmp.width, box / bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
  }
  c.setAttribute('aria-hidden', 'true');
  return c;
}

// exifr is loaded only once a JPEG arrives.
type OrientationFn = (input: Uint8Array) => Promise<number | undefined>;
let orientationPromise: Promise<OrientationFn | null> | undefined;
function loadOrientation(): Promise<OrientationFn | null> {
  orientationPromise ??= import('exifr')
    .then((mod) => mod.default.orientation.bind(mod.default) as OrientationFn)
    .catch(() => {
      orientationPromise = undefined;
      return null;
    });
  return orientationPromise;
}

async function readOrientation(bytes: Uint8Array): Promise<number> {
  const fn = await loadOrientation();
  if (!fn) return 1;
  try {
    const o = await fn(bytes);
    return o && o >= 1 && o <= 8 ? o : 1;
  } catch {
    return 1;
  }
}

// ---------------------------------------------------------------------------
// The tool
// ---------------------------------------------------------------------------

const root = document.querySelector<HTMLElement>('[data-tool="jpg-to-pdf"]');

if (root) {
  const dropzone = $('#j2p-dropzone', root)!;
  const errorEl = $('#j2p-error', root)!;
  const list = $<HTMLOListElement>('#j2p-list', root)!;
  const emptyEl = $('#j2p-empty', root)!;
  const countEl = $('#j2p-count', root)!;
  const sizeSel = $<HTMLSelectElement>('#j2p-size', root)!;
  const orientSel = $<HTMLSelectElement>('#j2p-orient', root)!;
  const marginSel = $<HTMLSelectElement>('#j2p-margin', root)!;
  const enlargeBox = $<HTMLInputElement>('#j2p-enlarge', root)!;
  const stripBox = $<HTMLInputElement>('#j2p-strip', root)!;
  const nameInput = $<HTMLInputElement>('#j2p-filename', root)!;
  const createBtn = $<HTMLButtonElement>('#j2p-create', root)!;
  const downloadBtn = $<HTMLButtonElement>('#j2p-download', root)!;
  const clearBtn = $<HTMLButtonElement>('#j2p-clear', root)!;
  const statusEl = $('#j2p-status', root)!;
  const statImages = $('#j2p-stat-images', root)!;
  const statIn = $('#j2p-stat-in', root)!;
  const statPages = $('#j2p-stat-pages', root)!;
  const statOut = $('#j2p-stat-out', root)!;

  const items: Item[] = [];
  let nextId = 1;
  /** Bumped by Clear: queued reads and a running build check it and stop. */
  let generation = 0;
  let ingestQueue: Promise<void> = Promise.resolve();
  let queued = 0;
  let queuedBytes = 0;
  let building = false;
  let buildFailed = false;
  let result: { blob: Blob; name: string; pages: number } | null = null;

  // ---------- Options ----------

  function readOptions(): Options {
    const size = (['fit', 'a4', 'letter'] as const).find((v) => v === sizeSel.value) ?? 'fit';
    const orient = (['auto', 'portrait', 'landscape'] as const).find((v) => v === orientSel.value) ?? 'auto';
    const marginKey: MarginKey = marginSel.value in MARGINS ? (marginSel.value as MarginKey) : 'none';
    return { size, orient, margin: MARGINS[marginKey], enlarge: enlargeBox.checked, strip: stripBox.checked };
  }

  function layoutText(item: Item, o: Options): string {
    const L = computeLayout(item.width, item.height, o);
    const ppi = Math.round(item.width / (L.drawW / 72));
    const soft = ppi < 150 ? ' (may print soft)' : '';
    if (o.size === 'fit') {
      return `Page ${mm(L.pageW)} × ${mm(L.pageH)} mm, picture at ${ppi} ppi${soft}`;
    }
    const paper = PAGE_SIZES[o.size];
    const turn = L.pageW > L.pageH ? 'landscape' : 'portrait';
    return `${paper.label} ${turn}, picture ${mm(L.drawW)} × ${mm(L.drawH)} mm at ${ppi} ppi${soft}`;
  }

  function syncOptionControls(): void {
    const fixed = sizeSel.value !== 'fit';
    orientSel.disabled = building || !fixed;
    enlargeBox.disabled = building || !fixed;
    sizeSel.disabled = building;
    marginSel.disabled = building;
    stripBox.disabled = building;
    nameInput.disabled = building;
  }

  // ---------- Rendering ----------

  function setError(lines: string[]): void {
    errorEl.replaceChildren();
    lines.forEach((line, i) => {
      if (i) errorEl.append(document.createElement('br'));
      errorEl.append(line);
    });
  }

  function appendError(line: string): void {
    if (errorEl.childNodes.length) errorEl.append(document.createElement('br'));
    errorEl.append(line);
  }

  function invalidateResult(): void {
    if (!result) return;
    result = null;
    statPages.textContent = '–';
    statOut.textContent = '–';
    statusEl.textContent = 'The list or settings changed. Press Create PDF to build a fresh copy.';
  }

  function refresh(): void {
    const o = readOptions();
    const n = items.length;
    items.forEach((item, i) => {
      item.pos.textContent = String(i + 1);
      item.up.disabled = building || i === 0;
      item.down.disabled = building || i === n - 1;
      item.remove.disabled = building;
      item.layoutLine.textContent = layoutText(item, o);
    });
    emptyEl.hidden = n > 0;
    countEl.textContent = n === 0 ? 'No images yet' : `${n} image${n === 1 ? '' : 's'}, one page each`;
    statImages.textContent = String(n);
    statIn.textContent = n ? formatBytes(items.reduce((s, it) => s + it.file.size, 0)) : '–';
    createBtn.disabled = building || queued > 0 || n === 0;
    downloadBtn.disabled = building || !result;
    clearBtn.disabled = n === 0 && queued === 0 && !building;
    syncOptionControls();
  }

  function smallButton(text: string, label: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-ghost btn-sm';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    return b;
  }

  function buildRow(file: File, label: string, width: number, height: number, notes: string[], thumb: HTMLCanvasElement): Omit<Item, 'id' | 'file' | 'kind' | 'label' | 'width' | 'height' | 'orientation'> {
    const li = document.createElement('li');
    const pos = document.createElement('span');
    pos.className = 'j2p-pos';
    pos.setAttribute('aria-hidden', 'true');

    const thumbBox = document.createElement('span');
    thumbBox.className = 'j2p-thumb';
    thumbBox.append(thumb);

    const meta = document.createElement('div');
    meta.className = 'j2p-meta';
    const name = document.createElement('span');
    name.className = 'j2p-file';
    name.textContent = file.name || 'unnamed image';
    const facts = document.createElement('span');
    facts.className = 'field-hint';
    facts.textContent = [`${width} × ${height} px`, label, formatBytes(file.size), ...notes].join(' · ');
    const layoutLine = document.createElement('span');
    layoutLine.className = 'field-hint';
    meta.append(name, facts, layoutLine);

    const actions = document.createElement('div');
    actions.className = 'j2p-actions';
    const shown = file.name || 'this image';
    const up = smallButton('Move up', `Move ${shown} up`);
    const down = smallButton('Move down', `Move ${shown} down`);
    const remove = smallButton('Remove', `Remove ${shown}`);
    actions.append(up, down, remove);

    li.append(pos, thumbBox, meta, actions);
    return { li, pos, layoutLine, up, down, remove };
  }

  // ---------- Reordering ----------

  function move(item: Item, delta: -1 | 1): void {
    const from = items.indexOf(item);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= items.length || building) return;
    items.splice(from, 1);
    items.splice(to, 0, item);
    if (delta < 0) list.insertBefore(item.li, items[to + 1]!.li);
    else list.insertBefore(item.li, items[to - 1]!.li.nextSibling);
    invalidateResult();
    refresh();
    // Moving a node drops focus; put it back on the same control, or on the
    // other arrow once the row reaches the top or bottom.
    const target = delta < 0 ? (item.up.disabled ? item.down : item.up) : item.down.disabled ? item.up : item.down;
    target.focus();
    statusEl.textContent = `${item.file.name || 'Image'} moved to position ${to + 1} of ${items.length}.`;
  }

  function removeItem(item: Item): void {
    const i = items.indexOf(item);
    if (i < 0 || building) return;
    items.splice(i, 1);
    item.li.querySelectorAll('canvas').forEach((c) => {
      c.width = 0;
      c.height = 0;
    });
    item.li.remove();
    invalidateResult();
    refresh();
    const neighbour = items[i] ?? items[i - 1];
    (neighbour ? neighbour.remove : dropzone).focus();
    statusEl.textContent = `Removed ${item.file.name || 'image'}. ${items.length} left.`;
  }

  // ---------- Adding files ----------

  async function ingest(file: File, gen: number): Promise<void> {
    const shown = file.name || 'unnamed file';
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    if (gen !== generation) return;
    const sniffed = sniff(head);
    const heicLike =
      sniffed === 'heic' || /\.(heic|heif|hif)$/i.test(file.name) || /^image\/hei[cf]/.test(file.type);

    if (sniffed === 'pdf') {
      appendError(`${shown}: this is already a PDF. Only images can be added here; combining PDFs needs a merge tool.`);
      return;
    }

    let kind: Kind = sniffed === 'jpeg' ? 'jpeg' : sniffed === 'png' ? 'png' : 'other';
    let orientation = 1;
    let width = 0;
    let height = 0;

    if (kind !== 'other') {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const stored = kind === 'jpeg' ? jpegSize(bytes) : pngSize(bytes);
      if (stored && stored.width * stored.height > MAX_PIXELS) {
        if (gen === generation)
          appendError(
            `${shown}: ${stored.width} × ${stored.height} px is ${Math.round((stored.width * stored.height) / 1e6)} megapixels, over the ${MAX_PIXELS / 1e6} MP limit. Resize it first.`
          );
        return;
      }
      if (!stored) {
        // Header we can't follow: let the browser decode it and re-encode.
        kind = 'other';
      } else if (kind === 'jpeg') {
        orientation = await readOrientation(bytes);
        const swap = orientation >= 5;
        width = swap ? stored.height : stored.width;
        height = swap ? stored.width : stored.height;
      } else {
        width = stored.width;
        height = stored.height;
        // pdf-lib inflates PNGs to raw pixels on the main thread; very large
        // ones go through the (downscaling) canvas path instead.
        if (width * height > PNG_DIRECT_MAX_PIXELS) kind = 'other';
      }
    }
    if (gen !== generation) return;

    let bmp: ImageBitmap;
    try {
      bmp = await decode(file);
    } catch {
      if (gen !== generation) return;
      appendError(
        heicLike
          ? `${shown}: this browser can’t decode HEIC/HEIF photos. On an iPhone, open Settings, then Camera, then Formats, and choose Most Compatible so new photos are saved as JPEG. Share or export existing ones as JPEG first.`
          : file.type === 'image/svg+xml'
            ? `${shown}: SVG is vector artwork, not a pixel image, so it can’t be placed here. Export it as PNG first.`
            : `${shown}: this browser couldn’t decode it as an image. It may be damaged, cut short, or not an image at all.`
      );
      return;
    }
    if (gen !== generation) {
      bmp.close();
      return;
    }

    if (kind === 'png' && (bmp.width !== width || bmp.height !== height)) {
      // A PNG carrying an orientation (eXIf) the browser applied: let the
      // canvas path bake the turn in rather than embed it sideways.
      kind = 'other';
    }
    if (kind === 'other') {
      width = bmp.width;
      height = bmp.height;
    }
    const thumb = thumbnail(bmp);
    bmp.close();

    const label = typeLabel(file, sniffed);
    const notes: string[] = [];
    if (kind === 'jpeg') {
      notes.push('embedded as-is');
      if (orientation !== 1) notes.push(ORIENT_NOTE[orientation]!);
    } else if (kind === 'png') {
      notes.push('embedded losslessly');
    } else {
      const s = canvasScale(width, height);
      notes.push(
        s < 1
          ? `re-encoded, scaled to ${Math.floor(width * s)} × ${Math.floor(height * s)} px`
          : `re-encoded (${label} can’t go into a PDF directly)`
      );
    }

    const row = buildRow(file, label, width, height, notes, thumb);
    const item: Item = { id: nextId++, file, kind, label, width, height, orientation, ...row };
    row.up.addEventListener('click', () => move(item, -1));
    row.down.addEventListener('click', () => move(item, 1));
    row.remove.addEventListener('click', () => removeItem(item));
    items.push(item);
    list.append(row.li);
  }

  function handleFiles(files: File[]): void {
    if (building) {
      showToast('Wait for the current PDF to finish, then add more images', 'error');
      return;
    }
    setError([]);
    buildFailed = false;
    invalidateResult();
    const gen = generation;
    let accepted = 0;
    let totalBytes = items.reduce((s, it) => s + it.file.size, 0) + queuedBytes;
    for (const file of files) {
      const shown = file.name || 'unnamed file';
      if (items.length + queued >= MAX_IMAGES) {
        appendError(`Only ${MAX_IMAGES} images fit in one PDF; ${shown} and any after it were skipped.`);
        break;
      }
      if (file.size === 0) {
        appendError(`${shown}: the file is empty (0 bytes).`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        appendError(`${shown}: ${formatBytes(file.size)} is over the ${formatBytes(MAX_FILE_BYTES)} per-image limit.`);
        continue;
      }
      if (totalBytes + file.size > MAX_TOTAL_BYTES) {
        appendError(`${shown}: adding it would pass the ${formatBytes(MAX_TOTAL_BYTES)} total for one PDF.`);
        continue;
      }
      totalBytes += file.size;
      queued++;
      queuedBytes += file.size;
      accepted++;
      ingestQueue = ingestQueue
        .then(async () => {
          if (gen === generation) {
            statusEl.textContent = `Reading ${file.name || 'image'}…`;
            await ingest(file, gen);
          }
        })
        .catch(() => {
          if (gen === generation) appendError(`${shown}: it couldn’t be read.`);
        })
        .finally(() => {
          if (gen !== generation) return;
          queued--;
          queuedBytes -= file.size;
          if (queued === 0) {
            const n = items.length;
            statusEl.textContent = n
              ? `${n} image${n === 1 ? '' : 's'} ready. Check the order, then press Create PDF.`
              : 'No usable images yet.';
          }
          refresh();
        });
    }
    if (accepted) refresh();
  }

  // ---------- Building the PDF ----------

  async function embed(doc: PDFDocument, item: Item, o: Options): Promise<{ image: PDFImage; orientation: number }> {
    const bytes = new Uint8Array(await item.file.arrayBuffer());
    if (item.kind === 'jpeg') {
      let data: Uint8Array | null = bytes;
      if (o.strip) data = stripJpegMetadata(bytes)?.bytes ?? null;
      else resetExifOrientation(bytes);
      // If the segments couldn't be followed, the metadata can't be cut out
      // reliably either, so the canvas path below re-encodes instead.
      if (data) {
        try {
          return { image: await doc.embedJpg(data), orientation: item.orientation };
        } catch {
          /* fall through */
        }
      }
    } else if (item.kind === 'png') {
      try {
        return { image: await doc.embedPng(bytes), orientation: 1 };
      } catch {
        /* fall through */
      }
    }
    const raster = await rasterise(item.file);
    const image = raster.type === 'jpeg' ? await doc.embedJpg(raster.bytes) : await doc.embedPng(raster.bytes);
    return { image, orientation: 1 };
  }

  function drawUpright(page: PDFPage, image: PDFImage, orientation: number, L: Layout, ops: typeof import('pdf-lib')): void {
    // An image XObject paints the unit square, stored top row at y = 1. Map
    // three of its corners to the page and the matrix follows from them.
    const corner = (u: number, v: number): [number, number] => {
      const [dx, dy] = orientPoint(orientation, u, 1 - v);
      return [L.x + dx * L.drawW, L.y + (1 - dy) * L.drawH];
    };
    const [ex, ey] = corner(0, 0);
    const [ax, ay] = corner(1, 0);
    const [cx, cy] = corner(0, 1);
    const key = page.node.newXObject('Image', image.ref);
    page.pushOperators(
      ops.pushGraphicsState(),
      ops.concatTransformationMatrix(r4(ax - ex), r4(ay - ey), r4(cx - ex), r4(cy - ey), r4(ex), r4(ey)),
      ops.drawObject(key),
      ops.popGraphicsState()
    );
  }

  async function createPdf(): Promise<void> {
    if (building || !items.length || queued) return;
    const gen = generation;
    const o = readOptions();
    const name = outputName(nameInput.value);
    const order = items.slice();
    building = true;
    // Notes about skipped files stay up; only a previous build failure goes.
    if (buildFailed) setError([]);
    buildFailed = false;
    result = null;
    statPages.textContent = '–';
    statOut.textContent = '–';
    refresh();
    try {
      const lib = await loadPdfLib().catch(() => {
        throw new ToolError('The PDF library didn’t load. Check the connection and reload the page, then try again.');
      });
      const doc = await lib.PDFDocument.create();
      doc.setTitle(name.replace(/\.pdf$/i, ''));
      doc.setCreator('PrivacyKit JPG to PDF');
      for (let i = 0; i < order.length; i++) {
        const item = order[i]!;
        statusEl.textContent = `Adding page ${i + 1} of ${order.length}: ${item.file.name || 'image'}…`;
        await pause();
        if (gen !== generation) return;
        let embedded;
        try {
          embedded = await embed(doc, item, o);
        } catch {
          throw new ToolError(`${item.file.name || 'An image'} couldn’t be added to the PDF. Remove it from the list and try again.`);
        }
        const L = computeLayout(item.width, item.height, o);
        const page = doc.addPage([r4(L.pageW), r4(L.pageH)]);
        drawUpright(page, embedded.image, embedded.orientation, L, lib);
      }
      statusEl.textContent = 'Writing the PDF file…';
      await pause();
      const bytes = await doc.save({ objectsPerTick: 20 });
      if (gen !== generation) return;
      const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
      result = { blob, name, pages: order.length };
      statPages.textContent = String(order.length);
      statOut.textContent = formatBytes(blob.size);
      downloadBlob(blob, name);
      statusEl.textContent = `Created ${name}: ${order.length} page${order.length === 1 ? '' : 's'}, ${formatBytes(blob.size)}. The download should have started.`;
    } catch (err) {
      if (gen !== generation) return;
      buildFailed = true;
      setError([
        err instanceof ToolError
          ? err.message
          : 'The PDF couldn’t be written, most likely because the tab ran short of memory. Try fewer or smaller images at a time.',
      ]);
      statusEl.textContent = 'No PDF was created.';
      showToast('PDF not created', 'error');
    } finally {
      if (gen === generation) {
        building = false;
        refresh();
      }
    }
  }

  // ---------- Wiring ----------

  wireDropzone(dropzone, handleFiles, 'image/*');

  for (const el of [sizeSel, orientSel, marginSel]) {
    el.addEventListener('change', () => {
      invalidateResult();
      refresh();
    });
  }
  for (const el of [enlargeBox, stripBox]) {
    el.addEventListener('change', () => {
      invalidateResult();
      refresh();
    });
  }
  nameInput.addEventListener('input', () => {
    if (result) {
      result = { ...result, name: outputName(nameInput.value) };
    }
  });

  createBtn.addEventListener('click', () => void createPdf());

  downloadBtn.addEventListener('click', () => {
    if (result) downloadBlob(result.blob, result.name);
  });

  clearBtn.addEventListener('click', () => {
    generation++;
    ingestQueue = Promise.resolve();
    queued = 0;
    queuedBytes = 0;
    building = false;
    result = null;
    for (const item of items) {
      item.li.querySelectorAll('canvas').forEach((c) => {
        c.width = 0;
        c.height = 0;
      });
    }
    items.length = 0;
    list.replaceChildren();
    setError([]);
    buildFailed = false;
    statPages.textContent = '–';
    statOut.textContent = '–';
    statusEl.textContent = 'Cleared. Add images to start again.';
    refresh();
    dropzone.focus();
  });

  if (typeof createImageBitmap !== 'function') {
    setError(['This browser lacks createImageBitmap, which the tool needs to read images. Try a current version of Chrome, Edge, Firefox or Safari.']);
  } else {
    refresh();
  }
}
