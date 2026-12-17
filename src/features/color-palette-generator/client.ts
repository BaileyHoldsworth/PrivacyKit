import { $, $$ } from '../../lib/dom';
import { randomInt } from '../../lib/random';
import { copyText } from '../../lib/clipboard';
import { downloadBlob, downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

/*
 * Pure colour maths and palette rules first (exported so Ui.astro renders the
 * default palette at build time with the same code), DOM wiring below.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hex2 = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
const wrap = (h: number) => ((h % 360) + 360) % 360;

export const toHex = ({ r, g, b }: Rgb) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
const encode = (x: number) => {
  const v = clamp(x, 0, 1);
  return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255);
};

// ---------------------------------------------------------------- OKLCH

export interface Lch {
  L: number;
  C: number;
  H: number;
}

/** sRGB to OKLCH (Björn Ottosson's OKLab matrices). */
export function rgbToOklch({ r, g, b }: Rgb): Lch {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: wrap((Math.atan2(B, A) * 180) / Math.PI) };
}

function oklchToLinear(L: number, C: number, H: number): [number, number, number] {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCH to 8-bit sRGB; out-of-gamut colours lose chroma (hue and lightness kept). */
export function oklchToRgb({ L, C, H }: Lch): Rgb {
  const fits = (c: number) => oklchToLinear(L, c, H).every((v) => v >= -1e-6 && v <= 1 + 1e-6);
  let c = C;
  if (!fits(c)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  const [r, g, b] = oklchToLinear(L, c, H);
  return { r: encode(r), g: encode(g), b: encode(b) };
}

// ------------------------------------------------------------------ HSL

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255) };
}

export const rgbCss = ({ r, g, b }: Rgb) => `rgb(${r}, ${g}, ${b})`;
export function hslCss(c: Rgb): string {
  const { h, s, l } = rgbToHsl(c);
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

// ------------------------------------------------------------- Contrast

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastWithWhiteBlack(c: Rgb): { white: number; black: number } {
  const L = luminance(c);
  return { white: 1.05 / (L + 0.05), black: (L + 0.05) / 0.05 };
}

/** Two decimals, never rounded up onto a WCAG threshold. */
export function formatRatio(raw: number): string {
  let r = Math.round(raw * 100) / 100;
  if ([3, 4.5, 7].some((t) => raw < t && r >= t)) r = Math.floor(raw * 100) / 100;
  return r.toFixed(2);
}

export function grade(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'Fail';
}

// ------------------------------------------------------------- Harmonies

export type Harmony = 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic' | 'square' | 'mono';
export type Wheel = 'oklch' | 'hsl';

/** Hue offset, lightness change and chroma factor for each of the five slots. */
interface Slot {
  dh: number;
  dl: number;
  ck: number;
}

export const HARMONIES: { id: Harmony; label: string; base: number; slots: Slot[] }[] = [
  {
    id: 'complementary',
    label: 'Complementary',
    base: 1,
    slots: [
      { dh: 0, dl: -0.16, ck: 1 },
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: 0.18, ck: 0.55 },
      { dh: 180, dl: 0, ck: 1 },
      { dh: 180, dl: -0.16, ck: 1 },
    ],
  },
  {
    id: 'analogous',
    label: 'Analogous',
    base: 2,
    slots: [
      { dh: -60, dl: 0, ck: 1 },
      { dh: -30, dl: 0, ck: 1 },
      { dh: 0, dl: 0, ck: 1 },
      { dh: 30, dl: 0, ck: 1 },
      { dh: 60, dl: 0, ck: 1 },
    ],
  },
  {
    id: 'triadic',
    label: 'Triadic',
    base: 0,
    slots: [
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: 0.18, ck: 0.55 },
      { dh: 120, dl: 0, ck: 1 },
      { dh: 240, dl: 0, ck: 1 },
      { dh: 240, dl: -0.16, ck: 1 },
    ],
  },
  {
    id: 'split',
    label: 'Split-complementary',
    base: 0,
    slots: [
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: -0.16, ck: 1 },
      { dh: 150, dl: 0, ck: 1 },
      { dh: 210, dl: 0, ck: 1 },
      { dh: 210, dl: 0.18, ck: 0.55 },
    ],
  },
  {
    id: 'tetradic',
    label: 'Tetradic (rectangle)',
    base: 0,
    slots: [
      { dh: 0, dl: 0, ck: 1 },
      { dh: 60, dl: 0, ck: 1 },
      { dh: 180, dl: 0, ck: 1 },
      { dh: 240, dl: 0, ck: 1 },
      { dh: 0, dl: 0.2, ck: 0.45 },
    ],
  },
  {
    id: 'square',
    label: 'Square',
    base: 0,
    slots: [
      { dh: 0, dl: 0, ck: 1 },
      { dh: 90, dl: 0, ck: 1 },
      { dh: 180, dl: 0, ck: 1 },
      { dh: 270, dl: 0, ck: 1 },
      { dh: 0, dl: -0.18, ck: 1 },
    ],
  },
  {
    id: 'mono',
    label: 'Monochromatic',
    base: 2,
    slots: [
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: 0, ck: 1 },
      { dh: 0, dl: 0, ck: 1 },
    ],
  },
];

