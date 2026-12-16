import { $, onInput } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { rgbToHex, type Rgb } from '../../lib/color-math';

/*
 * Pure colour maths first (exported so Ui.astro can render the default pair
 * at build time with the same code), DOM wiring at the bottom.
 */

export interface Rgba extends Rgb {
  /** 0-1 */
  a: number;
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };

// ---------------------------------------------------------------- WCAG 2.x

/** One sRGB channel (0-255) to linear light, using the sRGB transfer curve. */
export function toLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** WCAG 2.x relative luminance, 0 (black) to 1 (white). */
export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG 2.x contrast ratio, 1 to 21. Symmetric: order doesn't matter. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const THRESHOLDS = [3, 4.5, 7];

/**
 * Two decimals, rounded, except that a ratio just under a threshold is never
 * rounded up onto it (WCAG allows no rounding: 4.497 must read 4.49, not 4.50).
 */
export function formatRatio(raw: number): string {
  let r = Math.round(raw * 100) / 100;
  if (THRESHOLDS.some((t) => raw < t && r >= t)) r = Math.floor(raw * 100) / 100;
  return r.toFixed(2);
}

export interface Criterion {
  id: string;
  label: string;
  min: number;
}

export const CRITERIA: Criterion[] = [
  { id: 'aa-normal', label: 'AA normal text', min: 4.5 },
  { id: 'aa-large', label: 'AA large text', min: 3 },
  { id: 'aaa-normal', label: 'AAA normal text', min: 7 },
  { id: 'aaa-large', label: 'AAA large text', min: 4.5 },
  { id: 'ui', label: 'UI components', min: 3 },
];

/** Alpha-composite a colour over an opaque backdrop, rounded to 8 bits as a screen would show it. */
export function flatten(c: Rgba, under: Rgb): Rgb {
  const a = Math.min(1, Math.max(0, c.a));
  const mix = (top: number, bottom: number) => Math.round(top * a + bottom * (1 - a));
  return { r: mix(c.r, under.r), g: mix(c.g, under.g), b: mix(c.b, under.b) };
}

// ------------------------------------------------- APCA (draft, 0.0.98G-4g)

/** APCA screen luminance: a plain 2.4 power curve, not the piecewise sRGB one. */
export function apcaY({ r, g, b }: Rgb): number {
  const f = (c: number) => Math.pow(c / 255, 2.4);
  return 0.2126729 * f(r) + 0.7151522 * f(g) + 0.072175 * f(b);
}

/** APCA lightness contrast (Lc). Positive: dark text on light; negative: light on dark. */
export function apcaLc(text: Rgb, background: Rgb): number {
  const soft = (y: number) => (y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414));
  const ty = soft(apcaY(text));
  const by = soft(apcaY(background));
  if (Math.abs(by - ty) < 0.0005) return 0;
  if (by > ty) {
    const s = (Math.pow(by, 0.56) - Math.pow(ty, 0.57)) * 1.14;
    return s < 0.1 ? 0 : (s - 0.027) * 100;
  }
  const s = (Math.pow(by, 0.65) - Math.pow(ty, 0.62)) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
}

// ------------------------------------------------------------------- OKLCH

export interface Oklch {
  L: number;
  C: number;
  H: number;
}

/** sRGB to OKLCH as numbers (Björn Ottosson's OKLab matrices). */
export function rgbToOklchNum({ r, g, b }: Rgb): Oklch {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C: Math.hypot(A, B), H };
}

/** OKLCH to linear-light sRGB (may fall outside 0-1 when out of gamut). */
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

const encode = (x: number): number => {
  const v = Math.min(1, Math.max(0, x));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
};

/**
 * OKLCH to 8-bit sRGB. When the colour is outside sRGB, chroma is reduced
 * (binary search) until it fits, so lightness and hue are preserved.
 */
