import { $ } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="placeholder-image-generator"]');

if (root) {
  const MAX_SIDE = 4000;
  /** Text is measured at this size and scaled; widths are linear in font size. */
  const REF = 100;
  const LINE_HEIGHT = 1.2;
  /** Baseline offset that centres digits and capitals on a point (as SVG dy="0.35em"). */
  const BASELINE_SHIFT = 0.35;
  const MAX_LINES = 12;
  const QUALITY = 0.92;

  const STACKS: Record<string, string> = {
    sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', Times, serif",
    mono: "ui-monospace, Menlo, Consolas, 'Liberation Mono', monospace",
  };
  const EXT: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
  };
  const NAME: Record<string, string> = {
    'image/png': 'PNG',
    'image/jpeg': 'JPEG',
    'image/webp': 'WebP',
    'image/svg+xml': 'SVG',
  };

  const presetSel = $<HTMLSelectElement>('#phi-preset', root)!;
  const inW = $<HTMLInputElement>('#phi-w', root)!;
  const inH = $<HTMLInputElement>('#phi-h', root)!;
  const swapBtn = $<HTMLButtonElement>('#phi-swap', root)!;
  const sizeError = $('#phi-size-error', root)!;
  const textIn = $<HTMLTextAreaElement>('#phi-text', root)!;
  const bgPick = $<HTMLInputElement>('#phi-bg', root)!;
  const bgHex = $<HTMLInputElement>('#phi-bg-hex', root)!;
  const fgPick = $<HTMLInputElement>('#phi-fg', root)!;
  const fgHex = $<HTMLInputElement>('#phi-fg-hex', root)!;
  const fontSel = $<HTMLSelectElement>('#phi-font', root)!;
  const weightSel = $<HTMLSelectElement>('#phi-weight', root)!;
  const sizeIn = $<HTMLInputElement>('#phi-size', root)!;
  const colourError = $('#phi-colour-error', root)!;
  const formatSel = $<HTMLSelectElement>('#phi-format', root)!;
  const copyImgBtn = $<HTMLButtonElement>('#phi-copy-img', root)!;
  const downloadBtn = $<HTMLButtonElement>('#phi-download', root)!;
  const preview = $<HTMLImageElement>('#phi-preview', root)!;
  const statSize = $('#phi-stat-size', root)!;
  const statRatio = $('#phi-stat-ratio', root)!;
  const statBytes = $('#phi-stat-bytes', root)!;
  const statFont = $('#phi-stat-font', root)!;
  const statFontLabel = $('#phi-stat-font-label', root)!;
  const status = $('#phi-status', root)!;
  const codeKind = $<HTMLSelectElement>('#phi-code-kind', root)!;
  const codeOut = $<HTMLTextAreaElement>('#phi-code', root)!;
  const codeHint = $('#phi-code-hint', root)!;

  const canvas = document.createElement('canvas');
  const measureCtx = document.createElement('canvas').getContext('2d');
  const canCopyImage = typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

  interface Settings {
    w: number;
    h: number;
    text: string;
    isDefaultText: boolean;
    bg: string;
    fg: string;
    stack: string;
    weight: string;
    fixedSize: number | null;
    mime: string;
  }

  interface Layout {
    lines: string[];
    size: number;
  }

  let current: { blob: Blob; mime: string; dataUrl: string; s: Settings } | null = null;
  let previewUrl = '';
  let token = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // ---------------------------------------------------------------------------
  // Input parsing
  // ---------------------------------------------------------------------------

  function parseSide(el: HTMLInputElement, label: string): number | string {
    const raw = el.value.trim();
    if (raw === '') return `Enter a ${label} between 1 and ${MAX_SIDE} pixels.`;
    const n = Number(raw);
    if (!Number.isFinite(n) || !Number.isInteger(n)) return `The ${label} must be a whole number of pixels.`;
    if (n < 1 || n > MAX_SIDE) return `The ${label} must be between 1 and ${MAX_SIDE} pixels (you entered ${raw}).`;
    return n;
  }

  /** Accepts "#abc", "abc", "#aabbcc" or "aabbcc"; returns "#aabbcc" or null. */
  function normaliseHex(raw: string): string | null {
    let v = raw.trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(v)) v = v.replace(/./g, (c) => c + c);
    return /^[0-9a-f]{6}$/.test(v) ? `#${v}` : null;
  }

  function readSettings(): Settings | null {
    const w = parseSide(inW, 'width');
    const h = parseSide(inH, 'height');
    const problems = [w, h].filter((v): v is string => typeof v === 'string');
    sizeError.textContent = problems.join(' ');
    inW.setAttribute('aria-invalid', String(typeof w === 'string'));
    inH.setAttribute('aria-invalid', String(typeof h === 'string'));

    const bg = normaliseHex(bgHex.value);
    const fg = normaliseHex(fgHex.value);
    const colourProblems: string[] = [];
    if (!bg) colourProblems.push('Background needs a hex colour such as #d9d6cf or #ccc.');
    if (!fg) colourProblems.push('Text colour needs a hex colour such as #5b574f or #333.');
    colourError.textContent = colourProblems.join(' ');
    bgHex.setAttribute('aria-invalid', String(!bg));
    fgHex.setAttribute('aria-invalid', String(!fg));

    let fixedSize: number | null = null;
    const rawSize = sizeIn.value.trim();
    if (rawSize !== '') {
      const n = Number(rawSize);
      if (Number.isFinite(n) && n >= 1) fixedSize = Math.min(2000, Math.round(n));
    }

    if (typeof w === 'string' || typeof h === 'string' || !bg || !fg) return null;

    const dims = `${w} × ${h}`;
    textIn.placeholder = dims;
    const typed = textIn.value.replace(/\r\n?/g, '\n');
    const isDefaultText = typed.trim() === '';
    return {
      w,
      h,
      text: isDefaultText ? dims : typed,
      isDefaultText,
      bg,
      fg,
      stack: STACKS[fontSel.value] ?? STACKS.sans!,
      weight: weightSel.value === '700' ? '700' : '400',
      fixedSize,
      mime: formatSel.value in EXT ? formatSel.value : 'image/png',
    };
  }

  // ---------------------------------------------------------------------------
  // Text layout
  // ---------------------------------------------------------------------------

  function widthAtRef(s: Settings, text: string): number {
    if (!measureCtx) return text.length * REF * 0.55;
    measureCtx.font = `${s.weight} ${REF}px ${s.stack}`;
    return measureCtx.measureText(text).width;
  }

  /** Greedy word wrap of each paragraph at `limit` (measured at REF px). */
  function wrap(s: Settings, paragraphs: string[], limit: number): string[] {
    const out: string[] = [];
    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) {
        out.push('');
        continue;
      }
      let line = words[0]!;
      for (const word of words.slice(1)) {
        const next = `${line} ${word}`;
        if (widthAtRef(s, next) <= limit) line = next;
        else {
          out.push(line);
          line = word;
        }
      }
      out.push(line);
    }
    return out.slice(0, MAX_LINES);
  }

  /** The largest font size at which `lines` sit comfortably inside the image. */
  function fitSize(s: Settings, lines: string[]): number {
    const n = Math.max(1, lines.length);
    const widest = Math.max(1, ...lines.map((l) => widthAtRef(s, l)));
    const byWidth = (0.75 * s.w * REF) / widest;
    const byHeight = (0.6 * s.h) / (LINE_HEIGHT * n - (LINE_HEIGHT - 1));
    const byArea = 0.15 * Math.sqrt(s.w * s.h);
    return Math.min(byWidth, byHeight, byArea);
  }

  function layout(s: Settings): Layout {
    const paragraphs = s.text.split('\n').map((p) => p.trim());
    while (paragraphs.length > 1 && paragraphs[paragraphs.length - 1] === '') paragraphs.pop();

    if (s.fixedSize) {
      const limit = (0.9 * s.w * REF) / s.fixedSize;
      return { lines: wrap(s, paragraphs, limit), size: s.fixedSize };
    }
    if (s.isDefaultText) {
      const lines = [s.text];
      return { lines, size: Math.max(1, Math.floor(fitSize(s, lines))) };
    }

    // Try wrapping the text into 1 to 4 lines per paragraph and keep
    // whichever arrangement allows the biggest type.
    const widest = Math.max(...paragraphs.map((p) => widthAtRef(s, p)), 1);
    const longestWord = Math.max(
      ...paragraphs.flatMap((p) => p.split(/\s+/).filter(Boolean).map((w) => widthAtRef(s, w))),
      1
    );
    let best: Layout = { lines: wrap(s, paragraphs, Infinity), size: 0 };
    best.size = fitSize(s, best.lines);
    for (let k = 2; k <= 4; k++) {
      const limit = Math.max(longestWord, widest / k) * 1.04;
      const lines = wrap(s, paragraphs, limit);
      const size = fitSize(s, lines);
      if (size > best.size * 1.08) best = { lines, size };
    }
    return { lines: best.lines, size: Math.max(1, Math.floor(best.size)) };
  }

  function baselines(s: Settings, l: Layout): number[] {
    const n = l.lines.length;
    const step = l.size * LINE_HEIGHT;
    return l.lines.map((_, i) => s.h / 2 + (i - (n - 1) / 2) * step + l.size * BASELINE_SHIFT);
  }

  // ---------------------------------------------------------------------------
  // Output
  // ---------------------------------------------------------------------------

  function drawCanvas(s: Settings, l: Layout): void {
    canvas.width = s.w;
    canvas.height = s.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no-canvas');
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, s.w, s.h);
    ctx.fillStyle = s.fg;
    ctx.font = `${s.weight} ${l.size}px ${s.stack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const ys = baselines(s, l);
    l.lines.forEach((line, i) => {
      if (line) ctx.fillText(line, s.w / 2, ys[i]!);
    });
  }

  const xmlEscape = (t: string) =>
    t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const round2 = (n: number) => String(Math.round(n * 100) / 100);

  function buildSvg(s: Settings, l: Layout): string {
    const ys = baselines(s, l);
    const spans = l.lines
      .map((line, i) => (line ? `<tspan x="${round2(s.w / 2)}" y="${round2(ys[i]!)}">${xmlEscape(line)}</tspan>` : ''))
      .join('');
    const weight = s.weight === '700' ? ' font-weight="700"' : '';
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}">` +
      `<rect width="${s.w}" height="${s.h}" fill="${s.bg}"/>` +
      `<text fill="${s.fg}" font-family="${s.stack}" font-size="${l.size}"${weight} text-anchor="middle">${spans}</text>` +
      `</svg>`
    );
  }

  function svgDataUrl(svg: string): string {
    // Percent-encoding keeps SVG shorter than base64; quotes and brackets are
    // escaped too so the URL can sit inside HTML, CSS url() or Markdown.
    return `data:image/svg+xml,${encodeURIComponent(svg)
      .replace(/'/g, '%27')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29')}`;
  }

  function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('read failed'));
      reader.readAsDataURL(blob);
    });
  }

  function canvasBlob(mime: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), mime, QUALITY);
    });
  }

  function gcd(a: number, b: number): number {
    while (b) [a, b] = [b, a % b];
    return a;
  }

  function ratioLabel(w: number, h: number): string {
    const g = gcd(w, h);
    if (w / g <= 50 && h / g <= 50) return `${w / g}:${h / g}`;
    return `${(w / h).toFixed(2)}:1`;
  }

  function luminance(hex: string): number {
    const ch = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
  }

  function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  }

  function updateCode(): void {
    if (!current) {
      codeOut.value = '';
      return;
    }
    const { dataUrl, s } = current;
    const alt = `Placeholder ${s.w} × ${s.h}`;
    switch (codeKind.value) {
      case 'img':
        codeOut.value = `<img src="${dataUrl}" width="${s.w}" height="${s.h}" alt="${alt}">`;
        break;
      case 'css':
        codeOut.value = `background-image: url("${dataUrl}");`;
        break;
      case 'md':
        codeOut.value = `![${alt}](${dataUrl})`;
        break;
      default:
        codeOut.value = dataUrl;
    }
  }

  function setBusy(on: boolean): void {
    downloadBtn.disabled = on || !current;
    copyImgBtn.disabled = on || !current || !canCopyImage;
  }

  async function render(): Promise<void> {
    const my = ++token;
    const s = readSettings();
    if (!s) {
      current = null;
      setBusy(true);
      codeOut.value = '';
      statBytes.textContent = '–';
      status.textContent = 'Fix the highlighted value and the image redraws.';
      return;
    }

    statSize.textContent = `${s.w} × ${s.h}`;
    statRatio.textContent = ratioLabel(s.w, s.h);

    let l: Layout;
    let blob: Blob;
    let dataUrl: string;
    try {
      l = layout(s);
      if (s.mime === 'image/svg+xml') {
        const svg = buildSvg(s, l);
        blob = new Blob([svg], { type: 'image/svg+xml' });
        dataUrl = svgDataUrl(svg);
      } else {
        drawCanvas(s, l);
        blob = await canvasBlob(s.mime);
        if (my !== token) return;
        dataUrl = await blobToDataUrl(blob);
      }
    } catch {
      if (my !== token) return;
      current = null;
      setBusy(true);
      status.textContent = 'This browser could not draw an image that size. Try a smaller width or height.';
      return;
    }
    if (my !== token) return;

    const mime = blob.type || s.mime;
    current = { blob, mime, dataUrl, s };

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(blob);
    preview.src = previewUrl;
    preview.width = s.w;
    preview.height = s.h;
    const shown = s.text.replace(/\n+/g, ' ').trim();
    preview.alt = `Placeholder image, ${s.w} by ${s.h} pixels, reading “${shown}”`;

    statBytes.textContent = formatBytes(blob.size);
    statFont.textContent = `${l.size} px`;
    statFontLabel.textContent = s.fixedSize ? 'Font size (fixed)' : 'Font size (auto)';

    const notes: string[] = [];
    if (mime !== s.mime) {
      notes.push(`This browser has no ${NAME[s.mime]} encoder, so the image is a ${NAME[mime] ?? mime} file instead.`);
    } else {
      notes.push(`${NAME[mime]} ready: ${formatBytes(blob.size)}, and a data URL of ${dataUrl.length.toLocaleString('en-AU')} characters.`);
    }
    const c = contrast(s.bg, s.fg);
    if (c < 3) notes.push(`Text contrast is only ${c.toFixed(1)}:1, so the label may be hard to read.`);
    if (s.fixedSize && l.lines.some((line) => widthAtRef(s, line) * (s.fixedSize! / REF) > s.w)) {
      notes.push('At this font size the text runs past the edges; clear the font size to auto-fit.');
    } else if (l.size * LINE_HEIGHT * l.lines.length > s.h * 1.05) {
      notes.push('The text is taller than the image, so some lines are cut off.');
    }
    status.textContent = notes.join(' ');

    codeHint.textContent =
      dataUrl.length > 100_000
        ? `This data URL is ${formatBytes(dataUrl.length)} of text. Past a few kilobytes it bloats every page or stylesheet it sits in; download the file instead.`
        : 'A data URL carries the whole file inside the text, so it works with no image hosting at all.';
    updateCode();
    setBusy(false);
  }

  function schedule(delay = 150): void {
    clearTimeout(timer);
    timer = setTimeout(() => void render(), delay);
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  function syncPreset(): void {
    const key = `${inW.value.trim()}x${inH.value.trim()}`;
    const match = Array.from(presetSel.options).find((o) => o.value === key);
    presetSel.value = match ? key : 'custom';
  }

  presetSel.addEventListener('change', () => {
    const m = /^(\d+)x(\d+)$/.exec(presetSel.value);
    if (!m) return;
    inW.value = m[1]!;
    inH.value = m[2]!;
    schedule(0);
  });

  for (const el of [inW, inH]) {
    el.addEventListener('input', () => {
      syncPreset();
      schedule();
    });
  }

  swapBtn.addEventListener('click', () => {
    [inW.value, inH.value] = [inH.value, inW.value];
    syncPreset();
    schedule(0);
  });

  function wireColour(pick: HTMLInputElement, hex: HTMLInputElement): void {
    pick.addEventListener('input', () => {
      hex.value = pick.value;
      schedule();
    });
    hex.addEventListener('input', () => {
      const v = normaliseHex(hex.value);
      if (v) pick.value = v;
      schedule();
    });
    hex.addEventListener('blur', () => {
      const v = normaliseHex(hex.value);
      if (v) hex.value = v;
    });
  }
  wireColour(bgPick, bgHex);
  wireColour(fgPick, fgHex);

  for (const el of [textIn, sizeIn]) el.addEventListener('input', () => schedule());
  for (const el of [fontSel, weightSel, formatSel]) el.addEventListener('change', () => schedule(0));
  codeKind.addEventListener('change', updateCode);

  downloadBtn.addEventListener('click', () => {
    if (!current) return;
    const ext = EXT[current.mime] ?? 'png';
    downloadBlob(current.blob, `placeholder-${current.s.w}x${current.s.h}.${ext}`);
  });

  copyImgBtn.addEventListener('click', () => {
    if (!current || !canCopyImage) return;
    // Clipboards reliably accept PNG only, so other formats are re-encoded.
    const s = current.s;
    const png: Promise<Blob> =
      current.mime === 'image/png'
        ? Promise.resolve(current.blob)
        : (() => {
            drawCanvas(s, layout(s));
            return canvasBlob('image/png');
          })();
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': png })])
      .then(() => showToast('Image copied as PNG'))
      .catch(() => showToast('This browser blocked copying the image. Use Download instead.', 'error'));
  });

  if (!canCopyImage) copyImgBtn.title = 'This browser cannot put images on the clipboard';

  // Re-measure once web fonts settle (system stacks rarely change, but be safe).
  void render();
  document.fonts?.ready.then(() => schedule(0)).catch(() => {});
}
