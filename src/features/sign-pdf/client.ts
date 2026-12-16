import type { PDFDocumentProxy, PageViewport } from 'pdfjs-dist';
import type { PDFDocument as PdfLibDocument, PDFFont, PDFImage } from 'pdf-lib';
import { $, $$, onInput, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';
import {
  isPdfFile,
  loadPdfLib,
  openPdf,
  PdfPasswordError,
  readBytes,
  renderPage,
  withSuffix,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="sign-pdf"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_PDF_BYTES = 200 * 1024 * 1024;
  const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  /** The drawing pad is 5:2; stroke points are stored as fractions of its width. */
  const PAD_RATIO = 0.4;
  /** Stroke width as a fraction of the pad width (≈3 CSS px on a 540 px pad). */
  const LINE = 0.0058;
  /** Width in pixels the drawn signature is re-rendered at before trimming. */
  const EXPORT_W = 1600;
  /** Date stamps: box height = font size × DATE_LINE, baseline at font size × DATE_BASE. */
  const DATE_LINE = 1.2;
  const DATE_BASE = 0.95;
  const DATE_PADX = 0.08;
  const DATE_PT = 11;
  const DATE_FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';

  const INK: Record<string, [number, number, number]> = {
    black: [17, 17, 17],
    blue: [22, 42, 122],
  };

  const FONTS: Record<string, { style: string; family: string }> = {
    script: { style: 'normal', family: "'Snell Roundhand', 'Segoe Script', 'URW Chancery L', 'Apple Chancery', cursive" },
    hand: { style: 'normal', family: "'Bradley Hand', 'Segoe Print', 'Ink Free', 'Noteworthy', cursive" },
    italic: { style: 'italic', family: "'Palatino Linotype', Palatino, 'Book Antiqua', 'URW Palladio L', Georgia, serif" },
  };

  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#sig-dropzone', root)!;
  const fileBar = $('#sig-file-bar', root)!;
  const fileName = $('#sig-file-name', root)!;
  const replaceBtn = $<HTMLButtonElement>('#sig-replace', root)!;
  const fileNote = $('#sig-file-note', root)!;
  const fileError = $('#sig-file-error', root)!;

  const tabs = {
    draw: $<HTMLButtonElement>('#sig-tab-draw', root)!,
    type: $<HTMLButtonElement>('#sig-tab-type', root)!,
    upload: $<HTMLButtonElement>('#sig-tab-upload', root)!,
  };
  const panels = {
    draw: $('#sig-panel-draw', root)!,
    type: $('#sig-panel-type', root)!,
    upload: $('#sig-panel-upload', root)!,
  };

  const pad = $<HTMLCanvasElement>('#sig-pad', root)!;
  const padLine = $('.sig-pad-line', root)!;
  const undoBtn = $<HTMLButtonElement>('#sig-undo', root)!;
  const clearPadBtn = $<HTMLButtonElement>('#sig-clear', root)!;

  const nameInput = $<HTMLInputElement>('#sig-name', root)!;
  const fontSelect = $<HTMLSelectElement>('#sig-font', root)!;
  const typePreview = $('#sig-type-preview', root)!;

  const uploadZone = $('#sig-upload-zone', root)!;
  const removeBg = $<HTMLInputElement>('#sig-remove-bg', root)!;
  const uploadError = $('#sig-upload-error', root)!;
  const uploadPreview = $('#sig-upload-preview', root)!;

  const inkRadios = $$<HTMLInputElement>('input[name="sig-ink"]', root);

  const dateFormat = $<HTMLSelectElement>('#sig-date-format', root)!;
  const dateText = $<HTMLInputElement>('#sig-date-text', root)!;

  const modeSig = $<HTMLButtonElement>('#sig-mode-sig', root)!;
  const modeDate = $<HTMLButtonElement>('#sig-mode-date', root)!;
  const pageSelect = $<HTMLSelectElement>('#sig-page-select', root)!;
  const addBtn = $<HTMLButtonElement>('#sig-add', root)!;
  const viewer = $('#sig-viewer', root)!;
  const viewerEmpty = $('#sig-viewer-empty', root)!;
  const selectedBar = $('#sig-selected-bar', root)!;
  const selectedLabel = $('#sig-selected-label', root)!;
  const copyAllBtn = $<HTMLButtonElement>('#sig-copy-all', root)!;
  const removeBtn = $<HTMLButtonElement>('#sig-remove', root)!;

  const statusEl = $('#sig-status', root)!;
  const errorEl = $('#sig-error', root)!;
  const applyBtn = $<HTMLButtonElement>('#sig-apply', root)!;
  const clearAllBtn = $<HTMLButtonElement>('#sig-clear-all', root)!;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  type Method = 'draw' | 'type' | 'upload';
  type Mode = 'sig' | 'date';

  interface Pt {
    x: number;
    y: number;
  }

  /** A frozen stamp image. Placed items keep the asset they were made with. */
  interface Asset {
    id: number;
    kind: 'sig' | 'date';
    bytes: Uint8Array;
    url: string;
    /** width / height */
    aspect: number;
    text?: string;
    ink?: [number, number, number];
  }

  interface PageState {
    index: number;
    /** pdf.js viewport at scale 1 with the page's own /Rotate applied. */
    vp: PageViewport;
    /** Displayed size in points (after rotation). */
    w: number;
    h: number;
    label: HTMLElement;
    wrap: HTMLDivElement;
    canvas: HTMLCanvasElement | null;
    renderedFor: number;
    queued: boolean;
    near: boolean;
    failed: boolean;
  }

  /** Geometry is in displayed page points: origin top-left, y down. */
  interface Item {
    id: number;
    page: number;
    asset: Asset;
    x: number;
    y: number;
    w: number;
    h: number;
    el: HTMLDivElement;
  }

  let method: Method = 'draw';
  let mode: Mode = 'sig';
  let ink: [number, number, number] = INK.black!;

  const strokes: Pt[][] = [];
  let activeStroke: Pt[] | null = null;
  let activePointer: number | null = null;
  let padFrame = 0;

  let typedCanvas: HTMLCanvasElement | null = null;
  let uploadFile: File | null = null;
  let uploadCanvas: HTMLCanvasElement | null = null;

  /** Bumped whenever the current signature changes, so frozen assets are reused only while valid. */
  let sigVersion = 0;
  let sigAsset: { version: number; asset: Asset } | null = null;
  const dateAssets = new Map<string, Asset>();
  const allAssets: Asset[] = [];
  let nextId = 1;

  let pdfDoc: PDFDocumentProxy | null = null;
  let pdfBytes: Uint8Array | null = null;
  let pdfName = '';
  let docToken = 0;
  let pages: PageState[] = [];
  let items: Item[] = [];
  let selected: Item | null = null;
  let busy = false;
  /** Last height the user chose for each stamp kind, in points, reused for new placements. */
  const lastHeight: Record<'sig' | 'date', number | null> = { sig: null, date: null };

  let nearObs: IntersectionObserver | null = null;
  let farObs: IntersectionObserver | null = null;
  const renderQueue: PageState[] = [];
  let pumping = false;

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0));
  const inkCss = (c: [number, number, number] = ink) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  function say(message: string): void {
    statusEl.textContent = message;
  }

  function showError(message: string): void {
    errorEl.textContent = message;
  }

  function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png')
    );
  }

  /**
   * Crop a canvas to the bounding box of its ink: pixels that are not
   * transparent and not near-white. Returns null when there is no ink.
   */
  function trimToInk(src: HTMLCanvasElement): HTMLCanvasElement | null {
    const w = src.width;
    const h = src.height;
    if (!w || !h) return null;
    const ctx = src.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const d = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      let row = y * w * 4;
      for (let x = 0; x < w; x++, row += 4) {
        if (d[row + 3]! < 16) continue;
        if (d[row]! > 245 && d[row + 1]! > 245 && d[row + 2]! > 245) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return null;
    const margin = Math.max(2, Math.round(Math.max(maxX - minX, maxY - minY) * 0.02));
    const sx = Math.max(0, minX - margin);
    const sy = Math.max(0, minY - margin);
    const sw = Math.min(w, maxX + margin + 1) - sx;
    const sh = Math.min(h, maxY + margin + 1) - sy;
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    out.getContext('2d')!.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
    return out;
  }

  async function makeAsset(c: HTMLCanvasElement, kind: Asset['kind'], extra: Partial<Asset> = {}): Promise<Asset> {
    const blob = await canvasToBlob(c);
    const asset: Asset = {
      id: nextId++,
      kind,
      bytes: new Uint8Array(await blob.arrayBuffer()),
      url: URL.createObjectURL(blob),
      aspect: c.width / c.height,
      ...extra,
    };
    allAssets.push(asset);
    return asset;
  }

  function showPreview(box: HTMLElement, c: HTMLCanvasElement | null, alt: string, emptyText: string): void {
    if (!c) {
      const hint = document.createElement('span');
      hint.className = 'field-hint';
      hint.textContent = emptyText;
      box.replaceChildren(hint);
      return;
    }
    const img = document.createElement('img');
    img.src = c.toDataURL('image/png');
    img.alt = alt;
    box.replaceChildren(img);
  }

  // ---------------------------------------------------------------------------
  // Signature: Draw
  // ---------------------------------------------------------------------------

  function strokePath(ctx: CanvasRenderingContext2D, pts: Pt[], s: number): void {
    const p0 = pts[0]!;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(p0.x * s, p0.y * s, (LINE * s) / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(p0.x * s, p0.y * s);
    if (pts.length === 2) {
      ctx.lineTo(pts[1]!.x * s, pts[1]!.y * s);
    } else {
      // Quadratic curves through the midpoints: each sampled point becomes a
      // control point, which smooths the corners pointer sampling leaves.
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i]!;
        const n = pts[i + 1]!;
        ctx.quadraticCurveTo(p.x * s, p.y * s, ((p.x + n.x) / 2) * s, ((p.y + n.y) / 2) * s);
      }
      const last = pts[pts.length - 1]!;
      ctx.lineTo(last.x * s, last.y * s);
    }
    ctx.stroke();
  }

  function paintStrokes(ctx: CanvasRenderingContext2D, s: number, color: string): void {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = LINE * s;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    for (const st of strokes) strokePath(ctx, st, s);
  }

  function redrawPad(): void {
    padFrame = 0;
    const ctx = pad.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, pad.width, pad.height);
    paintStrokes(ctx, pad.width, inkCss());
    padLine.style.visibility = strokes.length ? 'hidden' : '';
  }

  function scheduleRedraw(): void {
    if (!padFrame) padFrame = requestAnimationFrame(redrawPad);
  }

  function sizePad(): void {
    const rect = pad.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (w === pad.width && h === pad.height) return;
    pad.width = w;
    pad.height = h;
    redrawPad();
  }

  function padPoint(e: PointerEvent): Pt {
    const rect = pad.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((e.clientY - rect.top) / rect.width, 0, PAD_RATIO),
    };
  }

  function exportDrawn(): HTMLCanvasElement | null {
    if (!strokes.length) return null;
    const c = document.createElement('canvas');
    c.width = EXPORT_W;
    c.height = Math.round(EXPORT_W * PAD_RATIO);
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    paintStrokes(ctx, EXPORT_W, inkCss());
    const trimmed = trimToInk(c);
    c.width = 0;
    return trimmed;
  }

  function endStroke(e: PointerEvent): void {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    activeStroke = null;
    sigChanged();
  }

  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointer !== null) return; // ignore a second finger
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    activePointer = e.pointerId;
    activeStroke = [padPoint(e)];
    strokes.push(activeStroke);
    scheduleRedraw();
  });

  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointer || !activeStroke) return;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [e]) {
      const p = padPoint(ev);
      const last = activeStroke[activeStroke.length - 1]!;
      // Skip sub-pixel jitter; it only adds kinks.
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.0012) activeStroke.push(p);
    }
    scheduleRedraw();
  });

  pad.addEventListener('pointerup', endStroke);
  pad.addEventListener('pointercancel', endStroke);

  undoBtn.addEventListener('click', () => {
    strokes.pop();
    redrawPad();
    sigChanged();
  });

  clearPadBtn.addEventListener('click', () => {
    strokes.length = 0;
    redrawPad();
    sigChanged();
  });

  new ResizeObserver(sizePad).observe(pad);

  // ---------------------------------------------------------------------------
  // Signature: Type
  // ---------------------------------------------------------------------------

  function renderTyped(): HTMLCanvasElement | null {
    const name = nameInput.value.trim();
    if (!name) return null;
    const f = FONTS[fontSelect.value] ?? FONTS.script!;
    const size = 120;
    const font = `${f.style} ${size}px ${f.family}`;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.font = font;
    const m = ctx.measureText(name);
    // Script faces swash well past their advance width, so size the canvas
    // from the real ink box and leave generous room; trimming tidies it up.
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft || 0));
    const right = Math.ceil(Math.max(m.width, m.actualBoundingBoxRight || 0));
    const ascent = Math.ceil(m.actualBoundingBoxAscent || size);
    const descent = Math.ceil(m.actualBoundingBoxDescent || size * 0.35);
    const room = Math.round(size * 0.3);
    c.width = Math.min(6000, left + right + room * 2);
    c.height = ascent + descent + room * 2;
    ctx.font = font;
    ctx.fillStyle = inkCss();
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(name, room + left, room + ascent);
    const trimmed = trimToInk(c);
    c.width = 0;
    return trimmed;
  }

  function updateTyped(): void {
    if (typedCanvas) typedCanvas.width = 0;
    typedCanvas = renderTyped();
    showPreview(
      typePreview,
      typedCanvas,
      `Typed signature: ${nameInput.value.trim()}`,
      'Type your name to see it here.'
    );
    sigChanged();
  }

  onInput(nameInput, updateTyped, 150);
  fontSelect.addEventListener('change', updateTyped);

  // ---------------------------------------------------------------------------
  // Signature: Upload
  // ---------------------------------------------------------------------------

  /**
   * Make paper transparent. The paper level is estimated as the 70th
   * percentile of luminance (most of a signature photo is paper). Pixels
   * within 18 levels of it vanish, pixels 110+ levels darker stay opaque, and
   * the band between fades, which keeps anti-aliased pen edges smooth.
   */
  function knockOutPaper(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const n = w * h;
    const hist = new Uint32Array(256);
    const lum = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const l = (d[p]! * 299 + d[p + 1]! * 587 + d[p + 2]! * 114) / 1000;
      const v = l | 0;
      lum[i] = v;
      hist[v] = hist[v]! + 1;
    }
    let acc = 0;
    let paper = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!;
      if (acc >= n * 0.7) {
        paper = v;
        break;
      }
    }
    paper = Math.max(paper, 120);
    const hi = Math.min(paper - 18, 235);
    const lo = Math.max(hi - 92, 10);
    for (let i = 0, p = 3; i < n; i++, p += 4) {
      const l = lum[i]!;
      if (l >= hi || l >= 235) d[p] = 0;
      else if (l > lo) d[p] = Math.round((d[p]! * (hi - l)) / (hi - lo));
    }
    ctx.putImageData(img, 0, 0);
  }

  async function processUpload(): Promise<void> {
    uploadError.textContent = '';
    if (uploadCanvas) uploadCanvas.width = 0;
    uploadCanvas = null;
    if (!uploadFile) {
      showPreview(uploadPreview, null, '', 'Your cleaned-up signature appears here.');
      sigChanged();
      return;
    }
    let bmp: ImageBitmap;
    try {
      bmp = await createImageBitmap(uploadFile);
    } catch {
      uploadError.textContent = `${uploadFile.name} couldn't be decoded. It may be damaged, or not really a PNG or JPG.`;
      uploadFile = null;
      showPreview(uploadPreview, null, '', 'Your cleaned-up signature appears here.');
      sigChanged();
      return;
    }
    // A signature never needs more than ~2000 px; capping keeps pixel work quick.
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * scale));
    c.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    if (removeBg.checked) knockOutPaper(ctx, c.width, c.height);
    uploadCanvas = trimToInk(c);
    c.width = 0;
    if (!uploadCanvas) {
      uploadError.textContent = 'No signature found in that image: it looks blank or entirely white.';
    }
    showPreview(
      uploadPreview,
      uploadCanvas,
      removeBg.checked ? 'Uploaded signature with the background removed' : 'Uploaded signature',
      'Your cleaned-up signature appears here.'
    );
    sigChanged();
  }

  wireDropzone(
    uploadZone,
    (files) => {
      uploadError.textContent = '';
      const f = files[0]!;
      if (f.size === 0) {
        uploadError.textContent = `${f.name} is empty (0 bytes).`;
        return;
      }
      const okType = /^image\/(png|jpeg)$/.test(f.type) || /\.(png|jpe?g)$/i.test(f.name);
      if (!okType) {
        uploadError.textContent = `${f.name} isn't a PNG or JPG. Save or screenshot the signature as one of those and try again.`;
        return;
      }
      if (f.size > MAX_IMAGE_BYTES) {
        uploadError.textContent = `${formatBytes(f.size)} is more than a signature image needs (limit ${formatBytes(MAX_IMAGE_BYTES)}).`;
        return;
      }
      uploadFile = f;
      void processUpload();
    },
    'image/png,image/jpeg'
  );

  removeBg.addEventListener('change', () => {
    if (uploadFile) void processUpload();
  });

  // ---------------------------------------------------------------------------
  // Signature method tabs, ink and the current signature
  // ---------------------------------------------------------------------------

  function setMethod(m: Method): void {
    method = m;
    for (const key of Object.keys(tabs) as Method[]) {
      const on = key === m;
      tabs[key].setAttribute('aria-pressed', String(on));
      tabs[key].classList.toggle('btn-primary', on);
      panels[key].hidden = !on;
    }
    if (m === 'draw') sizePad();
    sigChanged();
  }

  for (const key of Object.keys(tabs) as Method[]) {
    tabs[key].addEventListener('click', () => setMethod(key));
  }

  function hasSignature(): boolean {
    if (method === 'draw') return strokes.length > 0;
    if (method === 'type') return typedCanvas !== null;
    return uploadCanvas !== null;
  }

  function sigChanged(): void {
    sigVersion++;
    undoBtn.disabled = strokes.length === 0;
    clearPadBtn.disabled = strokes.length === 0;
    refreshUi();
  }

  async function signatureAsset(): Promise<Asset | null> {
    if (sigAsset && sigAsset.version === sigVersion) return sigAsset.asset;
    const version = sigVersion;
    let c: HTMLCanvasElement | null;
    if (method === 'draw') c = exportDrawn();
    else c = method === 'type' ? typedCanvas : uploadCanvas;
    if (!c) return null;
    const asset = await makeAsset(c, 'sig');
    if (method === 'draw') c.width = 0;
    if (version === sigVersion) sigAsset = { version, asset };
    return asset;
  }

  for (const radio of inkRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      ink = INK[radio.value] ?? INK.black!;
      redrawPad();
      if (nameInput.value.trim()) updateTyped();
      else sigChanged();
    });
  }

  // ---------------------------------------------------------------------------
  // Date stamp
  // ---------------------------------------------------------------------------

  function formatDate(kind: string, d = new Date()): string {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = String(d.getFullYear());
    switch (kind) {
      case 'dmy':
        return `${dd}/${mm}/${yyyy}`;
      case 'mdy':
        return `${mm}/${dd}/${yyyy}`;
      case 'iso':
        return `${yyyy}-${mm}-${dd}`;
      case 'locale':
        try {
          return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(d);
        } catch {
          return d.toLocaleDateString();
        }
      default:
        return `${d.getDate()} ${MONTHS[d.getMonth()]} ${yyyy}`;
    }
  }

  function renderDate(text: string): HTMLCanvasElement | null {
    const px = 64;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.font = `${px}px ${DATE_FONT}`;
    const width = ctx.measureText(text).width;
    c.width = Math.ceil(width + px * DATE_PADX * 2);
    c.height = Math.round(px * DATE_LINE);
    ctx.font = `${px}px ${DATE_FONT}`;
    ctx.fillStyle = inkCss();
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, px * DATE_PADX, px * DATE_BASE);
    return c;
  }

  async function dateAsset(): Promise<Asset | null> {
    const text = dateText.value.trim();
    if (!text) return null;
    const key = `${text}\u0000${ink.join(',')}`;
    const cached = dateAssets.get(key);
    if (cached) return cached;
    const c = renderDate(text);
    if (!c) return null;
    const asset = await makeAsset(c, 'date', { text, ink: [...ink] as [number, number, number] });
    c.width = 0;
    dateAssets.set(key, asset);
    return asset;
  }

  dateFormat.addEventListener('change', () => {
    dateText.value = formatDate(dateFormat.value);
    refreshUi();
  });
  onInput(dateText, refreshUi, 150);
  dateText.value = formatDate(dateFormat.value);

  // ---------------------------------------------------------------------------
  // Placement mode
  // ---------------------------------------------------------------------------

  function setMode(m: Mode): void {
    mode = m;
    modeSig.setAttribute('aria-pressed', String(m === 'sig'));
    modeSig.classList.toggle('btn-primary', m === 'sig');
    modeDate.setAttribute('aria-pressed', String(m === 'date'));
    modeDate.classList.toggle('btn-primary', m === 'date');
    refreshUi();
  }

  modeSig.addEventListener('click', () => setMode('sig'));
  modeDate.addEventListener('click', () => setMode('date'));

  // ---------------------------------------------------------------------------
  // Status line and button state
  // ---------------------------------------------------------------------------

  function summary(): string {
    if (!items.length) return '';
    const onPages = new Set(items.map((i) => i.page)).size;
    return ` ${plural(items.length, 'item')} placed on ${plural(onPages, 'page')}.`;
  }

  function syncButtons(): void {
    const open = pdfDoc !== null;
    applyBtn.disabled = !open || busy;
    clearAllBtn.disabled = !items.length || busy;
    addBtn.disabled = !open || busy;
    pageSelect.disabled = !open;
  }

  function refreshUi(): void {
    syncButtons();
    const open = pdfDoc !== null;
    if (busy) return;
    let base: string;
    if (!open) {
      base = hasSignature()
        ? 'Signature ready. Open a PDF to place it.'
        : 'Open a PDF and make a signature to begin.';
    } else if (mode === 'sig') {
      base = hasSignature()
        ? 'Click or tap a page to place your signature.'
        : 'Make a signature in step 1, then click a page to place it.';
    } else {
      const t = dateText.value.trim();
      base = t ? `Click or tap a page to stamp “${t}”.` : 'Type the date text in step 2 first.';
    }
    say(base + summary());
  }

  // ---------------------------------------------------------------------------
  // Placed items
  // ---------------------------------------------------------------------------

  function kindLabel(item: Item): string {
    return item.asset.kind === 'date' ? 'Date' : 'Signature';
  }

  function layoutItem(item: Item): void {
    const ps = pages[item.page]!;
    const s = item.el.style;
    s.left = `${(item.x / ps.w) * 100}%`;
    s.top = `${(item.y / ps.h) * 100}%`;
    s.width = `${(item.w / ps.w) * 100}%`;
    s.height = `${(item.h / ps.h) * 100}%`;
  }

  function updateSelectedBar(): void {
    if (!selected) {
      selectedBar.hidden = true;
      return;
    }
    selectedBar.hidden = false;
    selectedLabel.textContent = `Selected: ${kindLabel(selected).toLowerCase()} on page ${selected.page + 1}, ${Math.round(
      selected.w
    )} × ${Math.round(selected.h)} pt`;
    copyAllBtn.disabled = pages.length < 2;
  }

  function select(item: Item | null): void {
    if (selected && selected !== item) selected.el.classList.remove('is-selected');
    selected = item;
    if (item) item.el.classList.add('is-selected');
    updateSelectedBar();
  }

  /** Keep an item inside its page and at a sensible size. */
  function fit(item: Item): void {
    const ps = pages[item.page]!;
    const aspect = item.asset.aspect;
    const minH = 6;
    if (item.w > ps.w) {
      item.w = ps.w;
      item.h = item.w / aspect;
    }
    if (item.h > ps.h) {
      item.h = ps.h;
      item.w = item.h * aspect;
    }
    if (item.h < minH) {
      item.h = minH;
      item.w = item.h * aspect;
    }
    item.x = clamp(item.x, 0, Math.max(0, ps.w - item.w));
    item.y = clamp(item.y, 0, Math.max(0, ps.h - item.h));
  }

  function resizeItem(item: Item, newW: number): void {
    item.w = newW;
    item.h = newW / item.asset.aspect;
    fit(item);
    lastHeight[item.asset.kind] = item.h;
    layoutItem(item);
  }

  function removeItem(item: Item, moveFocus = false): void {
    const siblings = items.filter((i) => i.page === item.page && i !== item);
    item.el.remove();
    items = items.filter((i) => i !== item);
    if (selected === item) select(null);
    say(`${kindLabel(item)} removed from page ${item.page + 1}.${summary()}`);
    syncButtons();
    if (moveFocus) {
      const next = siblings[0];
      if (next) next.el.focus();
      else viewer.focus({ preventScroll: true });
    }
  }

  function startDrag(item: Item, e: PointerEvent, resize: boolean): void {
    const ps = pages[item.page]!;
    const rect = ps.wrap.getBoundingClientRect();
    const k = ps.w / rect.width; // points per CSS pixel
    const start = { cx: e.clientX, cy: e.clientY, x: item.x, y: item.y, w: item.w };
    const el = item.el;
    el.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = (ev.clientX - start.cx) * k;
      const dy = (ev.clientY - start.cy) * k;
      if (resize) {
        // Follow whichever axis moved further, keeping the aspect ratio.
        const byY = dy * item.asset.aspect;
        const dw = Math.abs(dx) >= Math.abs(byY) ? dx : byY;
        item.x = start.x;
        item.y = start.y;
        resizeItem(item, Math.max(12, start.w + dw));
      } else {
        item.x = start.x + dx;
        item.y = start.y + dy;
        fit(item);
        layoutItem(item);
      }
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      updateSelectedBar();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  }

  function createItem(page: number, asset: Asset, x: number, y: number, w: number): Item {
    const ps = pages[page]!;
    const el = document.createElement('div');
    el.className = 'sig-item';
    el.tabIndex = 0;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-describedby', 'sig-keys');

    const img = document.createElement('img');
    img.src = asset.url;
    img.alt = asset.kind === 'date' ? `Date: ${asset.text ?? ''}` : 'Your signature';
    img.draggable = false;

    const handle = document.createElement('span');
    handle.className = 'sig-handle';
    handle.setAttribute('aria-hidden', 'true');

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'sig-del';
    del.textContent = '×';

    el.append(img, handle, del);

    const item: Item = { id: nextId++, page, asset, x, y, w, h: w / asset.aspect, el };
    const label = asset.kind === 'date' ? 'Date' : 'Signature';
    el.setAttribute('aria-label', `${label} on page ${page + 1}`);
    del.setAttribute('aria-label', `Remove ${label.toLowerCase()} from page ${page + 1}`);
    fit(item);
    layoutItem(item);

    el.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('.sig-del')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      select(item);
      el.focus({ preventScroll: true });
      startDrag(item, e, (e.target as Element).closest('.sig-handle') !== null);
    });
    del.addEventListener('pointerdown', (e) => e.stopPropagation());
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      removeItem(item, true);
    });
    el.addEventListener('focus', () => select(item));
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      const step = e.shiftKey ? 10 : 1;
      let handled = true;
      switch (e.key) {
        case 'ArrowLeft':
          item.x -= step;
          break;
        case 'ArrowRight':
          item.x += step;
          break;
        case 'ArrowUp':
          item.y -= step;
          break;
        case 'ArrowDown':
          item.y += step;
          break;
        case '+':
        case '=':
          resizeItem(item, item.w * 1.05);
          break;
        case '-':
        case '_':
          resizeItem(item, item.w / 1.05);
          break;
        case 'Delete':
        case 'Backspace':
          removeItem(item, true);
          return e.preventDefault();
        case 'Escape':
          select(null);
          el.blur();
          break;
        default:
          handled = false;
      }
      if (!handled) return;
      e.preventDefault();
      fit(item);
      layoutItem(item);
      updateSelectedBar();
    });

    ps.wrap.appendChild(el);
    items.push(item);
    return item;
  }

  function defaultWidth(ps: PageState, asset: Asset): number {
    // Heights carry over between placements, so initials made after a full
    // signature come out at the same height rather than the same width.
    const remembered = lastHeight[asset.kind];
    if (remembered) return remembered * asset.aspect;
    if (asset.kind === 'date') return DATE_PT * DATE_LINE * asset.aspect;
    // About a third of the page width, but no taller than 54 pt.
    let w = Math.min(ps.w * 0.3, 170);
    if (w / asset.aspect > 54) w = 54 * asset.aspect;
    return w;
  }

  async function currentAsset(): Promise<Asset | null> {
    if (mode === 'date') {
      const a = await dateAsset();
      if (!a) say('Type the date text in step 2 first.');
      return a;
    }
    const a = await signatureAsset();
    if (!a) {
      say('Make a signature first: draw it, type your name, or upload an image in step 1.');
      showToast('Make a signature first', 'error');
    }
    return a;
  }

  /** Place the current stamp centred on (cx, cy) in page points. */
  async function placeAt(ps: PageState, cx: number, cy: number, focus: boolean): Promise<void> {
    showError('');
    const token = docToken;
    const asset = await currentAsset();
    if (!asset || token !== docToken) return;
    const w = defaultWidth(ps, asset);
    const h = w / asset.aspect;
    const item = createItem(ps.index, asset, cx - w / 2, cy - h / 2, w);
    say(`${kindLabel(item)} placed on page ${ps.index + 1}. Drag to move it; pull the corner to resize.${summary()}`);
    syncButtons();
    if (focus) {
      viewer.scrollTop = ps.wrap.offsetTop + ((item.y + item.h / 2) / ps.h) * ps.wrap.clientHeight - viewer.clientHeight / 2;
      item.el.focus({ preventScroll: true });
    }
  }

  copyAllBtn.addEventListener('click', () => {
    const src = selected;
    if (!src) return;
    const from = pages[src.page]!;
    const rx = src.x / from.w;
    const ry = src.y / from.h;
    let added = 0;
    for (const ps of pages) {
      if (ps.index === src.page) continue;
      const x = rx * ps.w;
      const y = ry * ps.h;
      const dupe = items.some(
        (i) => i.page === ps.index && i.asset === src.asset && Math.abs(i.x - x) < 2 && Math.abs(i.y - y) < 2
      );
      if (dupe) continue;
      createItem(ps.index, src.asset, x, y, src.w);
      added++;
    }
    say(
      added
        ? `Copied to ${plural(added, 'more page')}, at the same relative position.${summary()}`
        : `Every page already has this ${kindLabel(src).toLowerCase()} in that spot.`
    );
    syncButtons();
  });

  removeBtn.addEventListener('click', () => {
    if (selected) removeItem(selected);
  });

  clearAllBtn.addEventListener('click', () => {
    for (const it of items) it.el.remove();
    const n = items.length;
    items = [];
    select(null);
    say(`Removed ${plural(n, 'placed item')}.`);
    refreshUi();
  });

  addBtn.addEventListener('click', () => {
    const ps = pages[Number(pageSelect.value)];
    if (!ps) return;
    // Lower right, where signature lines usually sit.
    void placeAt(ps, ps.w * 0.68, ps.h * 0.82, true);
  });

  // ---------------------------------------------------------------------------
  // Page preview: progressive rendering
  // ---------------------------------------------------------------------------

  function release(ps: PageState): void {
    if (!ps.canvas) return;
    ps.canvas.width = 0;
    ps.canvas.height = 0;
    ps.canvas.remove();
    ps.canvas = null;
    ps.renderedFor = 0;
  }

  function requestRender(ps: PageState): void {
    if (ps.queued || ps.failed) return;
    const cssW = ps.wrap.clientWidth;
    if (ps.canvas && Math.abs(cssW - ps.renderedFor) / ps.renderedFor < 0.25) return;
    ps.queued = true;
    renderQueue.push(ps);
    void pump();
  }

  async function pump(): Promise<void> {
    if (pumping) return;
    pumping = true;
    try {
      while (renderQueue.length) {
        const ps = renderQueue.shift()!;
        ps.queued = false;
        if (!ps.near || !pdfDoc) continue;
        await renderOne(ps, docToken);
        await yieldToBrowser();
      }
    } finally {
      pumping = false;
    }
  }

  async function renderOne(ps: PageState, token: number): Promise<void> {
    const doc = pdfDoc;
    if (!doc) return;
    const cssW = ps.wrap.clientWidth;
    if (!cssW) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
    try {
      page = await doc.getPage(ps.index + 1);
      const canvas = await renderPage(page, (cssW * dpr) / ps.w, { maxPixels: 9_000_000 });
      if (token !== docToken || !ps.near) {
        canvas.width = 0;
        return;
      }
      canvas.setAttribute('aria-hidden', 'true');
      release(ps);
      ps.wrap.prepend(canvas);
      ps.canvas = canvas;
      ps.renderedFor = cssW;
    } catch {
      if (token !== docToken) return;
      ps.failed = true;
      const note = document.createElement('span');
      note.className = 'field-hint';
      note.textContent = 'This page could not be drawn, but items can still be placed on it.';
      note.style.cssText = 'position:absolute;inset:auto 0 45% 0;text-align:center;padding:0 1rem';
      ps.wrap.prepend(note);
    } finally {
      page?.cleanup();
    }
  }

  function setupObservers(): void {
    nearObs?.disconnect();
    farObs?.disconnect();
    // Render pages within about one and a half screens of the viewport…
    nearObs = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          const ps = pages[Number((en.target as HTMLElement).dataset.index)];
          if (!ps) continue;
          ps.near = en.isIntersecting;
          if (ps.near) requestRender(ps);
        }
      },
      { root: viewer, rootMargin: '150% 0px' }
    );
    // …and free the pixels of pages that have scrolled well out of sight.
    farObs = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          const ps = pages[Number((en.target as HTMLElement).dataset.index)];
          if (ps && !en.isIntersecting) release(ps);
        }
      },
      { root: viewer, rootMargin: '400% 0px' }
    );
  }

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      for (const ps of pages) if (ps.near) requestRender(ps);
    }, 250);
  }).observe(viewer);

  let scrollFrame = 0;
  viewer.addEventListener('scroll', () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (!pages.length || document.activeElement === pageSelect) return;
      const probe = viewer.scrollTop + viewer.clientHeight / 3;
      let lo = 0;
      let hi = pages.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (pages[mid]!.label.offsetTop <= probe) lo = mid;
        else hi = mid - 1;
      }
      if (pageSelect.value !== String(lo)) pageSelect.value = String(lo);
    });
  });

  pageSelect.addEventListener('change', () => {
    const ps = pages[Number(pageSelect.value)];
    if (ps) viewer.scrollTop = ps.label.offsetTop - 8;
  });

  function onPageClick(ps: PageState, e: MouseEvent): void {
    if ((e.target as Element).closest('.sig-item')) return;
    if (busy) return;
    // The first click away from a selected item only deselects it.
    if (selected) {
      select(null);
      return;
    }
    const rect = ps.wrap.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * ps.w;
    const y = ((e.clientY - rect.top) / rect.height) * ps.h;
    void placeAt(ps, x, y, false);
  }

  async function buildPages(doc: PDFDocumentProxy, token: number): Promise<boolean> {
    const n = doc.numPages;
    viewer.replaceChildren();
    setupObservers();
    const opts: HTMLOptionElement[] = [];
    let maxW = 1;
    for (let i = 0; i < n; i++) {
      let vp: PageViewport;
      try {
        const page = await doc.getPage(i + 1);
        vp = page.getViewport({ scale: 1 });
      } catch {
        if (token === docToken) fileError.textContent = `Page ${i + 1} of this PDF is damaged and can't be read, so the file can't be signed here.`;
        return false;
      }
      if (token !== docToken) return false;

      const label = document.createElement('div');
      label.className = 'sig-page-label';
      label.textContent = `Page ${i + 1} of ${n}`;
      const wrap = document.createElement('div');
      wrap.className = 'sig-page';
      wrap.dataset.index = String(i);
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', `Page ${i + 1}`);
      wrap.style.aspectRatio = `${vp.width} / ${vp.height}`;
      wrap.style.setProperty('--pw', String(vp.width));
      wrap.style.width = 'calc(100% * var(--pw) / var(--maxw))';

      const ps: PageState = {
        index: i,
        vp,
        w: vp.width,
        h: vp.height,
        label,
        wrap,
        canvas: null,
        renderedFor: 0,
        queued: false,
        near: false,
        failed: false,
      };
      wrap.addEventListener('click', (e) => onPageClick(ps, e));
      pages.push(ps);
      if (vp.width > maxW) {
        maxW = vp.width;
        viewer.style.setProperty('--maxw', String(maxW));
      }
      viewer.append(label, wrap);
      nearObs!.observe(wrap);
      farObs!.observe(wrap);

      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `${i + 1} of ${n}`;
      opts.push(opt);
      if (i % 40 === 39) await yieldToBrowser();
    }
    pageSelect.replaceChildren(...opts);
    pageSelect.value = '0';
    return true;
  }

  // ---------------------------------------------------------------------------
  // Opening a PDF
  // ---------------------------------------------------------------------------

  function resetDoc(): void {
    docToken++;
    nearObs?.disconnect();
    farObs?.disconnect();
    renderQueue.length = 0;
    for (const ps of pages) release(ps);
    pages = [];
    for (const it of items) it.el.remove();
    items = [];
    select(null);
    void pdfDoc?.loadingTask.destroy();
    pdfDoc = null;
    pdfBytes = null;
    pdfName = '';
    lastHeight.sig = null;
    lastHeight.date = null;
    // Placed copies are gone, so the frozen stamp images can go too.
    for (const a of allAssets) URL.revokeObjectURL(a.url);
    allAssets.length = 0;
    sigAsset = null;
    dateAssets.clear();
    viewer.replaceChildren(viewerEmpty);
    pageSelect.replaceChildren(new Option('No PDF open', '0'));
    fileBar.hidden = true;
    fileNote.hidden = true;
    dropzone.hidden = false;
  }

  async function openFile(files: File[]): Promise<void> {
    if (busy) {
      showToast('Wait for the current download to finish', 'error');
      return;
    }
    fileError.textContent = '';
    showError('');
    const file = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0]!;
    const extra = files.length > 1 ? ` Only one PDF can be signed at a time, so the other ${plural(files.length - 1, 'file')} ${files.length > 2 ? 'were' : 'was'} ignored.` : '';

    if (file.size === 0) {
      fileError.textContent = `${file.name} is empty (0 bytes), so there is nothing to sign.`;
      return;
    }
    if (!(await isPdfFile(file))) {
      fileError.textContent = `${file.name} isn't a PDF. Choose a .pdf file; to sign a photo of a document, turn it into a PDF first.`;
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      fileError.textContent = `${file.name} is ${formatBytes(file.size)}. Files over ${formatBytes(MAX_PDF_BYTES)} are refused because the whole document has to fit in this tab's memory twice while it is rewritten.`;
      return;
    }

    resetDoc();
    const token = docToken;
    say(`Opening ${file.name}…`);
    let bytes: Uint8Array;
    let doc: PDFDocumentProxy;
    try {
      bytes = await readBytes(file);
      doc = await openPdf(bytes);
    } catch (err) {
      if (token !== docToken) return;
      fileError.textContent =
        err instanceof PdfPasswordError
          ? `${file.name} is password-protected. Open it in your PDF reader, save a copy without the password, then sign that copy.`
          : // Local wording rather than the shared message, so the copy stays in this tool's voice.
            `${file.name} couldn't be opened as a PDF. It may be damaged, cut short by an interrupted download, or not a PDF at all.`;
      refreshUi();
      return;
    }
    if (token !== docToken) {
      void doc.loadingTask.destroy();
      return;
    }

    let info: Record<string, unknown> = {};
    try {
      info = (await doc.getMetadata()).info as Record<string, unknown>;
    } catch {
      /* metadata is optional */
    }
    // Owner-password files (no-edit or no-print restrictions) open without a
    // prompt, but they're still encrypted and pdf-lib cannot rewrite them.
    if (info.EncryptFilterName) {
      void doc.loadingTask.destroy();
      fileError.textContent = `${file.name} is encrypted with permission restrictions (for example “no changes allowed”). It opens without a password, but an encrypted file can't be rewritten here. Print it to a new PDF or remove the restrictions in your PDF reader, then try again.`;
      refreshUi();
      return;
    }

    pdfDoc = doc;
    pdfBytes = bytes;
    pdfName = file.name;
    dropzone.hidden = true;
    fileBar.hidden = false;
    fileName.textContent = `${file.name} · ${plural(doc.numPages, 'page')} · ${formatBytes(file.size)}`;
    const notes: string[] = [];
    if (info.IsSignaturesPresent) {
      notes.push(
        'This PDF already contains a digital signature. Signing here saves a rewritten copy, and that existing signature will no longer validate.'
      );
    }
    if (info.IsAcroFormPresent) {
      notes.push('Fillable form fields are kept as they are; fill them in before or after signing.');
    }
    if (extra) notes.push(extra.trim());
    fileNote.textContent = notes.join(' ');
    fileNote.hidden = notes.length === 0;

    const ok = await buildPages(doc, token);
    if (token !== docToken) return;
    if (!ok) {
      resetDoc();
      refreshUi();
      return;
    }
    refreshUi();
  }

  wireDropzone(dropzone, (files) => void openFile(files), 'application/pdf,.pdf');
  replaceBtn.addEventListener('click', () => dropzone.click());

  // ---------------------------------------------------------------------------
  // Apply and download
  // ---------------------------------------------------------------------------

  applyBtn.addEventListener('click', async () => {
    showError('');
    if (!pdfDoc || !pdfBytes) return;
    if (!items.length) {
      showError('Nothing is placed yet. Click a page to drop your signature or the date there, then download.');
      return;
    }
    busy = true;
    refreshUi();
    const token = docToken;
    try {
      say('Loading the PDF writer…');
      const { PDFDocument, StandardFonts, EncryptedPDFError, degrees, rgb } = await loadPdfLib();
      let out: PdfLibDocument;
      try {
        out = await PDFDocument.load(pdfBytes, { updateMetadata: false });
      } catch (err) {
        throw new Error(
          err instanceof EncryptedPDFError
            ? 'This PDF is encrypted, and encrypted files cannot be rewritten here. Save an unencrypted copy from your PDF reader first.'
            : 'The PDF opened for preview, but its internal structure is too damaged to rewrite. Try re-saving it from a PDF reader (or printing it to a new PDF) first.'
        );
      }
      const outPages = out.getPages();
      if (outPages.length !== pages.length) {
        throw new Error(
          `The preview found ${pages.length} pages but the writer found ${outPages.length}, which points to a damaged page tree. Re-save the PDF from a reader and try again.`
        );
      }

      const images = new Map<number, PDFImage>();
      let font: PDFFont | null = null;
      const byPage = new Map<number, Item[]>();
      for (const it of items) {
        const list = byPage.get(it.page) ?? [];
        list.push(it);
        byPage.set(it.page, list);
      }
      const order = [...byPage.keys()].sort((a, b) => a - b);

      for (const pi of order) {
        if (token !== docToken) return;
        say(`Stamping page ${pi + 1}…`);
        const page = outPages[pi]!;
        const vp = pages[pi]!.vp;
        // pdf.js's viewport maps displayed points to PDF user space, folding in
        // the CropBox origin, /Rotate and UserUnit, so no case is special.
        const toPdf = (x: number, y: number) => vp.convertToPdfPoint(x, y) as [number, number];
        for (const it of byPage.get(pi)!) {
          const bl = toPdf(it.x, it.y + it.h);
          const br = toPdf(it.x + it.w, it.y + it.h);
          const tl = toPdf(it.x, it.y);
          const width = Math.hypot(br[0] - bl[0], br[1] - bl[1]);
          const height = Math.hypot(tl[0] - bl[0], tl[1] - bl[1]);
          const angle = Math.round((Math.atan2(br[1] - bl[1], br[0] - bl[0]) * 180) / Math.PI * 1000) / 1000;
          const rotate = degrees(angle);

          if (it.asset.kind === 'date' && it.asset.text) {
            // Real text when Helvetica can encode it (WinAnsi); otherwise the
            // rendered image below is used instead.
            try {
              const helv: PDFFont = font ?? (await out.embedFont(StandardFonts.Helvetica));
              font = helv;
              helv.encodeText(it.asset.text);
              const size = height / DATE_LINE;
              const sizeView = it.h / DATE_LINE;
              const origin = toPdf(it.x + sizeView * DATE_PADX, it.y + sizeView * DATE_BASE);
              const c = it.asset.ink ?? INK.black!;
              page.drawText(it.asset.text, {
                x: origin[0],
                y: origin[1],
                size,
                font: helv,
                color: rgb(c[0] / 255, c[1] / 255, c[2] / 255),
                rotate,
              });
              continue;
            } catch {
              /* fall through to the image */
            }
          }

          let img = images.get(it.asset.id);
          if (!img) {
            const embedded = await out.embedPng(it.asset.bytes);
            images.set(it.asset.id, embedded);
            img = embedded;
          }
          page.drawImage(img, { x: bl[0], y: bl[1], width, height, rotate });
        }
        await yieldToBrowser();
      }

      say('Saving the signed copy…');
      const bytes = await out.save({ updateFieldAppearances: false });
      if (token !== docToken) return;
      const name = withSuffix(pdfName, '-signed');
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
      say(
        `Saved ${name} (${formatBytes(bytes.length)}) with ${plural(items.length, 'item')} on ${plural(order.length, 'page')}. You can keep adjusting and download again.`
      );
    } catch (err) {
      say('Nothing was downloaded.');
      showError((err as Error).message || 'Signing failed. The PDF may use a structure this tool cannot rewrite.');
    } finally {
      busy = false;
      syncButtons();
    }
  });

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------

  sizePad();
  sigChanged();
}