export function oklchToRgb(L: number, C: number, H: number): Rgb {
  const fits = (c: number) => oklchToLinear(L, c, H).every((v) => v >= -1e-7 && v <= 1 + 1e-7);
  let c = C;
  if (!fits(c)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  const [r, g, b] = oklchToLinear(L, c, H);
  return { r: Math.round(encode(r) * 255), g: Math.round(encode(g) * 255), b: Math.round(encode(b) * 255) };
}

export interface Suggestion {
  rgb: Rgb;
  ratio: number;
  /** OKLCH lightness before and after, 0-1 */
  fromL: number;
  toL: number;
}

/**
 * Nearest OKLCH lightness change (hue and chroma kept where the gamut allows)
 * that makes `ratioOf` reach `target`. Scans 0.001 steps up and down and keeps
 * the smaller move. Returns 'passes' if no change is needed, null if no
 * lightness of this hue reaches the target.
 */
export function suggestLightness(
  start: Rgb,
  ratioOf: (c: Rgb) => number,
  target: number
): Suggestion | 'passes' | null {
  if (ratioOf(start) >= target) return 'passes';
  const { L, C, H } = rgbToOklchNum(start);
  let best: (Suggestion & { move: number }) | null = null;
  for (const dir of [-1, 1]) {
    for (let step = 1; step <= 1000; step++) {
      const l = Math.min(1, Math.max(0, L + (dir * step) / 1000));
      const move = Math.abs(l - L);
      if (best && move >= best.move) break;
      const rgb = oklchToRgb(l, C, H);
      const ratio = ratioOf(rgb);
      if (ratio >= target) {
        // Report the lightness of the 8-bit colour actually suggested.
        best = { rgb, ratio, fromL: L, toL: rgbToOklchNum(rgb).L, move };
        break;
      }
      if (l === 0 || l === 1) break;
    }
  }
  if (!best) return null;
  return { rgb: best.rgb, ratio: best.ratio, fromL: best.fromL, toL: best.toL };
}

// ------------------------------------------------------- One evaluation

export interface Evaluation {
  text: Rgb;
  background: Rgb;
  ratio: number;
  ratioText: string;
  apca: number;
  passes: Record<string, boolean>;
}

/** Flatten any transparency, then measure. Text sits on the background; the background sits on white. */
export function evaluate(fg: Rgba, bg: Rgba): Evaluation {
  const background = flatten(bg, WHITE);
  const text = flatten(fg, background);
  const ratio = contrastRatio(text, background);
  const passes: Record<string, boolean> = {};
  for (const c of CRITERIA) passes[c.id] = ratio >= c.min;
  return { text, background, ratio, ratioText: formatRatio(ratio), apca: apcaLc(text, background), passes };
}

export const formatLc = (lc: number): string => (Math.abs(lc) < 0.05 ? '0.0' : lc.toFixed(1));

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="contrast-checker"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const fgInput = $<HTMLInputElement>('#cc-fg', root)!;
  const bgInput = $<HTMLInputElement>('#cc-bg', root)!;
  const fgPicker = $<HTMLInputElement>('#cc-fg-picker', root)!;
  const bgPicker = $<HTMLInputElement>('#cc-bg-picker', root)!;
  const errorEl = $('#cc-error', root)!;
  const swapBtn = $<HTMLButtonElement>('#cc-swap', root)!;
  const preview = $('#cc-preview', root)!;
  const ratioEl = $('#cc-ratio', root)!;
  const apcaEl = $('#cc-apca', root)!;
  const flatNote = $('#cc-flat-note', root)!;
  const copyBtn = $<HTMLButtonElement>('#cc-copy-summary', root)!;
  const targetSel = $<HTMLSelectElement>('#cc-target', root)!;

  // Parsing: the browser's own CSS engine decides what is a colour.
  // getComputedStyle gives exact rgb()/rgba() for legacy syntaxes; anything
  // it reports in another space (oklch, lab, color()) is read back from a
  // 1x1 canvas, which converts to sRGB for us.
  const probe = document.createElement('span');
  probe.hidden = true;
  root.appendChild(probe);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const KEYWORDS = /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i;

  function parse(raw: string): Rgba | null {
    let s = raw.trim();
    if (!s || s.length > 200 || KEYWORDS.test(s)) return null;
    // Accept bare hex pasted without the '#'.
    if (/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) s = `#${s}`;
    if (!CSS.supports('color', s)) return null;
    probe.style.color = '';
    probe.style.color = s;
    const computed = getComputedStyle(probe).color;
    const m = computed.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
    if (m) {
      const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      return {
        r: Math.round(Number(m[1])),
        g: Math.round(Number(m[2])),
        b: Math.round(Number(m[3])),
        a: Math.min(1, Math.max(0, alpha)),
      };
    }
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 };
  }

  const toPickerHex = (c: Rgb) => rgbToHex(c).toLowerCase();

  function describe(c: Rgba): string {
    const hex = rgbToHex(c);
    return c.a < 1 ? `${hex} at ${Math.round(c.a * 100)}% opacity` : hex;
  }

  let last: { fg: Rgba; bg: Rgba; ev: Evaluation } | null = null;

  function setBadge(el: HTMLElement, pass: boolean | null): void {
    if (pass === null) {
      el.textContent = '–';
      el.className = 'badge';
      return;
    }
    el.textContent = pass ? 'Pass' : 'Fail';
    el.className = `badge ${pass ? 'badge-ok' : 'badge-danger'}`;
  }

  function clearResults(): void {
    last = null;
    ratioEl.textContent = '–';
    apcaEl.textContent = '–';
    flatNote.textContent = '';
    for (const c of CRITERIA) setBadge($(`#cc-${c.id}`, root)!, null);
    copyBtn.disabled = true;
    renderSuggestions();
  }

  function render(syncPickers: boolean): void {
    const fgText = fgInput.value;
    const bgText = bgInput.value;
    const fg = parse(fgText);
    const bg = parse(bgText);
    const problems: string[] = [];
    if (!fgText.trim()) problems.push('Enter a text colour.');
    else if (!fg) problems.push(`Text colour "${fgText.trim().slice(0, 40)}" isn't a CSS colour the browser recognises.`);
    if (!bgText.trim()) problems.push('Enter a background colour.');
    else if (!bg) problems.push(`Background "${bgText.trim().slice(0, 40)}" isn't a CSS colour the browser recognises.`);
    errorEl.textContent = problems.join(' ');
    fgInput.setAttribute('aria-invalid', String(!fg));
    bgInput.setAttribute('aria-invalid', String(!bg));
    if (syncPickers) {
      if (fg) fgPicker.value = toPickerHex(fg);
      if (bg) bgPicker.value = toPickerHex(bg);
    }
    if (!fg || !bg) {
      clearResults();
      return;
    }

    const ev = evaluate(fg, bg);
    last = { fg, bg, ev };
    preview.style.color = rgbToHex(ev.text);
    preview.style.backgroundColor = rgbToHex(ev.background);
    ratioEl.textContent = `${ev.ratioText}:1`;
    apcaEl.textContent = formatLc(ev.apca);
    for (const c of CRITERIA) setBadge($(`#cc-${c.id}`, root)!, ev.passes[c.id]!);
    copyBtn.disabled = false;

    const notes: string[] = [];
    if (bg.a < 1) notes.push(`The background (${describe(bg)}) is blended onto white first, giving ${rgbToHex(ev.background)}.`);
    if (fg.a < 1) notes.push(`The text (${describe(fg)}) is blended onto the background, giving ${rgbToHex(ev.text)}.`);
    flatNote.textContent = notes.join(' ');
    renderSuggestions();
  }

  // ------------------------------------------------------------ Suggestions

  interface Slot {
    which: 'fg' | 'bg';
    swatch: HTMLElement;
    value: HTMLElement;
    detail: HTMLElement;
    use: HTMLButtonElement;
    copy: HTMLButtonElement;
    hex: string;
  }
  const slots: Slot[] = (['fg', 'bg'] as const).map((which) => ({
    which,
    swatch: $(`#cc-sug-${which}-swatch`, root)!,
    value: $(`#cc-sug-${which}`, root)!,
    detail: $(`#cc-sug-${which}-detail`, root)!,
    use: $<HTMLButtonElement>(`#cc-sug-${which}-use`, root)!,
    copy: $<HTMLButtonElement>(`#cc-sug-${which}-copy`, root)!,
    hex: '',
  }));

  function renderSuggestions(): void {
    const target = Number(targetSel.value);
    for (const slot of slots) {
      slot.hex = '';
      slot.use.disabled = true;
      slot.copy.disabled = true;
      slot.swatch.style.backgroundColor = 'transparent';
      if (!last) {
        slot.value.textContent = '–';
        slot.detail.textContent = '';
        continue;
      }
      const { ev, fg } = last;
      // Text suggestions are solid colours measured on the current background.
      // Background suggestions re-blend any see-through text on each candidate.
      const result =
        slot.which === 'fg'
          ? suggestLightness(ev.text, (c) => contrastRatio(c, ev.background), target)
          : suggestLightness(ev.background, (c) => contrastRatio(flatten(fg, c), c), target);
      if (result === 'passes') {
        slot.value.textContent = `Already ${ev.ratioText}:1`;
        slot.detail.textContent = `meets ${target}:1`;
        slot.swatch.style.backgroundColor = rgbToHex(slot.which === 'fg' ? ev.text : ev.background);
        continue;
      }
      if (!result) {
        slot.value.textContent = 'Not reachable';
        slot.detail.textContent =
          slot.which === 'fg'
            ? `no lightness reaches ${target}:1 on this background`
            : `no background lightness reaches ${target}:1 with this text`;
        continue;
      }
      const hex = rgbToHex(result.rgb);
      const darker = result.toL < result.fromL;
      slot.hex = hex;
      slot.value.textContent = hex;
      slot.detail.textContent = `${darker ? 'darker' : 'lighter'}, OKLCH L ${(result.fromL * 100).toFixed(1)}% to ${(result.toL * 100).toFixed(1)}%, ${formatRatio(result.ratio)}:1`;
      slot.swatch.style.backgroundColor = hex;
      slot.use.disabled = false;
      slot.copy.disabled = false;
    }
  }

  for (const slot of slots) {
    slot.use.addEventListener('click', () => {
      if (!slot.hex) return;
      const input = slot.which === 'fg' ? fgInput : bgInput;
      input.value = slot.hex;
      render(true);
      input.focus();
    });
    slot.copy.addEventListener('click', () => {
      if (slot.hex) void copyText(slot.hex);
    });
  }

  // ------------------------------------------------------------------ Wiring

  onInput(fgInput, () => render(true), 60);
  onInput(bgInput, () => render(true), 60);
  fgPicker.addEventListener('input', () => {
    fgInput.value = fgPicker.value.toUpperCase();
    render(false);
  });
  bgPicker.addEventListener('input', () => {
    bgInput.value = bgPicker.value.toUpperCase();
    render(false);
  });
  targetSel.addEventListener('change', renderSuggestions);

  swapBtn.addEventListener('click', () => {
    const t = fgInput.value;
    fgInput.value = bgInput.value;
    bgInput.value = t;
    render(true);
  });

  copyBtn.addEventListener('click', () => {
    if (!last) return;
    const { fg, bg, ev } = last;
    const verdicts = CRITERIA.map((c) => `${c.label} (${c.min}:1) ${ev.passes[c.id] ? 'pass' : 'fail'}`).join('; ');
    void copyText(
      `Text ${describe(fg)} on ${describe(bg)}: contrast ${ev.ratioText}:1. ${verdicts}. APCA Lc ${formatLc(ev.apca)} (draft method).`
    );
  });

  render(true);
}
