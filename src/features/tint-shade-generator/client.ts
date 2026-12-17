import { $ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { downloadText } from '../../lib/download';

/*
 * Pure colour maths first (exported so Ui.astro renders the default scales
 * at build time with the same code), DOM wiring below.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}
export type Space = 'oklch' | 'srgb';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hex2 = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');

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
  const H = (Math.atan2(B, A) * 180) / Math.PI;
  return { L, C: Math.hypot(A, B), H: H < 0 ? H + 360 : H };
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

/** OKLCH to 8-bit sRGB; out-of-gamut colours lose chroma, keeping lightness and hue. */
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

// ------------------------------------------------------- Tints and shades

/** Mix `c` toward white (tint) or black (shade) by `t` (0-1) in the chosen space. */
export function mix(c: Rgb, t: number, toward: 'white' | 'black', space: Space): Rgb {
  if (space === 'srgb') {
    const target = toward === 'white' ? 255 : 0;
    return {
      r: Math.round(c.r + (target - c.r) * t),
      g: Math.round(c.g + (target - c.g) * t),
      b: Math.round(c.b + (target - c.b) * t),
    };
  }
  // White and black have no hue in OKLCH, so mixing keeps the colour's hue
  // and moves lightness (to 1 or 0) and chroma (to 0) in a straight line.
  const { L, C, H } = rgbToOklch(c);
  const targetL = toward === 'white' ? 1 : 0;
  return oklchToRgb({ L: L + (targetL - L) * t, C: C * (1 - t), H });
}

export interface Step {
  pct: number;
  rgb: Rgb;
}

/** `count` evenly spaced tints or shades, e.g. count 9 gives 10%, 20% … 90%. */
export function series(c: Rgb, count: number, toward: 'white' | 'black', space: Space): Step[] {
  const out: Step[] = [];
  for (let k = 1; k <= count; k++) {
    const t = k / (count + 1);
    out.push({ pct: Math.round(t * 1000) / 10, rgb: mix(c, t, toward, space) });
  }
  return out;
}

// ----------------------------------------------------------- 50-950 scale

export const SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
/** Target OKLCH lightness per step, modelled on Tailwind CSS v4's default palette. */
const REF_L = [0.971, 0.936, 0.885, 0.808, 0.704, 0.623, 0.546, 0.488, 0.424, 0.379, 0.282];
/** Chroma relative to step 500: near-white and near-black steps carry little colour. */
const REF_C = [0.07, 0.15, 0.28, 0.46, 0.76, 1, 1.08, 1.06, 0.9, 0.7, 0.46];

/** Index of the step whose target lightness is nearest the colour's own. */
export function autoAnchor(c: Rgb): number {
  const { L } = rgbToOklch(c);
  let best = 0;
  REF_L.forEach((l, i) => {
    if (Math.abs(l - L) < Math.abs(REF_L[best]! - L)) best = i;
  });
  return best;
}

export interface ScaleStep {
  step: number;
  rgb: Rgb;
  isBase: boolean;
}

/**
 * An 11-step 50-950 scale with the base colour placed exactly at `anchor`.
 * Lightness is stretched so the curve passes through the base; chroma follows
 * the reference curve relative to the anchor; hue is held.
 */
export function scale(c: Rgb, anchor: number): ScaleStep[] {
  const base = rgbToOklch(c);
  const refA = REF_L[anchor]!;
  const top = Math.max(REF_L[0]!, base.L);
  const bottom = Math.min(REF_L[REF_L.length - 1]!, base.L);
  return SCALE_STEPS.map((step, i) => {
    if (i === anchor) return { step, rgb: { ...c }, isBase: true };
    let L: number;
    if (i < anchor) {
      const t = (REF_L[i]! - refA) / (REF_L[0]! - refA);
      L = base.L + t * (top - base.L);
    } else {
      const t = (refA - REF_L[i]!) / (refA - REF_L[REF_L.length - 1]!);
      L = base.L - t * (base.L - bottom);
    }
    const C = Math.min(0.32, (base.C * REF_C[i]!) / REF_C[anchor]!);
    return { step, rgb: oklchToRgb({ L, C, H: base.H }), isBase: false };
  });
}

// ---------------------------------------------------------------- Exports

export type Format = 'css-mix' | 'css-scale' | 'tw4' | 'tw3';

export function cleanName(raw: string): string {
  const n = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!n) return 'brand';
  return (/^[a-z]/.test(n) ? n : `c-${n}`).slice(0, 40);
}

export function exportText(
  format: Format,
  name: string,
  base: Rgb,
  tints: Step[],
  shades: Step[],
  sc: ScaleStep[]
): string {
  const hex = (c: Rgb) => toHex(c).toLowerCase();
  if (format === 'css-mix') {
    const lines = [
      `  --${name}: ${hex(base)};`,
      ...tints.map((s) => `  --${name}-tint-${String(s.pct).replace('.', '_')}: ${hex(s.rgb)};`),
      ...shades.map((s) => `  --${name}-shade-${String(s.pct).replace('.', '_')}: ${hex(s.rgb)};`),
    ];
    return `:root {\n${lines.join('\n')}\n}`;
  }
  if (format === 'css-scale') {
    return `:root {\n${sc.map((s) => `  --${name}-${s.step}: ${hex(s.rgb)};`).join('\n')}\n}`;
  }
  if (format === 'tw4') {
    return `@theme {\n${sc.map((s) => `  --color-${name}-${s.step}: ${hex(s.rgb)};`).join('\n')}\n}`;
  }
  const key = /^[a-z][a-z0-9]*$/.test(name) ? name : `'${name}'`;
  return [
    '// tailwind.config.js',
    'module.exports = {',
    '  theme: {',
    '    extend: {',
    '      colors: {',
    `        ${key}: {`,
    ...sc.map((s) => `          ${s.step}: '${hex(s.rgb)}',`),
    `          DEFAULT: '${hex(base)}',`,
    '        },',
    '      },',
    '    },',
    '  },',
    '};',
  ].join('\n');
}

