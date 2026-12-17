import { $, $$ } from '../../lib/dom';

/*
 * Six percentage calculators sharing one parser and one formatter. The pure
 * functions are exported so Ui.astro can render the default answers at build
 * time; the DOM wiring at the bottom re-renders them in the visitor's locale.
 */

// ------------------------------------------------------------- Numbers

/** Strip binary floating-point noise: 0.1 + 0.2 becomes 0.3, not 0.30000000000000004. */
export function clean(x: number): number {
  if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : x;
  return Number(x.toPrecision(15));
}

/**
 * Round half away from zero to `dp` decimal places, working on the decimal
 * digits rather than the binary value, so 1.005 rounds to 1.01 (plain
 * Math.round(1.005 * 100) gives 1.00 because 1.005 is stored as 1.00499...).
 */
export function roundTo(x: number, dp: number): number {
  if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : x;
  const [mant, exp] = x.toExponential(14).split('e') as [string, string];
  const shifted = Number(`${mant}e${Number(exp) + dp}`);
  // Past 2^53 every double is already a whole number at this scale.
  if (Math.abs(shifted) >= 9e15) return clean(x);
  const r = Math.sign(shifted) * Math.round(Math.abs(shifted));
  if (r === 0) return 0;
  return Number(`${r}e-${dp}`);
}

/** The decimal mark the visitor's locale uses ("." or ","). */
export function localeDecimal(locale?: string): string {
  const part = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal');
  return part?.value ?? '.';
}

function validGroups(s: string, sep: string): boolean {
  const g = s.split(sep);
  return /^\d{1,3}$/.test(g[0]!) && g.slice(1).every((x) => /^\d{3}$/.test(x));
}

/**
 * Parse a typed number leniently: "1,234.5", "1.234,5", "1 234,5", "-12",
 * "15%", "2.5e3". A lone separator is read as the decimal mark unless it is
 * not the locale's decimal mark and sits exactly where a thousands separator
 * would ("1,500" in English). Returns null for an empty box, NaN if invalid.
 */
export function parseNumber(raw: string, decimalMark = '.'): number | null {
  const s = raw
    .trim()
    .replace(/[\s  '’_]/g, '')
    .replace(/^[−–]/, '-')
    .replace(/%$/, '');
  if (s === '') return null;
  const m = s.match(/^([+-]?)([\d.,]+)(?:[eE]([+-]?\d+))?$/);
  if (!m) return NaN;
  const body = m[2]!;
  const dots = body.split('.').length - 1;
  const commas = body.split(',').length - 1;
  let whole = body;
  let frac = '';
  if (dots && commas) {
    const dec = body.lastIndexOf('.') > body.lastIndexOf(',') ? '.' : ',';
    const grp = dec === '.' ? ',' : '.';
    const pieces = body.split(dec);
    if (pieces.length !== 2 || !validGroups(pieces[0]!, grp)) return NaN;
    whole = pieces[0]!.split(grp).join('');
    frac = pieces[1]!;
    if (frac.includes(grp)) return NaN;
  } else if (dots || commas) {
    const sep = dots ? '.' : ',';
    const pieces = body.split(sep);
    if (pieces.length > 2) {
      if (!validGroups(body, sep)) return NaN;
      whole = pieces.join('');
    } else {
      const [a, b] = pieces as [string, string];
      const looksGrouped = sep !== decimalMark && /^[1-9]\d{0,2}$/.test(a) && /^\d{3}$/.test(b);
      if (looksGrouped) whole = a + b;
      else {
        whole = a;
        frac = b;
      }
    }
  }
  if (whole === '' && frac === '') return NaN;
  const n = Number(`${m[1]}${whole || '0'}.${frac || '0'}e${m[3] ?? '0'}`);
  return Number.isFinite(n) ? n : NaN;
}

// ------------------------------------------------------------ Formatting

export interface Fmt {
  /** An input echoed back in a formula: exact, up to 15 significant digits. */
  num(x: number): string;
  /** A result rounded to the chosen places; approx is true if rounding changed it. */
  res(x: number): { text: string; approx: boolean };
}

export function makeFmt(locale: string | undefined, dp: number): Fmt {
  const echo = new Intl.NumberFormat(locale, { maximumSignificantDigits: 15 });
  const fixed = new Intl.NumberFormat(locale, { maximumFractionDigits: dp });
  const tiny = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 });
  const sci = new Intl.NumberFormat(locale, { notation: 'scientific', maximumSignificantDigits: 8 });
  return {
    num: (x) => echo.format(clean(x)),
    res(x) {
      const c = clean(x);
      if (c === 0) return { text: fixed.format(0), approx: false };
      if (Math.abs(c) >= 1e15) {
        return { text: sci.format(c), approx: Number(c.toPrecision(8)) !== c };
      }
      const r = roundTo(c, dp);
      // Too small for the chosen places: show three significant digits rather than a bare 0.
      if (r === 0) return { text: tiny.format(c), approx: Number(c.toPrecision(3)) !== c };
      return { text: fixed.format(r), approx: r !== c };
    },
  };
}

