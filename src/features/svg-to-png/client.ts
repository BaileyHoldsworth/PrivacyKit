import { $, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';
import type { DOMPurify as Purifier } from 'dompurify';

const root = document.querySelector<HTMLElement>('[data-tool="svg-to-png"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_TEXT = 10 * 1024 * 1024;
  /** Mainstream browsers refuse canvases wider or taller than this. */
  const MAX_SIDE = 16384;
  /** Past roughly this many pixels, phones and some desktops fail to encode. */
  const MAX_AREA = 100_000_000;
  /** Size used by browsers for an SVG that states no size at all. */
  const DEFAULT_W = 300;
  const DEFAULT_H = 150;
  const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  const LABEL: Record<string, string> = { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP' };
  const GENERIC_FONTS = new Set([
    'serif',
    'sans-serif',
    'monospace',
    'cursive',
    'fantasy',
    'system-ui',
    'ui-serif',
    'ui-sans-serif',
    'ui-monospace',
    'ui-rounded',
    'math',
    'emoji',
    'fangsong',
    'inherit',
    'initial',
    'unset',
    'revert',
  ]);
  /** CSS absolute units in CSS pixels. */
  const UNITS: Record<string, number> = {
    '': 1,
    px: 1,
    pt: 4 / 3,
    pc: 16,
    in: 96,
    cm: 96 / 2.54,
    mm: 96 / 25.4,
    q: 96 / 101.6,
    em: 16,
    rem: 16,
    ex: 8,
  };

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#s2p-dropzone', root)!;
  const loadError = $('#s2p-load-error', root)!;
  const input = $<HTMLTextAreaElement>('#s2p-input', root)!;
  const clearBtn = $<HTMLButtonElement>('#s2p-clear', root)!;
  const modeSel = $<HTMLSelectElement>('#s2p-mode', root)!;
  const scaleGroup = $('#s2p-scale-group', root)!;
  const scaleInput = $<HTMLInputElement>('#s2p-scale', root)!;
  const scaleValue = $('#s2p-scale-value', root)!;
  const widthGroup = $('#s2p-width-group', root)!;
  const widthInput = $<HTMLInputElement>('#s2p-width', root)!;
  const heightGroup = $('#s2p-height-group', root)!;
  const heightInput = $<HTMLInputElement>('#s2p-height', root)!;
  const stretchRow = $('#s2p-stretch-row', root)!;
  const stretch = $<HTMLInputElement>('#s2p-stretch', root)!;
  const formatSel = $<HTMLSelectElement>('#s2p-format', root)!;
  const bgModeSel = $<HTMLSelectElement>('#s2p-bg-mode', root)!;
  const bgInput = $<HTMLInputElement>('#s2p-bg', root)!;
  const quality = $<HTMLInputElement>('#s2p-quality', root)!;
  const qualityValue = $('#s2p-quality-value', root)!;
  const stage = $('#s2p-stage', root)!;
  const empty = $('#s2p-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#s2p-canvas', root)!;
  const srcSize = $('#s2p-src-size', root)!;
  const outSize = $('#s2p-out-size', root)!;
  const bytesEl = $('#s2p-bytes', root)!;
  const warnBox = $('#s2p-warnings', root)!;
  const warnList = $<HTMLUListElement>('#s2p-warning-list', root)!;
  const downloadBtn = $<HTMLButtonElement>('#s2p-download', root)!;
  const copyBtn = $<HTMLButtonElement>('#s2p-copy', root)!;
  const status = $('#s2p-status', root)!;
  const errorEl = $('#s2p-error', root)!;

  const canCopyImage =
    typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Prepared {
    /** Sanitised root element, ready to be resized and serialised. */
    svg: SVGSVGElement;
    /** Intrinsic size in CSS pixels. */
    w: number;
    h: number;
    /** viewBox to use, as "minX minY width height". */
    viewBox: string;
    warnings: string[];
    sized: boolean;
  }

  let prepared: Prepared | null = null;
  let baseName = 'image';
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let purifier: Purifier | null = null;
  let busy = false;

  // ---------------------------------------------------------------------------
  // Sanitising
  // ---------------------------------------------------------------------------

  async function loadPurifier(): Promise<Purifier> {
    if (purifier) return purifier;
    const mod = await import('dompurify');
    const p = mod.default;
    // <use> is outside DOMPurify's SVG profile, but icon sets rely on it.
    // Only same-document references (#id) are kept, which cannot load
    // anything from elsewhere.
    p.addHook('uponSanitizeAttribute', (node, data) => {
      if (node.nodeName.toLowerCase() !== 'use') return;
      if ((data.attrName === 'href' || data.attrName === 'xlink:href') && !data.attrValue.trim().startsWith('#')) {
        data.keepAttr = false;
      }
    });
    purifier = p;
    return p;
  }

  /** Parse a CSS length such as "210mm" or "64" into CSS pixels. */
  function length(v: string | null): number | null {
    if (!v) return null;
    const m = /^\s*([+]?\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(v);
    if (!m) return null;
    const unit = m[2]!.toLowerCase();
    const k = UNITS[unit];
    if (k === undefined) return null;
    const n = parseFloat(m[1]!) * k;
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function cssUrls(css: string): string[] {
    const out: string[] = [];
    const re = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(css))) out.push(m[2]!.trim());
    const imp = /@import\s+(['"])(.*?)\1/gi;
    while ((m = imp.exec(css))) out.push(m[2]!.trim());
    return out;
  }

  const isLocalRef = (u: string) => u === '' || u.startsWith('#') || /^data:/i.test(u);

  function short(u: string): string {
    return u.length > 70 ? `${u.slice(0, 67)}…` : u;
  }

  function fontFamilies(value: string): string[] {
    return value
      .split(',')
      .map((f) => f.trim().replace(/^['"]|['"]$/g, '').trim())
      .filter(Boolean);
  }

  /** Find references the browser will refuse to load inside an SVG image. */
  function inspect(svg: SVGSVGElement): string[] {
    const warnings: string[] = [];
    const external = new Set<string>();
    for (const el of Array.from(svg.querySelectorAll('image, feImage, use, pattern, filter, linearGradient, radialGradient, textPath'))) {
      const href = el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '';
      if (!isLocalRef(href.trim())) external.add(href.trim());
    }
    let css = '';
    for (const st of Array.from(svg.querySelectorAll('style'))) css += `${st.textContent ?? ''}\n`;
    const styled = Array.from(svg.querySelectorAll('[style]'));
    for (const el of styled) css += `${el.getAttribute('style') ?? ''}\n`;
    for (const el of Array.from(svg.querySelectorAll('[fill], [stroke], [filter], [clip-path], [mask]'))) {
      for (const a of ['fill', 'stroke', 'filter', 'clip-path', 'mask']) {
        const v = el.getAttribute(a);
        if (v && /url\(/i.test(v)) css += `${a}: ${v};\n`;
      }
    }
    const fontFaceBlocks = css.match(/@font-face\s*{[^}]*}/gi) ?? [];
    const webFonts = new Set<string>();
    const embeddedFonts = new Set<string>();
    for (const block of fontFaceBlocks) {
      const fam = /font-family\s*:\s*([^;]+)/i.exec(block)?.[1];
      const urls = cssUrls(block);
      const name = fam ? fontFamilies(fam)[0] ?? 'a web font' : 'a web font';
      if (urls.length && urls.every((u) => /^data:/i.test(u))) embeddedFonts.add(name.toLowerCase());
      else webFonts.add(name);
    }
    const cssWithoutFontFaces = css.replace(/@font-face\s*{[^}]*}/gi, '');
    for (const u of cssUrls(cssWithoutFontFaces)) if (!isLocalRef(u)) external.add(u);

    if (external.size) {
      const list = Array.from(external).slice(0, 3).map(short).join(', ');
      warnings.push(
        `${external.size} external file${external.size === 1 ? ' is' : 's are'} referenced (${list}${external.size > 3 ? ', …' : ''}). A browser never fetches outside files while drawing an SVG as an image, so ${external.size === 1 ? 'it' : 'they'} will be missing from the result. Embed images as data: URIs in your editor first.`
      );
    }
    if (webFonts.size) {
      warnings.push(
        `The SVG loads ${Array.from(webFonts).join(', ')} with @font-face from a URL. That download is blocked here, so text falls back to another font. Convert text to outlines (paths) in your editor, or embed the font as a data: URI.`
      );
    }

    // Named fonts that are neither generic nor embedded only work when they
    // happen to be installed on this device.
    const named = new Set<string>();
    const families: string[] = [];
    for (const el of Array.from(svg.querySelectorAll('[font-family]'))) families.push(el.getAttribute('font-family') ?? '');
    const famRe = /font-family\s*:\s*([^;}]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = famRe.exec(cssWithoutFontFaces))) families.push(m[1]!);
    const fontRe = /(?:^|[;{\s])font\s*:\s*[^;}]*?\d[\w.%]*(?:\/[\w.%]+)?\s+([^;}]+)/gi;
    while ((m = fontRe.exec(cssWithoutFontFaces))) families.push(m[1]!);
    for (const value of families) {
      for (const f of fontFamilies(value)) {
        const lower = f.toLowerCase();
        if (GENERIC_FONTS.has(lower) || embeddedFonts.has(lower) || webFonts.has(f)) continue;
        named.add(f);
      }
    }
    const hasText = !!svg.querySelector('text');
    if (hasText && named.size) {
      const names = Array.from(named).slice(0, 4).join(', ');
      warnings.push(
        `Text uses ${names}. Each font is drawn only if it is installed on this device; if not, the browser substitutes one. For an exact match, convert the text to outlines before exporting.`
      );
    }
    return warnings;
  }

  async function prepare(markup: string): Promise<Prepared | string> {
    const trimmed = markup.trim();
    if (!trimmed) return 'empty';
    if (trimmed.length > MAX_TEXT) return `That markup is ${formatBytes(trimmed.length)}, over the ${formatBytes(MAX_TEXT)} limit.`;
    if (!/<svg[\s>]/i.test(trimmed)) return 'No <svg> element was found. Paste markup that starts with <svg (an XML declaration before it is fine).';

    const purify = await loadPurifier();
    const frag = purify.sanitize(trimmed, {
      USE_PROFILES: { svg: true, svgFilters: true },
      ADD_TAGS: ['use'],
      RETURN_DOM_FRAGMENT: true,
    });
    const removed = purify.removed.slice();
    const svg = frag.querySelector('svg') as SVGSVGElement | null;
    if (!svg) return 'Nothing drawable was left after cleaning. Check that the markup is an SVG image rather than HTML.';

    const warnings: string[] = [];
    // Report what the sanitiser dropped, ignoring wrapper nodes it always
    // discards (the document's html/body and comments).
    const dropped = new Set<string>();
    for (const r of removed) {
      if ('attribute' in r && r.attribute) dropped.add(`${r.attribute.name} attribute`);
      else if ('element' in r && r.element instanceof Element) {
        const n = r.element.nodeName.toLowerCase();
        if (!['html', 'head', 'body', 'metadata'].includes(n) && !n.includes(':')) dropped.add(`<${r.element.nodeName}>`);
      }
    }
    if (dropped.size) {
      const items = Array.from(dropped);
      warnings.push(
        `Removed for safety: ${items.slice(0, 6).join(', ')}${items.length > 6 ? ` and ${items.length - 6} more` : ''}. Scripts, event handlers and embedded HTML never belong in an exported picture.`
      );
    }

    const vbAttr = svg.getAttribute('viewBox');
    const vb = vbAttr
      ?.trim()
      .split(/[\s,]+/)
      .map(Number);
    const hasVb = !!vb && vb.length === 4 && vb.every(Number.isFinite) && vb[2]! > 0 && vb[3]! > 0;
    let w = length(svg.getAttribute('width'));
    let h = length(svg.getAttribute('height'));
    let sized = true;
    if (w && !h) h = hasVb ? (w * vb![3]!) / vb![2]! : DEFAULT_H;
    else if (h && !w) w = hasVb ? (h * vb![2]!) / vb![3]! : DEFAULT_W;
    else if (!w && !h) {
      if (hasVb) {
        w = vb![2]!;
        h = vb![3]!;
      } else {
        w = DEFAULT_W;
        h = DEFAULT_H;
        sized = false;
      }
    }
    const viewBox = hasVb ? vb!.join(' ') : `0 0 ${w} ${h}`;
    warnings.push(...inspect(svg));
    // Outside bitmaps cannot load in an SVG image, and some browsers paint a
    // broken-image icon in their place, so drop them from the drawing.
    for (const el of Array.from(svg.querySelectorAll('image, feImage'))) {
      const href = (el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '').trim();
      if (isLocalRef(href)) continue;
      if (el.nodeName.toLowerCase() === 'image') el.remove();
      else {
        el.removeAttribute('href');
        el.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
      }
    }
    if (!sized) {
      warnings.push(
        `The SVG has no width, height or viewBox, so it is treated as ${DEFAULT_W} × ${DEFAULT_H}, the size browsers assume. Anything drawn outside that area is cut off.`
      );
    }
    return { svg, w: w!, h: h!, viewBox, warnings, sized };
  }

  // ---------------------------------------------------------------------------
  // Size and rendering
  // ---------------------------------------------------------------------------

  function readInt(el: HTMLInputElement): number | null {
    const v = Number(el.value);
    if (el.value.trim() === '' || !Number.isFinite(v) || v < 1) return null;
    return Math.round(v);
  }

  /** Target pixel size, or an error message. */
  function target(p: Prepared): { w: number; h: number } | string {
    const mode = modeSel.value;
    let w: number;
    let h: number;
    if (mode === 'scale') {
      const k = parseFloat(scaleInput.value) || 1;
      w = Math.max(1, Math.round(p.w * k));
      h = Math.max(1, Math.round(p.h * k));
    } else if (mode === 'width') {
      const tw = readInt(widthInput);
      if (!tw) return 'Enter a width of at least 1 pixel.';
      w = tw;
      h = Math.max(1, Math.round((tw * p.h) / p.w));
    } else if (mode === 'height') {
      const th = readInt(heightInput);
      if (!th) return 'Enter a height of at least 1 pixel.';
      h = th;
      w = Math.max(1, Math.round((th * p.w) / p.h));
    } else {
      const tw = readInt(widthInput);
      const th = readInt(heightInput);
      if (!tw || !th) return 'Enter both a width and a height of at least 1 pixel.';
      w = tw;
      h = th;
    }
    if (w > MAX_SIDE || h > MAX_SIDE) return `${w} × ${h} is past the ${MAX_SIDE} px per side that browsers allow on a canvas. Choose a smaller size.`;
    if (w * h > MAX_AREA) return `${w} × ${h} is ${((w * h) / 1e6).toFixed(0)} megapixels, more than the ${MAX_AREA / 1e6} megapixel ceiling used here. Choose a smaller size.`;
    return { w, h };
  }

  /** Serialise the sanitised SVG sized to w x h and decode it as an image. */
  async function toImage(p: Prepared, w: number, h: number): Promise<HTMLImageElement> {
    const svg = p.svg.cloneNode(true) as SVGSVGElement;
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));
    svg.setAttribute('viewBox', p.viewBox);
    if (modeSel.value === 'box' && stretch.checked) svg.setAttribute('preserveAspectRatio', 'none');
    const text = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function fill(): string | null {
    if (bgModeSel.value === 'colour') return bgInput.value || '#ffffff';
    return formatSel.value === 'image/jpeg' ? bgInput.value || '#ffffff' : null;
  }

  function paintTo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number): void {
    ctx.clearRect(0, 0, w, h);
    const f = fill();
    if (f) {
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
  }

  function showWarnings(list: string[]): void {
    warnList.replaceChildren(
      ...list.map((t) => {
        const li = document.createElement('li');
        li.textContent = t;
        return li;
      })
    );
    warnBox.hidden = list.length === 0;
  }

  function clearOutput(): void {
    canvas.hidden = true;
    empty.hidden = false;
    srcSize.textContent = '–';
    outSize.textContent = '–';
    downloadBtn.disabled = true;
    copyBtn.disabled = true;
  }

  async function update(): Promise<void> {
    const id = ++runId;
    errorEl.textContent = '';
    let result: Prepared | string;
    try {
      result = await prepare(input.value);
    } catch {
      result = 'The markup could not be read.';
    }
    if (id !== runId) return;
    if (typeof result === 'string') {
      prepared = null;
      clearOutput();
      showWarnings([]);
      if (result === 'empty') {
        empty.textContent = 'Paste SVG markup above or open an .svg file to see the converted image here.';
        status.textContent = '';
      } else {
        empty.textContent = 'Nothing to preview yet.';
        errorEl.textContent = result;
        status.textContent = '';
      }
      return;
    }
    prepared = result;
    showWarnings(result.warnings);
    srcSize.textContent = `${+result.w.toFixed(2)} × ${+result.h.toFixed(2)}`;
    const t = target(result);
    if (typeof t === 'string') {
      clearOutput();
      srcSize.textContent = `${+result.w.toFixed(2)} × ${+result.h.toFixed(2)}`;
      errorEl.textContent = t;
      return;
    }
    outSize.textContent = `${t.w} × ${t.h}`;

    // The preview is drawn at screen size, not at the full output size; the
    // vector is re-rendered at full size only when saving.
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(60, stage.clientWidth - pad * 2);
    const availH = 420;
    const k = Math.min(availW / t.w, availH / t.h, 1);
    const cssW = Math.max(1, Math.round(t.w * k));
    const cssH = Math.max(1, Math.round(t.h * k));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(cssW * dpr));
    const ph = Math.max(1, Math.round(cssH * dpr));
    let img: HTMLImageElement;
    try {
      img = await toImage(result, pw, ph);
    } catch {
      if (id !== runId) return;
      clearOutput();
      errorEl.textContent = 'The browser could not draw this SVG. It may be malformed, or rely only on features that were removed for safety.';
      return;
    }
    if (id !== runId) return;
    canvas.width = pw;
    canvas.height = ph;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    paintTo(ctx, img, pw, ph);
    canvas.hidden = false;
    empty.hidden = true;
    canvas.setAttribute('aria-label', `Preview of the converted image, ${t.w} by ${t.h} pixels`);
    downloadBtn.disabled = busy;
    copyBtn.disabled = busy || !canCopyImage;
    status.textContent = `Ready to save a ${t.w} × ${t.h} ${LABEL[formatSel.value]}.${canCopyImage ? '' : ' This browser cannot put images on the clipboard, so use Download.'}`;
  }

  function schedule(delay = 150): void {
    clearTimeout(timer);
    timer = setTimeout(() => void update(), delay);
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  async function encode(mime: string): Promise<{ blob: Blob; w: number; h: number }> {
    if (!prepared) throw new Error('There is no SVG to convert yet.');
    const t = target(prepared);
    if (typeof t === 'string') throw new Error(t);
    const img = await toImage(prepared, t.w, t.h);
    const out = document.createElement('canvas');
    out.width = t.w;
    out.height = t.h;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('The browser could not create a canvas this large.');
    paintTo(ctx, img, t.w, t.h);
    const q = mime === 'image/png' ? undefined : parseFloat(quality.value);
    let blob: Blob | null;
    try {
      blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, mime, q));
    } catch {
      throw new Error('This browser blocked reading the drawn SVG back from the canvas, so it cannot be saved here. Try Chrome, Edge or Firefox.');
    } finally {
      out.width = 0;
      out.height = 0;
    }
    if (!blob || blob.size === 0) throw new Error('The browser could not encode an image this large. Choose a smaller size.');
    return { blob, w: t.w, h: t.h };
  }

  function setBusy(on: boolean): void {
    busy = on;
    downloadBtn.disabled = on || !prepared;
    copyBtn.disabled = on || !prepared || !canCopyImage;
  }

  downloadBtn.addEventListener('click', async () => {
    if (!prepared || busy) return;
    setBusy(true);
    errorEl.textContent = '';
    const wanted = formatSel.value;
    status.textContent = 'Rendering…';
    try {
      const { blob, w, h } = await encode(wanted);
      const actual = EXT[blob.type] ? blob.type : 'image/png';
      const name = `${baseName}-${w}x${h}.${EXT[actual]}`;
      downloadBlob(blob, name);
      bytesEl.textContent = formatBytes(blob.size);
      status.textContent = `Saved ${name} (${formatBytes(blob.size)}).${
        actual !== wanted ? ` This browser cannot write ${LABEL[wanted]}, so it was saved as PNG.` : ''
      }`;
    } catch (err) {
      status.textContent = '';
      errorEl.textContent = err instanceof Error ? err.message : 'Saving failed.';
    } finally {
      setBusy(false);
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!prepared || !canCopyImage || busy) return;
    errorEl.textContent = '';
    try {
      // Passing the promise keeps Safari's user-gesture window open.
      const item = new ClipboardItem({ 'image/png': encode('image/png').then((r) => r.blob) });
      await navigator.clipboard.write([item]);
      status.textContent = 'Copied as a PNG. Clipboards carry PNG images whatever format is selected.';
      showToast('Image copied');
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      errorEl.textContent = `The browser refused to copy the image${msg ? ` (${msg})` : ''}. Use Download instead.`;
    }
  });

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------

  async function readFile(file: File): Promise<void> {
    loadError.textContent = '';
    const looksSvg = /\.svgz?$/i.test(file.name) || file.type === 'image/svg+xml';
    if (!looksSvg) {
      loadError.textContent = `${file.name || 'That file'} is not an SVG. For raster images such as PNG or JPEG, use the image converter instead.`;
      return;
    }
    if (file.size === 0) {
      loadError.textContent = `${file.name} is empty (0 bytes).`;
      return;
    }
    if (file.size > MAX_TEXT) {
      loadError.textContent = `${file.name} is ${formatBytes(file.size)}, over the ${formatBytes(MAX_TEXT)} limit.`;
      return;
    }
    let bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      try {
        const { gunzipSync } = await import('fflate');
        bytes = gunzipSync(bytes);
      } catch {
        loadError.textContent = `${file.name} looks gzip-compressed (.svgz) but could not be unpacked.`;
        return;
      }
      if (bytes.length > MAX_TEXT) {
        loadError.textContent = `${file.name} unpacks to ${formatBytes(bytes.length)}, over the ${formatBytes(MAX_TEXT)} limit.`;
        return;
      }
    }
    input.value = new TextDecoder().decode(bytes);
    baseName = file.name.replace(/\.svgz?$/i, '') || 'image';
    void update();
  }

  wireDropzone(dropzone, (files) => void readFile(files[0]!), '.svg,.svgz,image/svg+xml');

  input.addEventListener('input', () => {
    schedule(200);
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    baseName = 'image';
    loadError.textContent = '';
    bytesEl.textContent = '–';
    void update();
    input.focus();
  });

  function syncMode(): void {
    const m = modeSel.value;
    scaleGroup.hidden = m !== 'scale';
    widthGroup.hidden = !(m === 'width' || m === 'box');
    heightGroup.hidden = !(m === 'height' || m === 'box');
    stretchRow.hidden = m !== 'box';
    // Seed the fields from the current drawing so switching modes is gentle.
    if (prepared && m !== 'scale') {
      const k = parseFloat(scaleInput.value) || 1;
      if (m !== 'height' && !readInt(widthInput)) widthInput.value = String(Math.round(prepared.w * k));
      if (m !== 'width' && !readInt(heightInput)) heightInput.value = String(Math.round(prepared.h * k));
    }
  }

  function syncFormat(): void {
    const mime = formatSel.value;
    quality.disabled = mime === 'image/png';
    bgInput.disabled = bgModeSel.value !== 'colour' && mime !== 'image/jpeg';
    downloadBtn.textContent = `Download ${LABEL[mime]}`;
  }

  modeSel.addEventListener('change', () => {
    if (prepared) {
      // Carry the current output size into the newly shown fields.
      const t = target(prepared);
      if (typeof t !== 'string') {
        widthInput.value = String(t.w);
        heightInput.value = String(t.h);
      }
    }
    syncMode();
    schedule(0);
  });
  scaleInput.addEventListener('input', () => {
    scaleValue.textContent = `${parseFloat(scaleInput.value)}×`;
    schedule();
  });
  for (const el of [widthInput, heightInput]) el.addEventListener('input', () => schedule(250));
  stretch.addEventListener('change', () => schedule(0));
  formatSel.addEventListener('change', () => {
    syncFormat();
    schedule(0);
  });
  bgModeSel.addEventListener('change', () => {
    syncFormat();
    schedule(0);
  });
  bgInput.addEventListener('input', () => schedule(60));
  quality.addEventListener('input', () => {
    qualityValue.textContent = parseFloat(quality.value).toFixed(2);
  });

  let lastWidth = 0;
  new ResizeObserver(() => {
    const w = stage.clientWidth;
    if (w === lastWidth) return;
    lastWidth = w;
    if (prepared) schedule(100);
  }).observe(stage);

  syncMode();
  syncFormat();
  void update();
}