/** Readable text colour (black or white) for a label drawn on `c`. */
export function inkOn(c: Rgb): string {
  const L = 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? '#fff' : '#000';
}

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="tint-shade-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const baseInput = $<HTMLInputElement>('#tsg-base', root)!;
  const basePicker = $<HTMLInputElement>('#tsg-base-picker', root)!;
  const baseError = $('#tsg-base-error', root)!;
  const countRange = $<HTMLInputElement>('#tsg-count', root)!;
  const countVal = $('#tsg-count-value', root)!;
  const tintList = $('#tsg-tints', root)!;
  const shadeList = $('#tsg-shades', root)!;
  const scaleList = $('#tsg-scale', root)!;
  const nameInput = $<HTMLInputElement>('#tsg-name', root)!;
  const anchorSel = $<HTMLSelectElement>('#tsg-anchor', root)!;
  const formatSel = $<HTMLSelectElement>('#tsg-format', root)!;
  const exportOut = $<HTMLTextAreaElement>('#tsg-export', root)!;
  const downloadBtn = $<HTMLButtonElement>('#tsg-download', root)!;
  const status = $('#tsg-status', root)!;
  const spaceRadios = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="tsg-space"]'));

  let base: Rgb = hexToRgb(baseInput.value);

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

  const space = (): Space => (spaceRadios.find((r) => r.checked)?.value as Space) ?? 'oklch';

  function tile(rgb: Rgb, label: string, describe: string, isBase = false): HTMLLIElement {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tsg-tile${isBase ? ' is-base' : ''}`;
    const hex = toHex(rgb);
    btn.dataset.hex = hex;
    btn.setAttribute('aria-label', `Copy ${describe}, ${hex}`);
    const chip = document.createElement('span');
    chip.className = 'tsg-chip';
    chip.style.backgroundColor = hex;
    chip.style.color = inkOn(rgb);
    chip.textContent = label;
    const code = document.createElement('code');
    code.textContent = hex;
    btn.append(chip, code);
    li.appendChild(btn);
    return li;
  }

  function render(): void {
    const n = Number(countRange.value);
    const sp = space();
    countVal.textContent = `${n} each, ${+(100 / (n + 1)).toFixed(1)}% apart`;
    const tints = series(base, n, 'white', sp);
    const shades = series(base, n, 'black', sp);
    // Columns for wide layouts: one row up to 11 swatches, otherwise two rows.
    const cols = String(n + 1 <= 11 ? n + 1 : Math.ceil((n + 1) / 2));
    tintList.style.setProperty('--cols', cols);
    shadeList.style.setProperty('--cols', cols);
    tintList.replaceChildren(
      tile(base, '0%', 'base colour', true),
      ...tints.map((s) => tile(s.rgb, `${s.pct}%`, `tint ${s.pct}%`))
    );
    shadeList.replaceChildren(
      tile(base, '0%', 'base colour', true),
      ...shades.map((s) => tile(s.rgb, `${s.pct}%`, `shade ${s.pct}%`))
    );
    const auto = autoAnchor(base);
    const anchor = anchorSel.value === 'auto' ? auto : Number(anchorSel.value);
    anchorSel.options[0]!.textContent = `Auto (${SCALE_STEPS[auto]})`;
    const sc = scale(base, anchor);
    scaleList.replaceChildren(...sc.map((s) => tile(s.rgb, String(s.step), `step ${s.step}`, s.isBase)));
    const name = cleanName(nameInput.value || 'brand');
    exportOut.value = exportText(formatSel.value as Format, name, base, tints, shades, sc);
    exportOut.rows = Math.min(26, exportOut.value.split('\n').length + 1);
    status.textContent = `${toHex(base)} sits at step ${SCALE_STEPS[anchor]}. ${n} tints and ${n} shades mixed in ${sp === 'oklch' ? 'OKLCH' : 'sRGB'}.`;
  }

  baseInput.addEventListener('input', () => {
    const c = parseColour(baseInput.value);
    if (!c) {
      baseInput.setAttribute('aria-invalid', 'true');
      baseError.textContent = baseInput.value.trim()
        ? 'Not a colour the browser recognises. Try #e4572e, rgb(228 87 46) or a name such as tomato.'
        : 'Enter a colour to build the scale from.';
      return;
    }
    baseInput.removeAttribute('aria-invalid');
    baseError.textContent = '';
    base = c;
    basePicker.value = toHex(c).toLowerCase();
    render();
  });
  basePicker.addEventListener('input', () => {
    baseInput.value = basePicker.value.toUpperCase();
    baseInput.removeAttribute('aria-invalid');
    baseError.textContent = '';
    base = hexToRgb(basePicker.value);
    render();
  });
  countRange.addEventListener('input', render);
  for (const r of spaceRadios) r.addEventListener('change', render);
  anchorSel.addEventListener('change', render);
  formatSel.addEventListener('change', render);
  nameInput.addEventListener('input', render);

  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('.tsg-tile');
    if (t?.dataset.hex) void copyText(t.dataset.hex);
  });

  downloadBtn.addEventListener('click', () => {
    const f = formatSel.value as Format;
    if (f === 'tw3') downloadText(exportOut.value, 'tailwind.config.js', 'text/javascript');
    else downloadText(exportOut.value, `${cleanName(nameInput.value || 'brand')}-colours.css`, 'text/css');
  });

  render();
}
