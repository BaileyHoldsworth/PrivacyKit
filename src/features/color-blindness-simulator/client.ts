import { $, $$, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';

/*
 * Colour vision deficiency simulation after Machado, Oliveira & Fernandes
 * (2009), "A Physiologically-based Model for Simulation of Color Vision
 * Deficiency", IEEE TVCG 15(6). Each matrix maps linear-light sRGB to the
 * linear-light sRGB a viewer with that deficiency would confuse it with.
 * Table rows are severities 0.1 to 1.0 (0.0 is the identity), row-major 3x3.
 */

export type Kind = 'protan' | 'deutan' | 'tritan' | 'achroma';

const MACHADO: Record<'protan' | 'deutan' | 'tritan', number[][]> = {
  protan: [
    [0.856167, 0.182038, -0.038205, 0.029342, 0.955115, 0.015544, -0.00288, -0.001563, 1.004443],
    [0.734766, 0.334872, -0.069637, 0.05184, 0.919198, 0.028963, -0.004928, -0.004209, 1.009137],
    [0.630323, 0.465641, -0.095964, 0.069181, 0.890046, 0.040773, -0.006308, -0.007724, 1.014032],
    [0.539009, 0.579343, -0.118352, 0.082546, 0.866121, 0.051332, -0.007136, -0.011959, 1.019095],
    [0.458064, 0.679578, -0.137642, 0.092785, 0.846313, 0.060902, -0.007494, -0.016807, 1.024301],
    [0.38545, 0.769005, -0.154455, 0.100526, 0.829802, 0.069673, -0.007442, -0.02219, 1.029632],
    [0.319627, 0.849633, -0.169261, 0.106241, 0.815969, 0.07779, -0.007025, -0.028051, 1.035076],
    [0.259411, 0.923008, -0.18242, 0.110296, 0.80434, 0.085364, -0.006276, -0.034346, 1.040622],
    [0.203876, 0.990338, -0.194214, 0.112975, 0.794542, 0.092483, -0.005222, -0.041043, 1.046265],
    [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.866435, 0.177704, -0.044139, 0.049567, 0.939063, 0.01137, -0.003453, 0.007233, 0.99622],
    [0.760729, 0.319078, -0.079807, 0.090568, 0.889315, 0.020117, -0.006027, 0.013325, 0.992702],
    [0.675425, 0.43385, -0.109275, 0.125303, 0.847755, 0.026942, -0.00795, 0.018572, 0.989378],
    [0.605511, 0.52856, -0.134071, 0.155318, 0.812366, 0.032316, -0.009376, 0.023176, 0.9862],
    [0.547494, 0.607765, -0.155259, 0.181692, 0.781742, 0.036566, -0.01041, 0.027275, 0.983136],
    [0.498864, 0.674741, -0.173604, 0.205199, 0.754872, 0.039929, -0.011131, 0.030969, 0.980162],
    [0.457771, 0.731899, -0.18967, 0.226409, 0.731012, 0.042579, -0.011595, 0.034333, 0.977261],
    [0.422823, 0.781057, -0.203881, 0.245752, 0.709602, 0.044646, -0.011843, 0.037423, 0.974421],
    [0.392952, 0.82361, -0.216562, 0.263559, 0.69021, 0.046232, -0.01191, 0.040281, 0.97163],
    [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [0.92667, 0.092514, -0.019184, 0.021191, 0.964503, 0.014306, 0.008437, 0.054813, 0.93675],
    [0.89572, 0.13333, -0.02905, 0.029997, 0.9454, 0.024603, 0.013027, 0.104707, 0.882266],
    [0.905871, 0.127791, -0.033662, 0.026856, 0.941251, 0.031893, 0.01341, 0.148296, 0.838294],
    [0.948035, 0.08949, -0.037526, 0.014364, 0.946792, 0.038844, 0.010853, 0.193991, 0.795156],
    [1.017277, 0.027029, -0.044306, -0.006113, 0.958479, 0.047634, 0.006379, 0.248708, 0.744913],
    [1.104996, -0.046633, -0.058363, -0.032137, 0.971635, 0.060503, 0.001336, 0.317922, 0.680742],
    [1.193214, -0.109812, -0.083402, -0.058496, 0.97941, 0.079086, -0.002346, 0.403492, 0.598854],
    [1.257728, -0.139648, -0.118081, -0.078003, 0.975409, 0.102594, -0.003316, 0.501214, 0.502102],
    [1.278864, -0.125333, -0.153531, -0.084748, 0.957674, 0.127074, -0.000989, 0.601151, 0.399838],
    [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  ],
};

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Rec. 709 luminance in every channel: no colour, only brightness. */
const ACHROMA = [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722];

/** The 3x3 matrix for a deficiency at `severity` (0-1), interpolating between the published steps. */
export function matrixFor(kind: Kind, severity: number): number[] {
  if (kind === 'achroma') return ACHROMA;
  const s = Math.min(1, Math.max(0, severity)) * 10;
  const lo = Math.floor(s);
  const f = s - lo;
  const table = MACHADO[kind];
  const at = (i: number) => (i === 0 ? IDENTITY : table[i - 1]!);
  if (f === 0) return at(lo);
  const a = at(lo);
  const b = at(lo + 1);
  return a.map((v, i) => v + (b[i]! - v) * f);
}

// Lookup tables: 8-bit sRGB to linear light, and linear light back to 8 bits.
const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  TO_LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
const ENC_SIZE = 16384;
const TO_SRGB = new Uint8ClampedArray(ENC_SIZE + 1);
for (let i = 0; i <= ENC_SIZE; i++) {
  const v = i / ENC_SIZE;
  TO_SRGB[i] = Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255);
}

/** Apply matrix `m` to pixels [from, to) of `src`, writing into `dst`. Alpha is copied. */
function transform(src: Uint8ClampedArray, dst: Uint8ClampedArray, m: number[], from: number, to: number): void {
  const [a, b, c, d, e, f, g, h, k] = m as [number, number, number, number, number, number, number, number, number];
  for (let p = from * 4, end = to * 4; p < end; p += 4) {
    const r = TO_LIN[src[p]!]!;
    const gg = TO_LIN[src[p + 1]!]!;
    const bb = TO_LIN[src[p + 2]!]!;
    let x = a * r + b * gg + c * bb;
    let y = d * r + e * gg + f * bb;
    let z = g * r + h * gg + k * bb;
    x = x < 0 ? 0 : x > 1 ? 1 : x;
    y = y < 0 ? 0 : y > 1 ? 1 : y;
    z = z < 0 ? 0 : z > 1 ? 1 : z;
    dst[p] = TO_SRGB[(x * ENC_SIZE + 0.5) | 0]!;
    dst[p + 1] = TO_SRGB[(y * ENC_SIZE + 0.5) | 0]!;
    dst[p + 2] = TO_SRGB[(z * ENC_SIZE + 0.5) | 0]!;
    dst[p + 3] = src[p + 3]!;
  }
}

/** Process a whole image in slices of about 8 ms, yielding to the page between slices. */
async function transformChunked(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  m: number[],
  isStale: () => boolean,
  onProgress?: (done: number) => void
): Promise<boolean> {
  const total = src.length / 4;
  let done = 0;
  let slice = 40000;
  while (done < total) {
    if (isStale()) return false;
    const t0 = performance.now();
    const end = Math.min(total, done + slice);
    transform(src, dst, m, done, end);
    done = end;
    const took = performance.now() - t0;
    // Aim each slice at roughly 8 ms on this device.
    if (took > 0) slice = Math.max(5000, Math.min(400000, Math.round((slice * 8) / took)));
    onProgress?.(done / total);
    await new Promise((r) => setTimeout(r, 0));
  }
  return !isStale();
}

// ------------------------------------------------------------------- DOM

const KINDS: Kind[] = ['protan', 'deutan', 'tritan', 'achroma'];
const NAMES: Record<Kind, [full: string, partial: string, note: string]> = {
  protan: ['Protanopia', 'Protanomaly', 'red cones'],
  deutan: ['Deuteranopia', 'Deuteranomaly', 'green cones'],
  tritan: ['Tritanopia', 'Tritanomaly', 'blue cones'],
  achroma: ['Achromatopsia', 'Achromatopsia', 'no working cones'],
};

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="color-blindness-simulator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const dropzone = $('#cbs-dropzone', root)!;
  const fileBar = $('#cbs-file-bar', root)!;
  const fileName = $('#cbs-file-name', root)!;
  const replaceBtn = $<HTMLButtonElement>('#cbs-replace', root)!;
  const sampleBtn = $<HTMLButtonElement>('#cbs-sample', root)!;
  const loadError = $('#cbs-load-error', root)!;
  const viewBtns = $$<HTMLButtonElement>('[data-cbs-view]', root);
  const showRow = $('#cbs-show', root)!;
  const showBtns = $$<HTMLButtonElement>('[data-cbs-show]', root);
  const severity = $<HTMLInputElement>('#cbs-severity', root)!;
  const severityVal = $('#cbs-severity-value', root)!;
  const status = $('#cbs-status', root)!;
  const grid = $('#cbs-grid', root)!;
  const figures = $$<HTMLElement>('.cbs-fig', root);
  const canvasOf = (k: string) => $<HTMLCanvasElement>(`#cbs-canvas-${k}`, root)!;
  const captionOf = (k: string) => $(`#cbs-cap-${k}`, root)!;

  const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/svg+xml';
  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_SIDE = 16384;
  const PREVIEW_SIDE = 1000;
  const EXPORT_PIXELS = 40_000_000;

  let source: ImageBitmap | HTMLImageElement | HTMLCanvasElement | null = null;
  let release: () => void = () => {};
  let srcW = 0;
  let srcH = 0;
  let baseName = 'sample';
  let original: ImageData | null = null;
  let generation = 0;
  let busy = false;

  // ----------------------------------------------------------- captions
  function label(kind: Kind): string {
    const s = Number(severity.value);
    const [full, partial] = NAMES[kind];
    if (kind === 'achroma') return full;
    return s >= 100 ? full : `${partial} at ${s}%`;
  }
  function renderCaptions(): void {
    for (const k of KINDS) captionOf(k).textContent = label(k);
    for (const btn of $$<HTMLButtonElement>('[data-cbs-download]', root)) {
      const k = btn.dataset.cbsDownload as Kind;
      btn.setAttribute('aria-label', `Download the ${label(k).toLowerCase()} image as PNG`);
    }
    severityVal.textContent = `${severity.value}%`;
  }

  // -------------------------------------------------------- simulation
  async function simulate(kinds: Kind[]): Promise<void> {
    if (!original) return;
    const gen = ++generation;
    const src = original.data;
    status.textContent = 'Simulating…';
    for (const k of kinds) {
      const out = new ImageData(original.width, original.height);
      const ok = await transformChunked(src, out.data, matrixFor(k, Number(severity.value) / 100), () => gen !== generation);
      if (!ok) return;
      const cv = canvasOf(k);
      cv.width = original.width;
      cv.height = original.height;
      cv.getContext('2d')!.putImageData(out, 0, 0);
    }
    if (gen === generation) {
      status.textContent = `Showing a ${original.width} × ${original.height} preview${
        srcW !== original.width ? ` of the ${srcW} × ${srcH} image` : ''
      }. Downloads are made at full size.`;
    }
  }

  function showSource(): void {
    if (!source) return;
    const k = Math.min(1, PREVIEW_SIDE / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * k));
    const h = Math.max(1, Math.round(srcH * k));
    const cv = canvasOf('original');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, w, h);
    original = ctx.getImageData(0, 0, w, h);
    for (const f of figures) f.classList.add('is-ready');
    for (const b of $$<HTMLButtonElement>('[data-cbs-download]', root)) b.disabled = false;
    void simulate(KINDS);
  }

  // ------------------------------------------------------------ loading
  async function decode(file: File): Promise<{ img: ImageBitmap | HTMLImageElement; w: number; h: number; free: () => void }> {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { img: bmp, w: bmp.width, h: bmp.height, free: () => bmp.close() };
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return { img, w: img.naturalWidth, h: img.naturalHeight, free: () => URL.revokeObjectURL(url) };
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
    }
  }

  async function loadFile(file: File): Promise<void> {
    loadError.textContent = '';
    if (file.type && !file.type.startsWith('image/')) {
      loadError.textContent = `That file is ${file.type}, not an image. Choose a JPEG, PNG, WebP, GIF, BMP, AVIF or SVG file.`;
      return;
    }
    if (file.size === 0) {
      loadError.textContent = 'That file is empty (0 bytes), so there is nothing to simulate.';
      return;
    }
    if (file.size > MAX_BYTES) {
      loadError.textContent = `${formatBytes(file.size)} is over the ${formatBytes(MAX_BYTES)} limit for one image.`;
      return;
    }
    status.textContent = `Opening ${file.name || 'image'}…`;
    let d: Awaited<ReturnType<typeof decode>>;
    try {
      d = await decode(file);
    } catch {
      status.textContent = '';
      loadError.textContent =
        'This file could not be read as an image. It may be damaged, or in a format this browser cannot open (HEIC, for example, only opens in Safari).';
      return;
    }
    if (!d.w || !d.h || d.w > MAX_SIDE || d.h > MAX_SIDE) {
      d.free();
      status.textContent = '';
      loadError.textContent = !d.w
        ? 'This image has no pixel size (common with SVG files that lack width and height).'
        : `${d.w} × ${d.h} is beyond the ${MAX_SIDE} px per side that browsers allow on a canvas.`;
      return;
    }
    release();
    source = d.img;
    release = d.free;
    srcW = d.w;
    srcH = d.h;
    baseName = (file.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';
    fileName.textContent = `${file.name || 'Pasted image'} · ${srcW} × ${srcH}`;
    fileBar.hidden = false;
    dropzone.hidden = true;
    showSource();
  }

  /** A test card with the colour pairs colour-blind viewers most often confuse. */
  function drawSample(): void {
    const W = 960;
    const H = 600;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#f7f4ec';
    ctx.fillRect(0, 0, W, H);
    const font = (px: number, weight = 500) => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillStyle = '#1c1917';
    ctx.font = font(26, 650);
    ctx.fillText('Colour test card', 40, 52);

    const sw: [string, string][] = [
      ['#e03c31', 'Red'],
      ['#6b8e23', 'Olive'],
      ['#f28c28', 'Orange'],
      ['#2e9e4f', 'Green'],
      ['#1f6fd1', 'Blue'],
      ['#7b4bb7', 'Purple'],
      ['#e85d9c', 'Pink'],
      ['#8a8f98', 'Grey'],
    ];
    sw.forEach(([hex, name], i) => {
      const x = 40 + i * 112;
      ctx.fillStyle = hex;
      ctx.fillRect(x, 80, 96, 96);
      ctx.fillStyle = '#1c1917';
      ctx.font = font(17, 600);
      ctx.fillText(name, x, 202);
      ctx.font = font(14);
      ctx.fillStyle = '#57534e';
      ctx.fillText(hex.toUpperCase(), x, 222);
    });

    // Full hue spectrum.
    const grad = ctx.createLinearGradient(40, 0, W - 40, 0);
    ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'].forEach((c, i) => grad.addColorStop(i / 6, c));
    ctx.fillStyle = grad;
    ctx.fillRect(40, 254, W - 80, 56);

    // A chart that relies on red versus green.
    ctx.fillStyle = '#1c1917';
    ctx.font = font(18, 600);
    ctx.fillText('Sales by region', 40, 352);
    const bars: [number, string][] = [
      [150, '#2e9e4f'],
      [96, '#e03c31'],
      [182, '#2e9e4f'],
      [64, '#e03c31'],
      [128, '#f28c28'],
    ];
    bars.forEach(([h, c], i) => {
      ctx.fillStyle = c;
      ctx.fillRect(40 + i * 64, 560 - h, 46, h);
    });
    ctx.fillStyle = '#d6d0c4';
    ctx.fillRect(40, 560, 312, 2);

    // Status dots, the classic red/green traffic-light problem.
    const dots: [string, string][] = [
      ['#2e9e4f', 'Online'],
      ['#f28c28', 'Degraded'],
      ['#e03c31', 'Offline'],
    ];
    dots.forEach(([c, t], i) => {
      const y = 400 + i * 52;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(460, y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.font = font(19);
      ctx.fillText(t, 490, y + 7);
    });

    // Blue versus purple and yellow versus pink, the tritan pairs.
    const pairs: [string, string][] = [
      ['#1f6fd1', '#7b4bb7'],
      ['#f2d43d', '#e85d9c'],
    ];
    pairs.forEach(([a, b], i) => {
      const y = 380 + i * 96;
      ctx.fillStyle = a;
      ctx.fillRect(680, y, 110, 72);
      ctx.fillStyle = b;
      ctx.fillRect(800, y, 110, 72);
    });

    release();
    source = cv;
    release = () => {};
    srcW = W;
    srcH = H;
    baseName = 'colour-test-card';
    fileName.textContent = `Sample test card · ${W} × ${H}`;
    fileBar.hidden = false;
    showSource();
  }

  // ---------------------------------------------------------- downloads
  async function download(kind: Kind, btn: HTMLButtonElement): Promise<void> {
    if (!source || busy) return;
    busy = true;
    btn.disabled = true;
    try {
      const k = Math.min(1, Math.sqrt(EXPORT_PIXELS / (srcW * srcH)));
      const w = Math.max(1, Math.round(srcW * k));
      const h = Math.max(1, Math.round(srcH * k));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('no canvas');
      ctx.drawImage(source, 0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      const out = ctx.createImageData(w, h);
      await transformChunked(img.data, out.data, matrixFor(kind, Number(severity.value) / 100), () => false, (p) => {
        status.textContent = `Preparing the full-size ${label(kind).toLowerCase()} image: ${Math.round(p * 100)}%`;
      });
      ctx.putImageData(out, 0, 0);
      const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no blob');
      const slug = label(kind).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '');
      downloadBlob(blob, `${baseName}-${slug}.png`);
      status.textContent = `Saved ${w} × ${h} PNG (${formatBytes(blob.size)}).${k < 1 ? ' Very large images are scaled to 40 megapixels.' : ''}`;
    } catch {
      status.textContent = 'The image could not be prepared for download. Try a smaller image.';
    } finally {
      busy = false;
      btn.disabled = false;
    }
  }

  // ------------------------------------------------------------- wiring
  function setView(view: string): void {
    for (const b of viewBtns) {
      const on = b.dataset.cbsView === view;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    grid.dataset.view = view;
    showRow.hidden = view !== 'single';
    applyShow();
  }

  function applyShow(): void {
    const single = grid.dataset.view === 'single';
    const pick = showBtns.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.cbsShow ?? 'deutan';
    for (const f of figures) f.hidden = single && f.dataset.kind !== pick;
  }

  for (const b of viewBtns) b.addEventListener('click', () => setView(b.dataset.cbsView!));
  for (const b of showBtns) {
    b.addEventListener('click', () => {
      for (const o of showBtns) {
        const on = o === b;
        o.setAttribute('aria-pressed', String(on));
        o.classList.toggle('btn-primary', on);
      }
      applyShow();
    });
  }

  let sevTimer: ReturnType<typeof setTimeout> | undefined;
  severity.addEventListener('input', () => {
    renderCaptions();
    clearTimeout(sevTimer);
    sevTimer = setTimeout(() => void simulate(['protan', 'deutan', 'tritan']), 150);
  });

  root.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cbs-download]');
    if (btn) void download(btn.dataset.cbsDownload as Kind, btn);
  });

  wireDropzone(dropzone, (files) => void loadFile(files[0]!), ACCEPT);
  replaceBtn.addEventListener('click', () => dropzone.querySelector<HTMLInputElement>('input[type="file"]')?.click());
  sampleBtn.addEventListener('click', () => {
    loadError.textContent = '';
    drawSample();
  });
  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void loadFile(file);
        }
        return;
      }
    }
  });

  renderCaptions();
  setView('grid');
  drawSample();
}