export const harmonyOf = (id: Harmony) => HARMONIES.find((h) => h.id === id) ?? HARMONIES[0]!;

/** Monochromatic lightness ladder (OKLCH L, or HSL l in the HSL wheel). */
const MONO_LEVELS = [0.3, 0.45, 0.6, 0.75, 0.9];

/** Which slot holds the base colour (monochromatic: the rung nearest its lightness). */
export function baseSlot(harmony: Harmony, base: Rgb, wheel: Wheel): number {
  if (harmony !== 'mono') return harmonyOf(harmony).base;
  const light = wheel === 'oklch' ? rgbToOklch(base).L : rgbToHsl(base).l;
  let best = 0;
  MONO_LEVELS.forEach((lv, i) => {
    if (Math.abs(lv - light) < Math.abs(MONO_LEVELS[best]! - light)) best = i;
  });
  return best;
}

/** Jitter for random palettes: extra hue, lightness and chroma change per slot. */
export interface Jitter {
  dh: number;
  dl: number;
  ck: number;
}

const NO_JITTER: Jitter = { dh: 0, dl: 0, ck: 1 };

/** The colour in slot `i` for a base colour and harmony. */
export function slotColour(base: Rgb, harmony: Harmony, wheel: Wheel, i: number, j: Jitter = NO_JITTER): Rgb {
  const h = harmonyOf(harmony);
  const slot = h.slots[i]!;
  const bi = baseSlot(harmony, base, wheel);
  if (i === bi && j === NO_JITTER) return { ...base };
  if (wheel === 'oklch') {
    const c = rgbToOklch(base);
    let L: number;
    let C = c.C * slot.ck;
    if (harmony === 'mono') {
      L = MONO_LEVELS[i]!;
      C = c.C * (1 - Math.min(0.6, Math.abs(L - c.L)));
    } else {
      // Flip a lightness step that would run off the end of the scale.
      const dl = c.L + slot.dl > 0.96 || c.L + slot.dl < 0.18 ? -slot.dl : slot.dl;
      L = c.L + dl;
    }
    return oklchToRgb({ L: clamp(L + j.dl, 0.12, 0.97), C: Math.max(0, C * j.ck), H: wrap(c.H + slot.dh + j.dh) });
  }
  const c = rgbToHsl(base);
  let l: number;
  let s = c.s * slot.ck;
  if (harmony === 'mono') {
    l = MONO_LEVELS[i]!;
    s = c.s * (1 - Math.min(0.5, Math.abs(l - c.l) * 0.8));
  } else {
    const dl = c.l + slot.dl > 0.95 || c.l + slot.dl < 0.12 ? -slot.dl : slot.dl;
    l = c.l + dl;
  }
  return hslToRgb({ h: wrap(c.h + slot.dh + j.dh), s: clamp(s * j.ck, 0, 1), l: clamp(l + j.dl, 0.08, 0.97) });
}

export function palette(base: Rgb, harmony: Harmony, wheel: Wheel): Rgb[] {
  return [0, 1, 2, 3, 4].map((i) => slotColour(base, harmony, wheel, i));
}

// --------------------------------------------------------------- Exports

export function cssExport(colours: Rgb[]): string {
  return `:root {\n${colours.map((c, i) => `  --palette-${i + 1}: ${toHex(c).toLowerCase()};`).join('\n')}\n}`;
}