/** Wrap negatives in brackets where they follow an operator. */
function par(f: Fmt, x: number): string {
  return x < 0 ? `(${f.num(x)})` : f.num(x);
}

// ----------------------------------------------------------- Calculators

export type CalcId = 'of' | 'what' | 'change' | 'apply' | 'diff' | 'reverse';
export type Dir = 'up' | 'down';

export interface Answer {
  main: string;
  tail?: string;
  formula: string;
  note?: string;
}
export type Outcome = Answer | { error: string };

const eq = (approx: boolean) => (approx ? '≈' : '=');
const signed = (f: Fmt, x: number) => {
  const t = f.res(Math.abs(x)).text;
  return x > 0 ? `+${t}` : x < 0 ? `−${t}` : t;
};

/** p% of n */
export function calcOf(f: Fmt, p: number, n: number): Outcome {
  const r = f.res((p * n) / 100);
  return { main: r.text, formula: `${par(f, p)} ÷ 100 × ${par(f, n)} ${eq(r.approx)} ${r.text}` };
}

/** a is what percent of b */
export function calcWhat(f: Fmt, a: number, b: number): Outcome {
  if (b === 0) return { error: 'A share of 0 is undefined. Enter a second number other than 0.' };
  const r = f.res((a / b) * 100);
  return { main: `${r.text}%`, formula: `${par(f, a)} ÷ ${par(f, b)} × 100 ${eq(r.approx)} ${r.text}%` };
}

/** Percentage change from a to b */
export function calcChange(f: Fmt, a: number, b: number): Outcome {
  if (a === 0) {
    return {
      error: `A change from 0 has no percentage, because any amount is infinitely large next to nothing. The plain difference is ${signed(f, b)}.`,
    };
  }
  const v = ((b - a) / Math.abs(a)) * 100;
  const r = f.res(Math.abs(v));
  const rv = f.res(v);
  const tail = clean(v) > 0 ? 'increase' : clean(v) < 0 ? 'decrease' : 'no change';
  const denom = a < 0 ? `|${f.num(a)}|` : f.num(a);
  let note = `Difference: ${signed(f, b - a)}.`;
  if (a < 0) note += ' The start is negative, so the change is divided by its size, which keeps a rise reading as an increase.';
  return {
    main: `${r.text}%`,
    tail,
    formula: `(${par(f, b)} − ${par(f, a)}) ÷ ${denom} × 100 ${eq(rv.approx)} ${rv.text}%`,
    note,
  };
}

/** Increase or decrease n by p% */
export function calcApply(f: Fmt, n: number, p: number, dir: Dir): Outcome {
  const factor = dir === 'up' ? (100 + p) / 100 : (100 - p) / 100;
  const v = (n * (dir === 'up' ? 100 + p : 100 - p)) / 100;
  const r = f.res(v);
  const op = dir === 'up' ? '+' : '−';
  return {
    main: r.text,
    formula: `${par(f, n)} × (1 ${op} ${par(f, p)} ÷ 100) = ${par(f, n)} × ${par(f, factor)} ${eq(r.approx)} ${r.text}`,
    note: `${dir === 'up' ? 'Added' : 'Taken off'}: ${f.res(Math.abs(v - n)).text}.`,
  };
}

/** Percentage difference between a and b (relative to their average) */
export function calcDiff(f: Fmt, a: number, b: number): Outcome {
  const mean = (a + b) / 2;
  if (clean(mean) === 0) {
    return { error: 'The two numbers average to 0, so a percentage difference is undefined. Try percentage change instead.' };
  }
  const v = (Math.abs(a - b) / Math.abs(mean)) * 100;
  const r = f.res(v);
  const meanText = mean < 0 ? `|(${f.num(a)} + ${par(f, b)}) ÷ 2|` : `((${f.num(a)} + ${par(f, b)}) ÷ 2)`;
  return {
    main: `${r.text}%`,
    formula: `|${f.num(a)} − ${par(f, b)}| ÷ ${meanText} × 100 ${eq(r.approx)} ${r.text}%`,
    note:
      a < 0 || b < 0
        ? 'Percentage difference is meant for two positive amounts; with a negative value the average can make the figure misleading.'
        : `Average of the two: ${f.res(mean).text}.`,
  };
}

