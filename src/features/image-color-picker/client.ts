import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { copyText } from '../../lib/clipboard';
import { showToast } from '../../lib/toast';
import { hexToRgb, rgbToCss, rgbToHex, rgbToHsl, rgbToOklch, type Rgb } from '../../lib/color-math';

const root = document.querySelector<HTMLElement>('[data-tool="image-color-picker"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  /**
   * The sampling canvas is capped at this many pixels (4096 × 4096). Larger
   * images are scaled down to fit, which keeps memory sane and stays inside
   * the canvas area limit of mobile Safari.
   */
  const MAX_WORK_PIXELS = 16_777_216;
  const MAX_ZOOM = 8;
  /** Loupe: an 11 × 11 pixel neighbourhood, each pixel drawn 12 CSS px wide. */
  const LOUPE_N = 11;
  const LOUPE_CELL = 12;
  const LOUPE_CSS = LOUPE_N * LOUPE_CELL;
  const MAX_PICKS = 12;
  /** Longest side of the downscaled copy the palette is computed from. */
  const PALETTE_SIDE = 160;
  /** Clusters covering less of the image than this are not reported. */
  const MIN_SHARE = 0.01;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/svg+xml';

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#pick-dropzone', root)!;
  const fileBar = $('#pick-file-bar', root)!;
  const fileName = $('#pick-file-name', root)!;
  const replaceBtn = $<HTMLButtonElement>('#pick-replace', root)!;
  const pasteBtn = $<HTMLButtonElement>('#pick-paste', root)!;
  const screenBtn = $<HTMLButtonElement>('#pick-screen', root)!;
  const screenNote = $('#pick-screen-note', root)!;
  const loadError = $('#pick-load-error', root)!;
  const stage = $('#pick-stage', root)!;
  const empty = $('#pick-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#pick-canvas', root)!;
  const marker = $('#pick-marker', root)!;
  const loupe = $<HTMLCanvasElement>('#pick-loupe', root)!;
  const hoverDot = $('#pick-hover-dot', root)!;
  const hoverHex = $('#pick-hover-hex', root)!;
  const hoverPos = $('#pick-hover-pos', root)!;
  const swatch = $('#pick-swatch', root)!;
  const outHex = $('#pick-hex', root)!;
  const outRgb = $('#pick-rgb', root)!;
  const outHsl = $('#pick-hsl', root)!;
  const outOklch = $('#pick-oklch', root)!;
  const meta = $('#pick-meta', root)!;
  const linkEl = $('#pick-link', root)!;
  const historyList = $<HTMLUListElement>('#pick-history', root)!;
  const historyEmpty = $('#pick-history-empty', root)!;
  const historyCopy = $<HTMLButtonElement>('#pick-history-copy', root)!;
  const historyClear = $<HTMLButtonElement>('#pick-history-clear', root)!;
  const countSel = $<HTMLSelectElement>('#pick-count', root)!;
  const extractBtn = $<HTMLButtonElement>('#pick-extract', root)!;
  const paletteList = $<HTMLUListElement>('#pick-palette', root)!;
  const paletteCopy = $<HTMLButtonElement>('#pick-palette-copy', root)!;
  const paletteStatus = $('#pick-palette-status', root)!;
  const copyButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('.pick-formats [data-copy-target]')
  );

  let named: Record<string, [string, string]> = {};
  try {
    named = JSON.parse(root.dataset.named ?? '{}');
  } catch {
    named = {};
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Picked {
    rgb: Rgb;
    hex: string;
    alpha: number;
    /** Where it came from, for the readout ("x 12, y 40" or "screen"). */
    where: string;
  }

  /** Full-resolution (or capped) copy that every read samples from. */
  let work: HTMLCanvasElement | null = null;
  let wctx: CanvasRenderingContext2D | null = null;
  let workW = 0;
  let workH = 0;
  let srcW = 0;
  let srcH = 0;
  let baseName = 'image';
  let sx = 1;
  let sy = 1;
  let lastStageWidth = 0;
  /** Keyboard cross-hair, in work-canvas pixels. */
  let cursor: { x: number; y: number } | null = null;
  let picks: Picked[] = [];
  let palette: { rgb: Rgb; hex: string; share: number }[] = [];
  let current: Picked | null = null;

  const hasEyeDropper = 'EyeDropper' in window;
  const canReadClipboard = typeof navigator.clipboard?.read === 'function';

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  interface Decoded {
    image: ImageBitmap | HTMLImageElement;
    width: number;
    height: number;
    release: () => void;
  }

  async function decode(file: Blob): Promise<Decoded> {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
        return {
          image: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          release: () => URL.revokeObjectURL(url),
        };
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
    }
  }

  async function loadFile(file: File | Blob, name: string): Promise<void> {
    loadError.textContent = '';
    if (file.type && !file.type.startsWith('image/')) {
      loadError.textContent = `That file is ${file.type}, not an image. Choose a JPEG, PNG, WebP, GIF, BMP, AVIF or SVG file.`;
      return;
    }
    if (file.size === 0) {
      loadError.textContent = 'That file is empty (0 bytes), so there are no pixels to read.';
      return;
    }
    if (file.size > MAX_BYTES) {
      loadError.textContent = `${formatBytes(file.size)} is over the ${formatBytes(MAX_BYTES)} limit for one image.`;
      return;
    }

    let decoded: Decoded;
    try {
      decoded = await decode(file);
    } catch {
      loadError.textContent =
        'This file could not be read as an image. It may be damaged, or in a format this browser cannot open (HEIC, for example, only opens in Safari).';
      return;
    }
    if (!decoded.width || !decoded.height) {
      decoded.release();
      loadError.textContent = 'This image has no pixel size (common with SVG files that lack width and height), so there is nothing to sample.';
      return;
    }

    const k = Math.min(1, Math.sqrt(MAX_WORK_PIXELS / (decoded.width * decoded.height)));
    const w = Math.max(1, Math.floor(decoded.width * k));
    const h = Math.max(1, Math.floor(decoded.height * k));
    const next = document.createElement('canvas');
    next.width = w;
    next.height = h;
    const nctx = next.getContext('2d', { willReadFrequently: true });
    if (!nctx) {
      decoded.release();
      loadError.textContent = 'The browser could not create a canvas to read this image.';
      return;
    }
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(decoded.image, 0, 0, w, h);
    decoded.release();

    if (work) {
      work.width = 0;
      work.height = 0;
    }
    work = next;
    wctx = nctx;
    workW = w;
    workH = h;
    srcW = decoded.width;
    srcH = decoded.height;
    baseName = name;
    cursor = null;
    palette = [];
    paletteList.replaceChildren();
    paletteCopy.disabled = true;
    paletteStatus.textContent = `Ready. Press Extract palette to find the ${countSel.value} most common colours.`;

    dropzone.hidden = true;
    fileBar.hidden = false;
    empty.hidden = true;
    canvas.hidden = false;
    extractBtn.disabled = false;
    fileName.textContent =
      k < 1
        ? `${name} · ${srcW} × ${srcH} (sampled from a ${w} × ${h} copy)`
        : `${name} · ${srcW} × ${srcH}`;
    drawStage();
  }

  // ---------------------------------------------------------------------------
  // Stage rendering
  // ---------------------------------------------------------------------------

  function drawStage(): void {
    if (!work) return;
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(40, stage.clientWidth - pad * 2);
    const availH = Math.max(160, Math.min(window.innerHeight * 0.65, 720));
    const s = Math.min(availW / workW, availH / workH, MAX_ZOOM);
    const cssW = Math.max(1, Math.round(workW * s));
    const cssH = Math.max(1, Math.round(workH * s));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    sx = cssW / workW;
    sy = cssH / workH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = canvas.width / workW < 2;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(work, 0, 0, canvas.width, canvas.height);
    }
    lastStageWidth = stage.clientWidth;
    hideLoupe();
  }

  function sample(x: number, y: number): { rgb: Rgb; alpha: number } | null {
    if (!wctx) return null;
    const d = wctx.getImageData(x, y, 1, 1).data;
    return { rgb: { r: d[0]!, g: d[1]!, b: d[2]! }, alpha: d[3]! };
  }

  /** Original-image coordinates for a work-canvas pixel (differs if capped). */
  function srcCoords(x: number, y: number): { x: number; y: number } {
    return {
      x: Math.min(srcW - 1, Math.floor(((x + 0.5) * srcW) / workW)),
      y: Math.min(srcH - 1, Math.floor(((y + 0.5) * srcH) / workH)),
    };
  }

  function drawLoupe(x: number, y: number): void {
    if (!work) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(LOUPE_CSS * dpr);
    if (loupe.width !== px) {
      loupe.width = px;
      loupe.height = px;
    }
    const ctx = loupe.getContext('2d');
    if (!ctx) return;
    const half = (LOUPE_N - 1) / 2;
    const cell = px / LOUPE_N;
    ctx.clearRect(0, 0, px, px);
    ctx.imageSmoothingEnabled = false;
    // Out-of-range parts of the source rectangle are clipped by drawImage, so
    // the edges of the image simply show the loupe's background.
    const sx0 = x - half;
    const sy0 = y - half;
    const cx0 = Math.max(0, sx0);
    const cy0 = Math.max(0, sy0);
    const cx1 = Math.min(workW, sx0 + LOUPE_N);
    const cy1 = Math.min(workH, sy0 + LOUPE_N);
    if (cx1 > cx0 && cy1 > cy0) {
      ctx.drawImage(
        work,
        cx0,
        cy0,
        cx1 - cx0,
        cy1 - cy0,
        (cx0 - sx0) * cell,
        (cy0 - sy0) * cell,
        (cx1 - cx0) * cell,
        (cy1 - cy0) * cell
      );
    }
    // Centre pixel: a dark and a light ring so it shows on any colour.
    const c0 = half * cell;
    ctx.lineWidth = Math.max(1, dpr);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeRect(c0 - ctx.lineWidth, c0 - ctx.lineWidth, cell + 2 * ctx.lineWidth, cell + 2 * ctx.lineWidth);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeRect(c0, c0, cell, cell);
  }

  /** Show marker, loupe and the live readout for work pixel (x, y). */
  function inspect(x: number, y: number, touch = false): void {
    if (!work) return;
    const s = sample(x, y);
    if (!s) return;
    const hex = rgbToHex(s.rgb);
    hoverDot.style.background = hex;
    hoverHex.textContent = hex;
    const p = srcCoords(x, y);
    hoverPos.textContent = `x ${p.x}, y ${p.y}${s.alpha < 255 ? ` · alpha ${s.alpha}` : ''}`;

    const left = canvas.offsetLeft + (x + 0.5) * sx;
    const top = canvas.offsetTop + (y + 0.5) * sy;
    marker.style.left = `${left}px`;
    marker.style.top = `${top}px`;
    marker.hidden = false;

    drawLoupe(x, y);
    const gap = 18;
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    let lx = left + gap;
    let ly = touch ? top - LOUPE_CSS - 36 : top + gap;
    if (lx + LOUPE_CSS > W - 4) lx = left - gap - LOUPE_CSS;
    if (ly + LOUPE_CSS > H - 4) ly = top - gap - LOUPE_CSS;
    if (ly < 4) ly = Math.min(H - LOUPE_CSS - 4, top + gap);
    lx = clamp(lx, 4, Math.max(4, W - LOUPE_CSS - 4));
    loupe.style.left = `${lx}px`;
    loupe.style.top = `${ly}px`;
    loupe.hidden = false;
  }

  function hideLoupe(): void {
    loupe.hidden = true;
    marker.hidden = true;
  }

  function pixelAt(clientX: number, clientY: number): { x: number; y: number } {
    const b = canvas.getBoundingClientRect();
    return {
      x: clamp(Math.floor(((clientX - b.left) / b.width) * workW), 0, workW - 1),
      y: clamp(Math.floor(((clientY - b.top) / b.height) * workH), 0, workH - 1),
    };
  }

  // ---------------------------------------------------------------------------
  // Picked colour, history
  // ---------------------------------------------------------------------------

  function show(p: Picked): void {
    current = p;
    swatch.style.background = p.hex;
    swatch.setAttribute('aria-label', `Picked colour ${p.hex}`);
    outHex.textContent = p.hex;
    outRgb.textContent = rgbToCss(p.rgb);
    outHsl.textContent = rgbToHsl(p.rgb);
    outOklch.textContent = rgbToOklch(p.rgb);
    for (const b of copyButtons) b.disabled = false;

    const alphaNote =
      p.alpha < 255
        ? ` Its alpha is ${p.alpha} of 255 (${Math.round((p.alpha / 255) * 100)}% opaque); the values describe the colour without that transparency.`
        : '';
    meta.textContent = `${p.hex} picked ${p.where}.${alphaNote}`;

    const match = named[p.hex];
    linkEl.replaceChildren();
    if (match) {
      const a = document.createElement('a');
      a.href = `/colors/${match[0]}/`;
      a.textContent = `${match[1]} colour page`;
      linkEl.append(`${p.hex} is exactly ${match[1]}. Shades and contrast ratios are on the `, a, '.');
    } else {
      const a = document.createElement('a');
      a.href = '/tools/color-converter/';
      a.textContent = 'colour converter';
      linkEl.append(`For contrast ratios against white and black, paste ${p.hex} into the `, a, '.');
    }
    markCurrent();
  }

  function markCurrent(): void {
    for (const btn of root!.querySelectorAll<HTMLButtonElement>('.pick-chip')) {
      btn.setAttribute('aria-current', String(!!current && btn.dataset.hex === current.hex));
    }
  }

  function chip(hex: string, rgb: Rgb, sub: string | null, onClick: () => void): HTMLLIElement {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pick-chip';
    btn.dataset.hex = hex;
    btn.setAttribute('aria-current', 'false');
    const sw = document.createElement('span');
    sw.className = 'pick-chip-swatch';
    sw.style.background = hex;
    const text = document.createElement('span');
    text.className = 'pick-chip-text';
    const h = document.createElement('span');
    h.textContent = hex;
    text.append(h);
    if (sub) {
      const s = document.createElement('span');
      s.className = 'pick-chip-share';
      s.textContent = sub;
      text.append(s);
    }
    btn.append(sw, text);
    btn.setAttribute('aria-label', `${hex}${sub ? `, ${sub}` : ''}. Show its values.`);
    btn.title = rgbToCss(rgb);
    btn.addEventListener('click', onClick);
    li.append(btn);
    return li;
  }

  function renderHistory(): void {
    historyList.replaceChildren(
      ...picks.map((p) => chip(p.hex, p.rgb, null, () => show(p)))
    );
    historyEmpty.hidden = picks.length > 0;
    historyCopy.disabled = picks.length === 0;
    historyClear.disabled = picks.length === 0;
    markCurrent();
  }

  function keep(p: Picked): void {
    if (picks[0]?.hex !== p.hex) {
      picks = [p, ...picks.filter((q) => q.hex !== p.hex)].slice(0, MAX_PICKS);
    }
    show(p);
    renderHistory();
  }

  function pickAt(x: number, y: number): void {
    const s = sample(x, y);
    if (!s) return;
    const c = srcCoords(x, y);
    keep({ rgb: s.rgb, hex: rgbToHex(s.rgb), alpha: s.alpha, where: `at x ${c.x}, y ${c.y}` });
  }

  // ---------------------------------------------------------------------------
  // Pointer and keyboard on the image
  // ---------------------------------------------------------------------------

  let pressId: number | null = null;

  canvas.addEventListener('pointermove', (e) => {
    if (!work) return;
    if (e.pointerType !== 'mouse' && pressId !== e.pointerId) return;
    const p = pixelAt(e.clientX, e.clientY);
    cursor = p;
    inspect(p.x, p.y, e.pointerType !== 'mouse');
  });

  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hideLoupe();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!work || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pressId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    const p = pixelAt(e.clientX, e.clientY);
    cursor = p;
    inspect(p.x, p.y, e.pointerType !== 'mouse');
    e.preventDefault();
    canvas.focus({ preventScroll: true });
  });

  canvas.addEventListener('pointerup', (e) => {
    if (pressId !== e.pointerId) return;
    pressId = null;
    const p = pixelAt(e.clientX, e.clientY);
    cursor = p;
    pickAt(p.x, p.y);
    if (e.pointerType !== 'mouse') hideLoupe();
  });

  canvas.addEventListener('pointercancel', () => {
    pressId = null;
    hideLoupe();
  });

  canvas.addEventListener('focus', () => {
    if (!work) return;
    cursor ??= { x: Math.floor(workW / 2), y: Math.floor(workH / 2) };
    inspect(cursor.x, cursor.y);
  });

  canvas.addEventListener('blur', () => {
    if (pressId === null) hideLoupe();
  });

  canvas.addEventListener('keydown', (e) => {
    if (!work || e.altKey || e.ctrlKey || e.metaKey) return;
    cursor ??= { x: Math.floor(workW / 2), y: Math.floor(workH / 2) };
    const step = e.shiftKey ? 10 : 1;
    let { x, y } = cursor;
    if (e.key === 'ArrowLeft') x -= step;
    else if (e.key === 'ArrowRight') x += step;
    else if (e.key === 'ArrowUp') y -= step;
    else if (e.key === 'ArrowDown') y += step;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pickAt(cursor.x, cursor.y);
      return;
    } else return;
    e.preventDefault();
    cursor = { x: clamp(x, 0, workW - 1), y: clamp(y, 0, workH - 1) };
    inspect(cursor.x, cursor.y);
  });

  // ---------------------------------------------------------------------------
  // Palette extraction: histogram-seeded k-means in OKLab
  // ---------------------------------------------------------------------------

  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };

  /** sRGB bytes to OKLab (Ottosson), matching the maths in lib/color-math. */
  function oklab(r: number, g: number, b: number): [number, number, number] {
    const lr = lin(r);
    const lg = lin(g);
    const lb = lin(b);
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }

  interface Cluster {
    rgb: Rgb;
    share: number;
  }

  /** Groups closer than this in OKLab look the same as swatches; merge them. */
  const MERGE_DIST = 0.03;

  /**
   * Deterministic palette: the same image always gives the same colours.
   * `lab` holds 3 floats per pixel, `rgb` 3 bytes per pixel.
   */
  /** Hand the main thread back between passes so input stays responsive. */
  const pause = (): Promise<void> => {
    const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (sched?.yield) return sched.yield();
    // A message-channel hop avoids setTimeout's 4 ms clamp on nested calls.
    return new Promise((r) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => r();
      ch.port2.postMessage(0);
    });
  };

  async function cluster(lab: Float32Array, rgb: Uint8Array, n: number, k: number): Promise<Cluster[]> {
    const dist2 = (a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number) =>
      (a[ai]! - b[bi]!) ** 2 + (a[ai + 1]! - b[bi + 1]!) ** 2 + (a[ai + 2]! - b[bi + 2]!) ** 2;

    // 1. Histogram with 32 levels per sRGB channel; each bin keeps its pixel
    //    count and the OKLab mean of its pixels.
    const BINS = 32 * 32 * 32;
    const count = new Uint32Array(BINS);
    const sum = new Float64Array(BINS * 3);
    for (let i = 0; i < n; i++) {
      const key = ((rgb[i * 3]! >> 3) << 10) | ((rgb[i * 3 + 1]! >> 3) << 5) | (rgb[i * 3 + 2]! >> 3);
      count[key]!++;
      sum[key * 3]! += lab[i * 3]!;
      sum[key * 3 + 1]! += lab[i * 3 + 1]!;
      sum[key * 3 + 2]! += lab[i * 3 + 2]!;
    }
    const keys: number[] = [];
    for (let b = 0; b < BINS; b++) if (count[b]) keys.push(b);
    const binMean = new Float64Array(keys.length * 3);
    const binCount = new Float64Array(keys.length);
    keys.forEach((b, j) => {
      const c = count[b]!;
      binCount[j] = c;
      binMean[j * 3] = sum[b * 3]! / c;
      binMean[j * 3 + 1] = sum[b * 3 + 1]! / c;
      binMean[j * 3 + 2] = sum[b * 3 + 2]! / c;
    });

    // 2. Seeds: start from the fullest bin, then repeatedly take the bin that
    //    is both well populated and far from every seed so far (the greedy,
    //    random-free cousin of k-means++). Stop early when nothing is left
    //    that differs from the seeds, so a four-colour image gives four.
    let first = 0;
    for (let j = 1; j < keys.length; j++) if (binCount[j]! > binCount[first]!) first = j;
    const seeds = [first];
    const nearest = new Float64Array(keys.length);
    for (let j = 0; j < keys.length; j++) nearest[j] = dist2(binMean, j * 3, binMean, first * 3);
    while (seeds.length < k) {
      let best = -1;
      let score = 1e-9;
      for (let j = 0; j < keys.length; j++) {
        const sc = binCount[j]! * nearest[j]!;
        if (sc > score) {
          score = sc;
          best = j;
        }
      }
      if (best < 0) break;
      seeds.push(best);
      for (let j = 0; j < keys.length; j++) {
        const d = dist2(binMean, j * 3, binMean, best * 3);
        if (d < nearest[j]!) nearest[j] = d;
      }
    }
    let cents = seeds.map((j) => [binMean[j * 3]!, binMean[j * 3 + 1]!, binMean[j * 3 + 2]!]);

    // 3. k-means (Lloyd's algorithm) over the pixels, at most 20 passes.
    const assign = new Int32Array(n);
    const assignAll = () => {
      const acc = cents.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) {
        let bestC = 0;
        let bestD = Infinity;
        for (let c = 0; c < cents.length; c++) {
          const d = dist2(lab, i * 3, cents[c]!, 0);
          if (d < bestD) {
            bestD = d;
            bestC = c;
          }
        }
        assign[i] = bestC;
        const a = acc[bestC]!;
        a[0]! += lab[i * 3]!;
        a[1]! += lab[i * 3 + 1]!;
        a[2]! += lab[i * 3 + 2]!;
        a[3]! += 1;
      }
      return acc;
    };
    for (let iter = 0; iter < 20; iter++) {
      await pause();
      const acc = assignAll();
      let shift = 0;
      const next: number[][] = [];
      acc.forEach((a, c) => {
        if (!a[3]) return;
        const nc = [a[0]! / a[3], a[1]! / a[3], a[2]! / a[3]];
        shift = Math.max(shift, Math.sqrt(dist2(nc, 0, cents[c]!, 0)));
        next.push(nc);
      });
      const dropped = next.length !== cents.length;
      cents = next;
      if (!dropped && shift < 1e-4) break;
    }

    // 4. Merge groups that would look identical side by side (JPEG noise can
    //    split one flat colour in two), closest pair first.
    await pause();
    const weights = assignAll().map((a) => a[3]!);
    for (;;) {
      let pa = -1;
      let pb = -1;
      let pd = MERGE_DIST * MERGE_DIST;
      for (let a = 0; a < cents.length; a++) {
        for (let b = a + 1; b < cents.length; b++) {
          const d = dist2(cents[a]!, 0, cents[b]!, 0);
          if (d < pd) {
            pd = d;
            pa = a;
            pb = b;
          }
        }
      }
      if (pa < 0) break;
      const wa = weights[pa]!;
      const wb = weights[pb]!;
      const w = wa + wb || 1;
      cents[pa] = cents[pa]!.map((v, d) => (v * wa + cents[pb]![d]! * wb) / w);
      weights[pa] = wa + wb;
      cents.splice(pb, 1);
      weights.splice(pb, 1);
    }

    // 5. Final assignment. Each group is reported as the mean sRGB of its own
    //    pixels, so a flat block of colour comes back exactly as it was drawn.
    assignAll();
    const out = cents.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const o = out[assign[i]!]!;
      o[0]! += rgb[i * 3]!;
      o[1]! += rgb[i * 3 + 1]!;
      o[2]! += rgb[i * 3 + 2]!;
      o[3]! += 1;
    }
    return out
      .filter((a) => a[3]! > 0)
      .map((a) => ({
        rgb: { r: Math.round(a[0]! / a[3]!), g: Math.round(a[1]! / a[3]!), b: Math.round(a[2]! / a[3]!) },
        share: a[3]! / n,
      }))
      .sort((p, q) => q.share - p.share || rgbToHex(p.rgb).localeCompare(rgbToHex(q.rgb)));
  }

  async function extract(): Promise<void> {
    if (!work) return;
    const k = parseInt(countSel.value, 10) || 6;
    const s = Math.min(1, PALETTE_SIDE / Math.max(workW, workH));
    const w = Math.max(1, Math.round(workW * s));
    const h = Math.max(1, Math.round(workH * s));
    const small = document.createElement('canvas');
    small.width = w;
    small.height = h;
    const ctx = small.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      paletteStatus.textContent = 'The browser could not create a canvas for the palette.';
      return;
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(work, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    // Mostly transparent pixels carry no meaningful colour, so skip them.
    const lab = new Float32Array(w * h * 3);
    const rgb = new Uint8Array(w * h * 3);
    let n = 0;
    for (let i = 0; i < w * h; i++) {
      if (data[i * 4 + 3]! < 128) continue;
      const r = data[i * 4]!;
      const g = data[i * 4 + 1]!;
      const b = data[i * 4 + 2]!;
      const o = oklab(r, g, b);
      lab[n * 3] = o[0];
      lab[n * 3 + 1] = o[1];
      lab[n * 3 + 2] = o[2];
      rgb[n * 3] = r;
      rgb[n * 3 + 1] = g;
      rgb[n * 3 + 2] = b;
      n++;
    }
    if (n === 0) {
      palette = [];
      paletteList.replaceChildren();
      paletteCopy.disabled = true;
      paletteStatus.textContent = 'Every pixel in this image is transparent or nearly so, so there is no palette to extract.';
      return;
    }

    const source = work;
    await pause();
    const found = await cluster(lab, rgb, n, k);
    // A different image was opened meanwhile; its own run will report.
    if (work !== source) return;
    const kept = found.filter((c) => c.share >= MIN_SHARE);
    palette = kept.map((c) => ({ rgb: c.rgb, hex: rgbToHex(c.rgb), share: c.share }));
    paletteList.replaceChildren(
      ...palette.map((c) =>
        chip(c.hex, c.rgb, `${(c.share * 100).toFixed(1)}% of image`, () =>
          keep({ rgb: c.rgb, hex: c.hex, alpha: 255, where: `from the extracted palette (${(c.share * 100).toFixed(1)}% of the image)` })
        )
      )
    );
    paletteCopy.disabled = palette.length === 0;
    const skipped = found.length - kept.length;
    let msg = `${palette.length} colour${palette.length === 1 ? '' : 's'} from a ${w} × ${h} copy of the image, largest share first.`;
    if (palette.length < k) {
      msg += ` You asked for ${k}; ${
        skipped > 0
          ? `the rest each covered under 1% of the picture (mostly edge blends), so they are left out`
          : 'the image does not contain that many distinct colours'
      }.`;
    }
    paletteStatus.textContent = msg;
    markCurrent();
  }

  // ---------------------------------------------------------------------------
  // EyeDropper and clipboard
  // ---------------------------------------------------------------------------

  interface EyeDropperResult {
    sRGBHex: string;
  }
  interface EyeDropperCtor {
    new (): { open: (opts?: { signal?: AbortSignal }) => Promise<EyeDropperResult> };
  }

  function parseCssColour(v: string): Rgb | null {
    const t = v.trim();
    if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(t)) return hexToRgb(t);
    const m = t.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
    if (m) return { r: +m[1]!, g: +m[2]!, b: +m[3]! };
    return null;
  }

  if (hasEyeDropper) {
    screenBtn.disabled = false;
    screenNote.textContent =
      'Opens the browser eyedropper: click any pixel on your screen, even outside this window. Press Esc to cancel.';
  } else {
    screenNote.textContent =
      'This browser does not offer the EyeDropper API, so picking outside the page is unavailable here. Chromium-based desktop browsers such as Chrome and Edge support it. Picking from an image you open on this page works everywhere.';
  }

  screenBtn.addEventListener('click', async () => {
    if (!hasEyeDropper) return;
    const Ctor = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper;
    try {
      const res = await new Ctor().open();
      const rgb = parseCssColour(res.sRGBHex);
      if (!rgb) {
        showToast('The eyedropper returned a colour this page could not read.', 'error');
        return;
      }
      keep({ rgb, hex: rgbToHex(rgb), alpha: 255, where: 'from the screen with the eyedropper' });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        meta.textContent = 'Screen pick cancelled.';
        return;
      }
      showToast('The eyedropper could not open. Try again from a click on the button.', 'error');
    }
  });

  if (!canReadClipboard) {
    pasteBtn.disabled = true;
    pasteBtn.title = 'This browser does not let pages read images from the clipboard. Press Ctrl+V (⌘V on a Mac) instead.';
  }

  pasteBtn.addEventListener('click', async () => {
    if (!canReadClipboard) return;
    loadError.textContent = '';
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) {
          const blob = await item.getType(type);
          await loadFile(blob, 'pasted-image');
          return;
        }
      }
      loadError.textContent = 'The clipboard holds no image. Copy an image first, then try again.';
    } catch {
      loadError.textContent =
        'The browser blocked clipboard access. Press Ctrl+V (⌘V on a Mac) anywhere on this page to paste instead.';
    }
  });

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void loadFile(file, file.name && file.name !== 'image.png' ? file.name : 'pasted-image');
        }
        return;
      }
    }
  });

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  wireDropzone(dropzone, (files) => void loadFile(files[0]!, files[0]!.name || 'image'), ACCEPT);
  replaceBtn.addEventListener('click', () => {
    dropzone.querySelector<HTMLInputElement>('input[type="file"]')?.click();
  });

  let extracting = false;
  let rerun = false;

  async function runExtract(): Promise<void> {
    if (!work) return;
    if (extracting) {
      rerun = true;
      return;
    }
    extracting = true;
    extractBtn.disabled = true;
    paletteStatus.textContent = 'Extracting…';
    try {
      // The work is split into short tasks (one k-means pass each), so the
      // status paints first and the page keeps responding throughout.
      await extract();
    } catch {
      paletteStatus.textContent = 'Palette extraction failed for this image.';
    } finally {
      extracting = false;
      extractBtn.disabled = !work;
    }
    if (rerun) {
      rerun = false;
      void runExtract();
    }
  }

  extractBtn.addEventListener('click', () => void runExtract());

  countSel.addEventListener('change', () => {
    if (palette.length || extracting) void runExtract();
  });

  historyCopy.addEventListener('click', () => {
    void copyText(picks.map((p) => p.hex).join('\n'));
  });
  historyClear.addEventListener('click', () => {
    picks = [];
    renderHistory();
  });
  paletteCopy.addEventListener('click', () => {
    void copyText(palette.map((p) => p.hex).join('\n'));
  });

  new ResizeObserver(() => {
    if (!work || stage.clientWidth === lastStageWidth) return;
    drawStage();
  }).observe(stage);

  renderHistory();
}