export function jsonExport(colours: Rgb[], harmony: Harmony, wheel: Wheel): string {
  const data = {
    harmony: harmonyOf(harmony).label,
    wheel: wheel === 'oklch' ? 'OKLCH' : 'HSL',
    colors: colours.map((c) => {
      const hsl = rgbToHsl(c);
      const lch = rgbToOklch(c);
      const { white, black } = contrastWithWhiteBlack(c);
      return {
        hex: toHex(c),
        rgb: [c.r, c.g, c.b],
        hsl: [Math.round(hsl.h), Math.round(hsl.s * 100), Math.round(hsl.l * 100)],
        oklch: [+(lch.L * 100).toFixed(1), +lch.C.toFixed(4), +lch.H.toFixed(1)],
        contrast: { white: +formatRatio(white), black: +formatRatio(black) },
      };
    }),
  };
  // Keep the short number arrays ([58, 124, 165]) on one line each.
  return JSON.stringify(data, null, 2).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, inner: string) => `[${inner.split(/,\s*/).join(', ')}]`);
}

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="color-palette-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const baseInput = $<HTMLInputElement>('#pal-base', root)!;
  const basePicker = $<HTMLInputElement>('#pal-base-picker', root)!;
  const baseError = $('#pal-base-error', root)!;
  const harmonySel = $<HTMLSelectElement>('#pal-harmony', root)!;
  const wheelSel = $<HTMLSelectElement>('#pal-wheel', root)!;
  const randomBtn = $<HTMLButtonElement>('#pal-random', root)!;
  const resetBtn = $<HTMLButtonElement>('#pal-reset', root)!;
  const formatSel = $<HTMLSelectElement>('#pal-format', root)!;
  const exportOut = $<HTMLTextAreaElement>('#pal-export', root)!;
  const downloadBtn = $<HTMLButtonElement>('#pal-download', root)!;
  const pngBtn = $<HTMLButtonElement>('#pal-png', root)!;
  const status = $('#pal-status', root)!;
  const swatches = $$<HTMLElement>('.pal-swatch', root);

  let base: Rgb = hexToRgb(baseInput.value);
  let colours: Rgb[] = palette(base, harmonySel.value as Harmony, wheelSel.value as Wheel);
  const locked = [false, false, false, false, false];

  // ------------------------------------------------------------ colour parse
  const probe = document.createElement('span');
  probe.hidden = true;
  root.appendChild(probe);

  function parseColour(raw: string): Rgb | null {
    let s = raw.trim();
    if (!s || s.length > 120) return null;
    if (/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) s = `#${s}`;
    if (/^(inherit|initial|unset|revert|revert-layer|currentcolor|transparent)$/i.test(s) || !CSS.supports('color', s)) {
      return null;
    }
    probe.style.color = '';
    probe.style.color = s;
    const m = getComputedStyle(probe).color.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (m) return { r: Math.round(+m[1]!), g: Math.round(+m[2]!), b: Math.round(+m[3]!) };
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0]!, g: d[1]!, b: d[2]! };
  }

  const harmony = () => harmonySel.value as Harmony;
  const wheel = () => wheelSel.value as Wheel;

  // ----------------------------------------------------------------- render
  function renderSwatch(i: number): void {
    const el = swatches[i]!;
    const c = colours[i]!;
    const hex = toHex(c);
    const { white, black } = contrastWithWhiteBlack(c);
    el.querySelector<HTMLElement>('.pal-block')!.style.backgroundColor = hex;
    el.querySelector('[data-pal="white"]')!.textContent = `White ${formatRatio(white)}:1 ${grade(white)}`;
    el.querySelector('[data-pal="black"]')!.textContent = `Black ${formatRatio(black)}:1 ${grade(black)}`;
    const vals: [string, string][] = [
      ['hex', hex],
      ['rgb', rgbCss(c)],
      ['hsl', hslCss(c)],
    ];
    for (const [key, text] of vals) {
      const btn = el.querySelector<HTMLButtonElement>(`[data-pal-copy="${key}"]`)!;
      btn.textContent = text;
      btn.setAttribute('aria-label', `Copy ${key.toUpperCase()} ${text}`);
    }
    const lock = el.querySelector<HTMLButtonElement>('.pal-lock')!;
    lock.setAttribute('aria-pressed', String(locked[i]));
    lock.classList.toggle('btn-primary', locked[i]!);
    lock.setAttribute('aria-label', `Lock swatch ${i + 1}, ${hex}`);
    el.classList.toggle('is-locked', locked[i]!);
    const tag = el.querySelector<HTMLElement>('.pal-tag')!;
    tag.hidden = i !== baseSlot(harmony(), base, wheel()) || !sameRgb(c, base);
  }

  const sameRgb = (a: Rgb, b: Rgb) => a.r === b.r && a.g === b.g && a.b === b.b;

  function renderExport(): void {
    exportOut.value = formatSel.value === 'json' ? jsonExport(colours, harmony(), wheel()) : cssExport(colours);
    exportOut.rows = formatSel.value === 'json' ? 14 : 8;
  }

  function render(): void {
    colours.forEach((_, i) => renderSwatch(i));
    renderExport();
    const n = locked.filter(Boolean).length;
    status.textContent = `${harmonyOf(harmony()).label} palette from ${toHex(base)}: ${colours.map(toHex).join(', ')}.${n ? ` ${n} locked.` : ''}`;
  }

  /** Recompute every unlocked slot from the base colour and harmony. */
  function regenerate(): void {
    colours = colours.map((c, i) => (locked[i] ? c : slotColour(base, harmony(), wheel(), i)));
    render();
  }

  function setBase(c: Rgb, fromPicker = false): void {
    base = c;
    if (!fromPicker) basePicker.value = toHex(c).toLowerCase();
    regenerate();
  }

  // ------------------------------------------------------------ inputs
  baseInput.addEventListener('input', () => {
    const c = parseColour(baseInput.value);
    if (!c) {
      baseInput.setAttribute('aria-invalid', 'true');
      baseError.textContent = baseInput.value.trim()
        ? 'Not a colour the browser recognises. Try #3a7ca5, rgb(58 124 165) or a name such as teal.'
        : 'Enter a base colour.';
      return;
    }
    baseInput.removeAttribute('aria-invalid');
    baseError.textContent = '';
    setBase(c);
  });
  basePicker.addEventListener('input', () => {
    baseInput.value = basePicker.value.toUpperCase();
    baseInput.removeAttribute('aria-invalid');
    baseError.textContent = '';
    setBase(hexToRgb(basePicker.value), true);
  });
  harmonySel.addEventListener('change', regenerate);
  wheelSel.addEventListener('change', regenerate);
  formatSel.addEventListener('change', renderExport);

  resetBtn.addEventListener('click', () => {
    locked.fill(false);
    regenerate();
    status.textContent = `All swatches unlocked. ${status.textContent}`;
  });

  // Random: a new base (unless its swatch is locked) and a small random
  // nudge to every unlocked slot, so locked colours anchor the rest.
  randomBtn.addEventListener('click', () => {
    const bi = baseSlot(harmony(), base, wheel());
    if (!locked[bi]) {
      const lch: Lch = { L: 0.42 + randomInt(40) / 100, C: 0.06 + randomInt(13) / 100, H: randomInt(360) };
      base = oklchToRgb(lch);
      baseInput.value = toHex(base);
      basePicker.value = toHex(base).toLowerCase();
      baseInput.removeAttribute('aria-invalid');
      baseError.textContent = '';
    }
    const nb = baseSlot(harmony(), base, wheel());
    colours = colours.map((c, i) => {
      if (locked[i]) return c;
      if (i === nb) return { ...base };
      const j: Jitter = { dh: randomInt(25) - 12, dl: (randomInt(15) - 7) / 100, ck: 0.75 + randomInt(46) / 100 };
      return slotColour(base, harmony(), wheel(), i, j);
    });
    render();
  });

  // Swatch buttons: lock toggles and click-to-copy values.
  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const lock = t.closest<HTMLButtonElement>('.pal-lock');
    if (lock) {
      const i = Number(lock.closest<HTMLElement>('.pal-swatch')!.dataset.i);
      locked[i] = !locked[i];
      renderSwatch(i);
      return;
    }
    const copy = t.closest<HTMLButtonElement>('[data-pal-copy]');
    if (copy?.textContent) void copyText(copy.textContent);
  });

  downloadBtn.addEventListener('click', () => {
    const json = formatSel.value === 'json';
    downloadText(exportOut.value, json ? 'palette.json' : 'palette.css', json ? 'application/json' : 'text/css');
  });

  pngBtn.addEventListener('click', () => {
    const W = 240;
    const H = 300;
    const canvas = document.createElement('canvas');
    canvas.width = W * colours.length;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      showToast('This browser could not create an image.', 'error');
      return;
    }
    colours.forEach((c, i) => {
      const hex = toHex(c);
      ctx.fillStyle = hex;
      ctx.fillRect(i * W, 0, W, H);
      const { white, black } = contrastWithWhiteBlack(c);
      ctx.fillStyle = white >= black ? '#ffffff' : '#111111';
      ctx.font = '600 26px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(hex, i * W + 20, H - 52);
      ctx.font = '18px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
      ctx.fillText(rgbCss(c), i * W + 20, H - 24);
    });
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'palette.png');
      else showToast('The PNG could not be created.', 'error');
    }, 'image/png');
  });

  render();
}
