import type { PDFDocument, PDFFont, PDFPage } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { $, $$, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  openForEditing,
  pageFrame,
  parsePageRanges,
  readBytes,
  renderPage,
  tick,
  withSuffix,
  type PageFrame,
  type PdfLib,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="watermark-pdf"]');

if (root) {
  type FontKey = 'HelveticaBold' | 'Helvetica' | 'TimesRomanBold' | 'CourierBold';
  type Place = 'centre' | 'top' | 'bottom' | 'tile';
  const CSS_FONT: Record<FontKey, string> = {
    HelveticaBold: 'bold {s}px Helvetica, Arial, "Liberation Sans", sans-serif',
    Helvetica: '{s}px Helvetica, Arial, "Liberation Sans", sans-serif',
    TimesRomanBold: 'bold {s}px "Times New Roman", Times, "Liberation Serif", serif',
    CourierBold: 'bold {s}px "Courier New", Courier, "Liberation Mono", monospace',
  };
  /** Space kept between the text and the page edge for top/bottom placement. */
  const EDGE = 36;
  /** Above this many copies on one page, tiling asks for bigger text. */
  const MAX_TILES = 600;

  const dropzone = $('#wpdf-dropzone', root)!;
  const dropTitle = $('#wpdf-drop-title', root)!;
  const statName = $('#wpdf-stat-name', root)!;
  const statPages = $('#wpdf-stat-pages', root)!;
  const statMarked = $('#wpdf-stat-marked', root)!;
  const errorEl = $('#wpdf-error', root)!;
  const textInput = $<HTMLInputElement>('#wpdf-text', root)!;
  const angleInputs = $$<HTMLInputElement>('input[name="wpdf-angle"]', root);
  const placeSelect = $<HTMLSelectElement>('#wpdf-place', root)!;
  const fontSelect = $<HTMLSelectElement>('#wpdf-font', root)!;
  const sizeInput = $<HTMLInputElement>('#wpdf-size', root)!;
  const colorInput = $<HTMLInputElement>('#wpdf-color', root)!;
  const opacityInput = $<HTMLInputElement>('#wpdf-opacity', root)!;
  const opacityValue = $('#wpdf-opacity-value', root)!;
  const fitInput = $<HTMLInputElement>('#wpdf-fit', root)!;
  const behindInput = $<HTMLInputElement>('#wpdf-behind', root)!;
  const rangeInput = $<HTMLInputElement>('#wpdf-range', root)!;
  const optError = $('#wpdf-opt-error', root)!;
  const previewPage = $<HTMLInputElement>('#wpdf-preview-page', root)!;
  const canvas = $<HTMLCanvasElement>('#wpdf-canvas', root)!;
  const stageEmpty = $('#wpdf-stage-empty', root)!;
  const previewNote = $('#wpdf-preview-note', root)!;
  const runBtn = $<HTMLButtonElement>('#wpdf-run', root)!;
  const clearBtn = $<HTMLButtonElement>('#wpdf-clear', root)!;
  const statusEl = $('#wpdf-status', root)!;
  const IDLE_STATUS = statusEl.textContent ?? '';
  const STAGE_HINT = stageEmpty.textContent ?? '';

  interface Options {
    text: string;
    angle: number;
    place: Place;
    font: FontKey;
    size: number;
    color: [number, number, number];
    opacity: number;
    fit: boolean;
    behind: boolean;
    /** 1-based pages to mark. */
    pages: Set<number>;
  }

  /** One copy of the text: baseline origin in displayed points (y up), plus angle and size. */
  interface Stamp {
    x: number;
    y: number;
    size: number;
  }

  let gen = 0;
  let lib: PdfLib | null = null;
  let doc: PDFDocument | null = null;
  let view: PDFDocumentProxy | null = null;
  let frames: PageFrame[] = [];
  let fileName = '';
  let currentFile: File | null = null;
  let busy = false;
  let scratch: PDFDocument | null = null;
  const metrics: Partial<Record<FontKey, PDFFont>> = {};
  const bitmaps = new Map<number, { canvas: HTMLCanvasElement; scale: number }>();
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

  async function metricFont(key: FontKey): Promise<PDFFont | null> {
    if (!lib) return null;
    scratch ??= await lib.PDFDocument.create();
    metrics[key] ??= await scratch.embedFont(lib.StandardFonts[key]);
    return metrics[key]!;
  }

  /** Characters the built-in fonts (Windows-1252 encoding) can't draw. */
  function unsupported(font: PDFFont, text: string): string[] {
    const bad = new Set<string>();
    for (const ch of text) {
      try {
        font.encodeText(ch);
      } catch {
        bad.add(ch);
      }
    }
    return [...bad];
  }

  async function readOptions(): Promise<Options | string> {
    const text = textInput.value.replace(/\s+/g, ' ').trim();
    if (!text) return 'Type the watermark text, for example DRAFT or CONFIDENTIAL.';
    const font = (fontSelect.value as FontKey) || 'HelveticaBold';
    const m = await metricFont(font);
    if (m) {
      const bad = unsupported(m, text);
      if (bad.length)
        return `The built-in PDF fonts can’t draw ${bad.slice(0, 6).map((c) => `“${c}”`).join(', ')}. They cover Western European letters, digits and common symbols.`;
    }
    const size = Number(sizeInput.value);
    if (!sizeInput.value.trim() || !(size >= 6 && size <= 400)) return 'Size must be between 6 and 400 points.';
    let pages = new Set<number>();
    const count = frames.length;
    if (count) {
      if (!rangeInput.value.trim()) pages = new Set(Array.from({ length: count }, (_, i) => i + 1));
      else {
        const r = parsePageRanges(rangeInput.value, count);
        if ('error' in r) return r.error;
        if (!r.pages.length) return 'List at least one page, or leave the box blank for every page.';
        pages = new Set(r.pages);
      }
    }
    const hex = /^#([0-9a-f]{6})$/i.exec(colorInput.value)?.[1] ?? 'c62828';
    const color = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
    return {
      text,
      angle: Number(angleInputs.find((i) => i.checked)?.value ?? 45),
      place: (placeSelect.value as Place) || 'centre',
      font,
      size,
      color,
      opacity: Number(opacityInput.value) / 100,
      fit: fitInput.checked,
      behind: behindInput.checked,
      pages,
    };
  }

  /**
   * Where to draw the text on a page of displayed size w × h. Positions are the
   * baseline-left origin of each copy, rotated `angle` degrees anticlockwise
   * about that origin, chosen so the visual centre of the text lands where
   * intended.
   */
  function layout(o: Options, font: PDFFont, w: number, h: number): { stamps: Stamp[]; shrunk: boolean } | null {
    const th = (o.angle * Math.PI) / 180;
    const cos = Math.cos(th);
    const sin = Math.sin(th);
    let size = o.size;
    const measure = (s: number) => ({ tw: font.widthOfTextAtSize(o.text, s), cap: font.heightAtSize(s, { descender: false }) });
    let { tw, cap } = measure(size);
    const extent = () => ({ ex: Math.abs(tw * cos) + Math.abs(cap * sin), ey: Math.abs(tw * sin) + Math.abs(cap * cos) });
    let shrunk = false;
    if (o.place !== 'tile' && o.fit) {
      const { ex, ey } = extent();
      const room = o.place === 'centre' ? 0.9 : 0.8;
      const k = Math.min(1, (room * w) / ex, ((o.place === 'centre' ? 0.9 : 0.45) * h) / ey);
      if (k < 1) {
        size *= k;
        ({ tw, cap } = measure(size));
        shrunk = true;
      }
    }
    // Origin that puts the text's visual centre at (cx, cy).
    const originFor = (cx: number, cy: number): Stamp => ({
      x: cx - (tw / 2) * cos + (cap / 2) * sin,
      y: cy - (tw / 2) * sin - (cap / 2) * cos,
      size,
    });
    const { ey } = extent();
    if (o.place === 'centre') return { stamps: [originFor(w / 2, h / 2)], shrunk };
    if (o.place === 'top') return { stamps: [originFor(w / 2, h - EDGE - ey / 2)], shrunk };
    if (o.place === 'bottom') return { stamps: [originFor(w / 2, EDGE + ey / 2)], shrunk };

    // Tiled: a brick pattern laid out along the text's own direction.
    const stepU = tw + size * 1.5;
    const stepV = cap * 4;
    const corners = [
      [0, 0],
      [w, 0],
      [0, h],
      [w, h],
    ].map(([x, y]) => [(x! - w / 2) * cos + (y! - h / 2) * sin, -(x! - w / 2) * sin + (y! - h / 2) * cos]);
    const us = corners.map((c) => c[0]!);
    const vs = corners.map((c) => c[1]!);
    const rows = Math.ceil((Math.max(...vs) - Math.min(...vs)) / stepV) + 2;
    const cols = Math.ceil((Math.max(...us) - Math.min(...us)) / stepU) + 2;
    if (rows * cols > MAX_TILES * 3) return null;
    const stamps: Stamp[] = [];
    const r0 = Math.floor(Math.min(...vs) / stepV) - 1;
    const c0 = Math.floor(Math.min(...us) / stepU) - 1;
    for (let r = r0; r <= r0 + rows; r++) {
      const shift = r % 2 === 0 ? 0 : stepU / 2;
      for (let c = c0; c <= c0 + cols; c++) {
        const u = c * stepU + shift;
        const v = r * stepV;
        const cx = w / 2 + u * cos - v * sin;
        const cy = h / 2 + u * sin + v * cos;
        const reach = tw / 2 + cap;
        if (cx < -reach || cx > w + reach || cy < -reach || cy > h + reach) continue;
        stamps.push(originFor(cx, cy));
      }
    }
    if (stamps.length > MAX_TILES) return null;
    return { stamps, shrunk };
  }

  // ---------- Preview ----------

  async function pageBitmap(n: number): Promise<{ canvas: HTMLCanvasElement; scale: number } | null> {
    const hit = bitmaps.get(n);
    if (hit) return hit;
    if (!view || n > view.numPages) return null;
    const page = await view.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = (560 * Math.min(2, window.devicePixelRatio || 1)) / Math.max(base.width, base.height);
    // Transparent, so a watermark placed behind the content can show through.
    const c = await renderPage(page, scale, { background: null, maxPixels: 4_000_000 });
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
    if (!doc || !frames.length) return;
    const n = Math.min(frames.length, Math.max(1, Math.round(Number(previewPage.value)) || 1));
    const frame = frames[n - 1]!;
    const [o, bmp] = await Promise.all([readOptions(), pageBitmap(n).catch(() => null)]);
    if (my !== gen) return;
    if (!bmp) {
      canvas.hidden = true;
      stageEmpty.hidden = false;
      stageEmpty.textContent = 'This page couldn’t be drawn for a preview, but it can still be watermarked.';
      return;
    }
    canvas.width = bmp.canvas.width;
    canvas.height = bmp.canvas.height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    canvas.hidden = false;
    stageEmpty.hidden = true;

    let note = '';
    const drawMark = async () => {
      if (typeof o === 'string') return;
      if (!o.pages.has(n)) {
        note = `Page ${n} isn’t in your page list, so it stays unmarked.`;
        return;
      }
      const font = (await metricFont(o.font))!;
      const placed = layout(o, font, frame.width, frame.height);
      if (!placed) {
        note = 'At this size the text would repeat too many times. Make it larger to tile it.';
        return;
      }
      const s = bmp.scale;
      ctx.save();
      ctx.globalAlpha = o.opacity;
      ctx.fillStyle = colorInput.value;
      ctx.textBaseline = 'alphabetic';
      for (const st of placed.stamps) {
        ctx.save();
        ctx.font = CSS_FONT[o.font].replace('{s}', String(st.size * s));
        const drawn = ctx.measureText(o.text).width || 1;
        ctx.translate(st.x * s, (frame.height - st.y) * s);
        ctx.rotate((-o.angle * Math.PI) / 180);
        ctx.scale((font.widthOfTextAtSize(o.text, st.size) * s) / drawn, 1);
        ctx.fillText(o.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
      const count = placed.stamps.length;
      note =
        `Page ${n}: ${count === 1 ? 'one copy' : `${count} copies`} at ${placed.stamps[0]!.size.toFixed(placed.shrunk ? 1 : 0)} pt` +
        (placed.shrunk ? ', shrunk to fit this page' : '') +
        `, ${Math.round(o.opacity * 100)}% opaque${o.behind ? ', behind the content' : ''}.`;
    };
    if (typeof o !== 'string' && o.behind) {
      await drawMark();
      ctx.drawImage(bmp.canvas, 0, 0);
    } else {
      ctx.drawImage(bmp.canvas, 0, 0);
      await drawMark();
    }
    if (my !== gen) return;
    previewNote.textContent = typeof o === 'string' ? 'Fix the setting above to update the preview.' : note;
  }

  // ---------- State ----------

  let refreshSeq = 0;
  async function refresh(): Promise<void> {
    const seq = ++refreshSeq;
    const loaded = doc !== null;
    const o = await readOptions();
    if (seq !== refreshSeq) return; // a newer refresh is already under way
    optError.textContent = typeof o === 'string' ? o : '';
    textInput.setAttribute('aria-invalid', String(typeof o === 'string' && /text|font/i.test(o)));
    rangeInput.setAttribute('aria-invalid', String(typeof o === 'string' && /page/i.test(o)));
    opacityValue.textContent = `${opacityInput.value}%`;
    runBtn.disabled = busy || !loaded || typeof o === 'string';
    runBtn.textContent = busy ? 'Adding watermark…' : 'Add watermark';
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    previewPage.disabled = !loaded;
    rangeInput.disabled = !loaded;
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
    statMarked.textContent = loaded && typeof o !== 'string' ? String(o.pages.size) : '–';
    if (loaded && !busy && typeof o !== 'string')
      statusEl.textContent = `Ready to mark ${plural(o.pages.size, 'page')} of ${frames.length} with “${o.text}”.`;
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
    stageEmpty.textContent = STAGE_HINT;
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
    void refresh();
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
      void refresh();
      return;
    }
    fileName = file.name || 'document.pdf';
    currentFile = file;
    frames = doc.getPages().map((p) => pageFrame(p));
    statName.textContent = fileName;
    statPages.textContent = String(frames.length);
    previewPage.max = String(frames.length);
    previewPage.value = '1';
    await refresh();
    if (view) void drawPreview();
    else stageEmpty.textContent = 'Previews couldn’t be drawn for this file, but it can still be watermarked.';
  }

  // ---------- Stamping ----------

  /** Move the stream pdf-lib just appended to the front, so the page paints over it. */
  function sendToBack(lib: PdfLib, page: PDFPage): void {
    const contents = page.node.Contents();
    if (!(contents instanceof lib.PDFArray) || contents.size() < 2) return;
    const last = contents.get(contents.size() - 1);
    contents.remove(contents.size() - 1);
    contents.insert(0, last);
  }

  async function run(): Promise<void> {
    if (!doc || !lib || !currentFile || busy) return;
    const o = await readOptions();
    if (typeof o === 'string') return;
    const my = gen;
    busy = true;
    errorEl.textContent = '';
    await refresh();
    try {
      statusEl.textContent = 'Preparing the document…';
      // Stamp a fresh parse of the original so a second run never doubles up.
      const out = await lib.PDFDocument.load(await readBytes(currentFile), {
        updateMetadata: false,
        parseSpeed: lib.ParseSpeeds.Fast,
      });
      const font = await out.embedFont(lib.StandardFonts[o.font]);
      const color = lib.rgb(...o.color);
      const pages = out.getPages();
      let marked = 0;
      let skipped = 0;
      for (let i = 0; i < pages.length; i++) {
        if (!o.pages.has(i + 1)) continue;
        const page = pages[i]!;
        const frame = pageFrame(page);
        const placed = layout(o, font, frame.width, frame.height);
        if (!placed) {
          skipped++;
          continue;
        }
        const rotate = lib.degrees(o.angle + frame.rotation);
        for (const st of placed.stamps) {
          const p = frame.toPdf(st.x, st.y);
          page.drawText(o.text, { x: p.x, y: p.y, size: st.size, font, color, opacity: o.opacity, rotate });
        }
        if (o.behind) sendToBack(lib, page);
        marked++;
        if (i % 10 === 9) {
          statusEl.textContent = `Marking page ${i + 1} of ${pages.length}…`;
          await tick();
          if (my !== gen) return;
        }
      }
      statusEl.textContent = 'Saving…';
      const result = await out.save({ updateFieldAppearances: false, objectsPerTick: 100 });
      if (my !== gen) return;
      const name = withSuffix(fileName, '-watermarked');
      downloadBlob(new Blob([result as BlobPart], { type: 'application/pdf' }), name);
      statusEl.textContent =
        `Saved ${name} (${formatBytes(result.length)}) with “${o.text}” on ${plural(marked, 'page')}.` +
        (skipped ? ` ${plural(skipped, 'page')} too small to tile at this size ${skipped === 1 ? 'was' : 'were'} left unmarked.` : '');
      showToast(`Saved ${name}`);
    } catch {
      if (my !== gen) return;
      errorEl.textContent =
        'Adding the watermark failed. The PDF’s structure may be damaged in a way pdf-lib can’t rewrite; re-saving it from a PDF reader first often helps.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        const keep = statusEl.textContent;
        await refresh();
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
    void refresh();
    if (doc && view) schedulePreview();
  };
  for (const el of [textInput, sizeInput, opacityInput, rangeInput, colorInput]) el.addEventListener('input', onChange);
  for (const el of [...angleInputs, placeSelect, fontSelect, fitInput, behindInput, colorInput])
    el.addEventListener('change', onChange);
  previewPage.addEventListener('input', () => {
    if (doc && view) schedulePreview(60);
  });

  runBtn.addEventListener('click', () => void run());
  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    void refresh();
    dropzone.focus();
  });

  void refresh();
}