/** f is p% more (or less) than what? */
export function calcReverse(f: Fmt, final: number, p: number, dir: Dir): Outcome {
  const k = dir === 'up' ? 100 + p : 100 - p;
  if (clean(k) === 0) {
    return { error: 'A 100% decrease leaves 0 from any starting number, so the original cannot be recovered.' };
  }
  const v = (final * 100) / k;
  const r = f.res(v);
  const op = dir === 'up' ? '+' : '−';
  return {
    main: r.text,
    formula: `${par(f, final)} ÷ (1 ${op} ${par(f, p)} ÷ 100) = ${par(f, final)} ÷ ${par(f, k / 100)} ${eq(r.approx)} ${r.text}`,
    note: `The ${f.num(p)}% ${dir === 'up' ? 'increase added' : 'decrease removed'} ${f.res(Math.abs(final - v)).text}.`,
  };
}

/** Default values shown before anyone types (also rendered at build time). */
export const DEFAULTS = {
  of: { a: '15', b: '240' },
  what: { a: '18', b: '72' },
  change: { a: '80', b: '92' },
  apply: { a: '240', b: '15', dir: 'up' as Dir },
  diff: { a: '80', b: '92' },
  reverse: { a: '132', b: '10', dir: 'up' as Dir },
};

/** Run one calculator from raw strings. */
export function evaluate(
  id: CalcId,
  rawA: string,
  rawB: string,
  dir: Dir,
  f: Fmt,
  decimalMark = '.'
): Outcome | null {
  const a = parseNumber(rawA, decimalMark);
  const b = parseNumber(rawB, decimalMark);
  if (a === null || b === null) return null;
  if (Number.isNaN(a) || Number.isNaN(b)) {
    const bad = Number.isNaN(a) ? rawA : rawB;
    return { error: `"${bad.trim().slice(0, 24)}" isn't a number this calculator can read. Use digits with an optional decimal point, like 12.5.` };
  }
  switch (id) {
    case 'of':
      return calcOf(f, a, b);
    case 'what':
      return calcWhat(f, a, b);
    case 'change':
      return calcChange(f, a, b);
    case 'apply':
      return calcApply(f, a, b, dir);
    case 'diff':
      return calcDiff(f, a, b);
    case 'reverse':
      return calcReverse(f, a, b, dir);
  }
}

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="percentage-calculator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const dpSel = $<HTMLSelectElement>('#pct-dp', root);
  if (!dpSel) return;
  const decimalMark = localeDecimal();
  const sections = $$<HTMLElement>('[data-pct]', root);

  function render(sec: HTMLElement, f: Fmt): void {
    const id = sec.dataset.pct as CalcId;
    const a = $<HTMLInputElement>(`#pct-${id}-a`, sec)!;
    const b = $<HTMLInputElement>(`#pct-${id}-b`, sec)!;
    const dirSel = $<HTMLSelectElement>(`#pct-${id}-dir`, sec);
    const out = $(`#pct-${id}-out`, sec)!;
    const formula = $(`#pct-${id}-formula`, sec)!;
    const note = $(`#pct-${id}-note`, sec);
    const error = $(`#pct-${id}-error`, sec)!;
    const copy = $<HTMLButtonElement>(`#pct-${id}-copy`, sec)!;

    const result = evaluate(id, a.value, b.value, (dirSel?.value as Dir) ?? 'up', f, decimalMark);
    const failed = !result || 'error' in result;
    error.textContent = result && 'error' in result ? result.error : '';
    a.setAttribute('aria-invalid', String(Number.isNaN(parseNumber(a.value, decimalMark))));
    b.setAttribute('aria-invalid', String(Number.isNaN(parseNumber(b.value, decimalMark))));
    copy.disabled = failed;
    out.replaceChildren();
    if (failed) {
      out.textContent = '–';
      formula.textContent = result ? '' : 'Fill in both boxes to see the answer.';
      if (note) note.textContent = '';
      return;
    }
    out.append(result.main);
    if (result.tail) {
      const tail = document.createElement('span');
      tail.className = 'pct-tail';
      tail.textContent = ` ${result.tail}`;
      out.append(tail);
    }
    formula.textContent = result.formula;
    if (note) note.textContent = result.note ?? '';
  }

  const fmt = () => makeFmt(undefined, Number(dpSel.value));
  const renderAll = () => {
    const f = fmt();
    for (const sec of sections) render(sec, f);
  };

  for (const sec of sections) {
    sec.addEventListener('input', () => render(sec, fmt()));
    sec.addEventListener('change', () => render(sec, fmt()));
  }
  dpSel.addEventListener('change', renderAll);
  renderAll();
}
