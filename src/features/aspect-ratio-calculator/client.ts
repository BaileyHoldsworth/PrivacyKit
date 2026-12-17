import { $, $$ } from '../../lib/dom';

/*
 * Aspect ratio calculator: simplify a width and height to a ratio, and solve
 * for a missing side at a locked ratio. Pure maths is exported so Ui.astro
 * can render the defaults at build time.
 */

const MAX_VALUE = 1e9;

/** Parse a positive size or ratio term: "1920", "1,920", "1.85", "1,85". Returns null if empty, NaN if invalid. */
export function parsePositive(raw: string): number | null {
  let s = raw.trim().replace(/[\s  _']/g, '');
  if (!s) return null;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d+$/.test(s)) s = s.replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const n = Number(s);
  return n > 0 && n <= MAX_VALUE ? n : NaN;
}

export function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Decimal places in a number as typed (capped at 6). */
function places(x: number): number {
  const s = String(x);
  if (s.includes('e')) return 6;
  const i = s.indexOf('.');
  return i < 0 ? 0 : Math.min(6, s.length - i - 1);
}

/** Simplify w:h to whole numbers in lowest terms, e.g. 1920 x 1080 to 16:9, 1.85 x 1 to 37:20. */
export function simplify(w: number, h: number): { a: number; b: number; divisor: number; scale: number } {
  const scale = 10 ** Math.max(places(w), places(h));
  const W = Math.round(w * scale);
  const H = Math.round(h * scale);
  const g = gcd(W, H);
  return { a: W / g, b: H / g, divisor: g, scale };
}

/** Names people use for ratios whose reduced form looks unfamiliar. */
const ALIASES: Record<string, string> = {
  '8:5': '16:10',
  '64:27': '21:9 (ultrawide)',
  '43:18': '21:9 (ultrawide)',
  '37:20': '1.85:1 (cinema flat)',
  '239:100': '2.39:1 (cinema scope)',
  '12:5': '2.40:1 (scope)',
  '256:135': 'DCI 4K (1.90:1)',
  '5:8': '10:16',
};

export const STANDARDS: { name: string; v: number }[] = [
  { name: '1:1', v: 1 },
  { name: '5:4', v: 5 / 4 },
  { name: '4:3', v: 4 / 3 },
  { name: '3:2', v: 3 / 2 },
  { name: '16:10', v: 1.6 },
  { name: '5:3', v: 5 / 3 },
  { name: '16:9', v: 16 / 9 },
  { name: '1.85:1', v: 1.85 },
  { name: '2:1', v: 2 },
  { name: '21:9', v: 21 / 9 },
  { name: '2.39:1', v: 2.39 },
  { name: '32:9', v: 32 / 9 },
];

function flip(name: string): string {
  const [a, b] = name.split(':');
  return `${b}:${a}`;
}

/** The common ratio closest to w:h, with the relative difference. */
export function nearest(w: number, h: number): { name: string; diff: number } {
  const r = w / h;
  const portrait = r < 1;
  const x = portrait ? 1 / r : r;
  let best = STANDARDS[0]!;
  for (const s of STANDARDS) if (Math.abs(Math.log(x / s.v)) < Math.abs(Math.log(x / best.v))) best = s;
  return { name: portrait && best.v !== 1 ? flip(best.name) : best.name, diff: x / best.v - 1 };
}

export interface FindResult {
  ratio: string;
  decimal: string;
  alias: string;
  orientation: string;
  pixels: string;
  divisor: string;
}

const fmt = (n: number, d = 4) => String(Number(n.toFixed(d)));

export function describeRatio(w: number, h: number): FindResult {
  const { a, b, divisor, scale } = simplify(w, h);
  const key = `${a}:${b}`;
  const r = w / h;
  let alias = ALIASES[key] ?? '';
  if (!alias) {
    const n = nearest(w, h);
    const exactName = n.name.replace(/\s.*/, '');
    if (Math.abs(n.diff) < 1e-9) alias = exactName === key ? '' : n.name;
    else if (Math.abs(n.diff) < 0.02) {
      const pct = Math.abs(n.diff * 100);
      const wide = (r >= 1) === n.diff > 0;
      alias = `close to ${n.name} (${pct < 0.01 ? '<0.01' : pct.toFixed(2)}% ${wide ? 'wider' : 'narrower'})`;
    }
  }
  const integers = Number.isInteger(w) && Number.isInteger(h);
  return {
    ratio: key,
    decimal: r >= 1 ? `${fmt(r)}:1` : `1:${fmt(1 / r)}`,
    alias,
    orientation: r > 1 ? 'Landscape' : r < 1 ? 'Portrait' : 'Square',
    pixels: integers ? `${fmt((w * h) / 1e6, 2)} MP` : '–',
    divisor: scale === 1 ? String(divisor) : `${fmt(divisor / scale, 6)}`,
  };
}

/** Solve the missing side at ratio rw:rh. Rounds to whole (or even) pixels. */
export function solve(
  rw: number,
  rh: number,
  known: number,
  side: 'w' | 'h',
  even: boolean
): { exact: number; rounded: number; formula: string } {
  const exact = side === 'w' ? (known * rh) / rw : (known * rw) / rh;
  const rounded = even ? Math.max(2, Math.round(exact / 2) * 2) : Math.max(1, Math.round(exact));
  const formula =
    side === 'w'
      ? `${fmt(known, 6)} × ${fmt(rh, 6)} ÷ ${fmt(rw, 6)} = ${fmt(exact, 3)}`
      : `${fmt(known, 6)} × ${fmt(rw, 6)} ÷ ${fmt(rh, 6)} = ${fmt(exact, 3)}`;
  return { exact, rounded, formula };
}

export const PRESETS: [string, number, number][] = [
  ['16:9', 16, 9],
  ['4:3', 4, 3],
  ['21:9', 21, 9],
  ['1:1', 1, 1],
  ['4:5', 4, 5],
  ['9:16', 9, 16],
  ['3:2', 3, 2],
  ['1.85:1', 1.85, 1],
  ['2.39:1', 2.39, 1],
];

/** Inline style for a preview box; CSS caps its height via --maxh. */
export function previewStyle(w: number, h: number): string {
  return `aspect-ratio: ${fmt(w, 6)} / ${fmt(h, 6)}; --r: ${fmt(w / h, 6)}`;
}

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="aspect-ratio-calculator"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const fw = $<HTMLInputElement>('#ar-find-w', root);
  if (!fw) return;
  const fh = $<HTMLInputElement>('#ar-find-h', root)!;
  const fErr = $('#ar-find-error', root)!;
  const fRatio = $('#ar-find-ratio', root)!;
  const fAlias = $('#ar-find-alias', root)!;
  const fDecimal = $('#ar-find-decimal', root)!;
  const fOrient = $('#ar-find-orient', root)!;
  const fPixels = $('#ar-find-pixels', root)!;
  const fDivisor = $('#ar-find-divisor', root)!;
  const fPreview = $('#ar-find-preview', root)!;
  const fCopy = $<HTMLButtonElement>('#ar-find-copy', root)!;
  const useBtn = $<HTMLButtonElement>('#ar-use', root)!;

  const rw = $<HTMLInputElement>('#ar-rw', root)!;
  const rh = $<HTMLInputElement>('#ar-rh', root)!;
  const sw = $<HTMLInputElement>('#ar-sw', root)!;
  const sh = $<HTMLInputElement>('#ar-sh', root)!;
  const evenBox = $<HTMLInputElement>('#ar-even', root)!;
  const sErr = $('#ar-solve-error', root)!;
  const sOut = $('#ar-solve-out', root)!;
  const sFormula = $('#ar-solve-formula', root)!;
  const sPreview = $('#ar-solve-preview', root)!;
  const sPreviewLabel = $('#ar-solve-preview-label', root)!;
  const sCopy = $<HTMLButtonElement>('#ar-solve-copy', root)!;
  const presets = $$<HTMLButtonElement>('[data-ar-preset]', root);

  let lastSide: 'w' | 'h' = 'w';
  let found: { a: number; b: number } | null = null;

  function invalid(el: HTMLInputElement, bad: boolean): void {
    el.setAttribute('aria-invalid', String(bad));
  }

  function runFind(): void {
    const w = parsePositive(fw.value);
    const h = parsePositive(fh.value);
    invalid(fw, Number.isNaN(w));
    invalid(fh, Number.isNaN(h));
    if (w === null || h === null || Number.isNaN(w) || Number.isNaN(h)) {
      fErr.textContent =
        w === null || h === null ? '' : 'Enter positive numbers up to 1,000,000,000, such as 1920 or 1.85.';
      for (const el of [fRatio, fDecimal, fOrient, fPixels, fDivisor]) el.textContent = '–';
      fAlias.textContent = w === null || h === null ? 'Enter both a width and a height.' : '';
      fCopy.disabled = true;
      useBtn.disabled = true;
      found = null;
      return;
    }
    fErr.textContent = '';
    const r = describeRatio(w, h);
    fRatio.textContent = r.ratio;
    fAlias.textContent = r.alias ? (r.alias.startsWith('close') ? `Not a standard ratio, ${r.alias}.` : `Usually called ${r.alias}.`) : '';
    fDecimal.textContent = r.decimal;
    fOrient.textContent = r.orientation;
    fPixels.textContent = r.pixels;
    fDivisor.textContent = r.divisor;
    fPreview.setAttribute('style', previewStyle(w, h));
    fCopy.disabled = false;
    useBtn.disabled = false;
    const s = simplify(w, h);
    found = { a: s.a, b: s.b };
  }

  function runSolve(): void {
    const a = parsePositive(rw.value);
    const b = parsePositive(rh.value);
    invalid(rw, Number.isNaN(a));
    invalid(rh, Number.isNaN(b));
    for (const p of presets) {
      const [, pa, pb] = PRESETS.find((x) => x[0] === p.dataset.arPreset)!;
      const on = a === pa && b === pb;
      p.setAttribute('aria-pressed', String(on));
      p.classList.toggle('btn-primary', on);
    }
    const knownEl = lastSide === 'w' ? sw : sh;
    const otherEl = lastSide === 'w' ? sh : sw;
    const known = parsePositive(knownEl.value);
    invalid(knownEl, Number.isNaN(known));
    invalid(otherEl, false);
    sw.classList.toggle('ar-computed', lastSide === 'h');
    sh.classList.toggle('ar-computed', lastSide === 'w');
    if (a === null || b === null || Number.isNaN(a) || Number.isNaN(b)) {
      sErr.textContent = a === null || b === null ? 'Enter both parts of the ratio, such as 16 and 9.' : 'Ratio parts must be positive numbers, such as 16 and 9 or 2.39 and 1.';
      sOut.textContent = '–';
      sFormula.textContent = '';
      sCopy.disabled = true;
      return;
    }
    sPreview.setAttribute('style', previewStyle(a, b));
    sPreviewLabel.textContent = `${rw.value.trim()}:${rh.value.trim()}`;
    if (known === null || Number.isNaN(known)) {
      sErr.textContent = known === null ? '' : 'Sizes must be positive numbers up to 1,000,000,000.';
      sOut.textContent = '–';
      sFormula.textContent = known === null ? `Type a ${lastSide === 'w' ? 'width' : 'height'} to get the ${lastSide === 'w' ? 'height' : 'width'}.` : '';
      otherEl.value = '';
      sCopy.disabled = true;
      return;
    }
    sErr.textContent = '';
    const res = solve(a, b, known, lastSide, evenBox.checked);
    otherEl.value = String(res.rounded);
    const W = lastSide === 'w' ? known : res.rounded;
    const H = lastSide === 'w' ? res.rounded : known;
    sOut.textContent = `${fmt(W, 3)} × ${fmt(H, 3)}`;
    const exactInt = Math.abs(res.exact - res.rounded) < 1e-9;
    sFormula.textContent = exactInt
      ? res.formula
      : `${res.formula}, rounded to ${res.rounded}${evenBox.checked ? ' (nearest even number)' : ''}`;
    sCopy.disabled = false;
  }

  fw.addEventListener('input', runFind);
  fh.addEventListener('input', runFind);
  for (const el of [rw, rh]) el.addEventListener('input', runSolve);
  sw.addEventListener('input', () => {
    lastSide = 'w';
    runSolve();
  });
  sh.addEventListener('input', () => {
    lastSide = 'h';
    runSolve();
  });
  evenBox.addEventListener('change', runSolve);
  for (const p of presets) {
    p.addEventListener('click', () => {
      const [, a, b] = PRESETS.find((x) => x[0] === p.dataset.arPreset)!;
      rw.value = String(a);
      rh.value = String(b);
      runSolve();
    });
  }
  useBtn.addEventListener('click', () => {
    if (!found) return;
    rw.value = String(found.a);
    rh.value = String(found.b);
    const w = parsePositive(fw.value);
    if (w) {
      sw.value = fw.value.trim();
      lastSide = 'w';
    }
    runSolve();
    rw.focus();
  });

  for (const el of presets) el.disabled = false;
  runFind();
  runSolve();
}
