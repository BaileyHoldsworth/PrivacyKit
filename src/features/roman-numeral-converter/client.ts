import { $ } from '../../lib/dom';

/*
 * Roman numeral converter, both directions. Numerals are validated strictly
 * against the standard subtractive form, with a specific reason for each
 * rejection. Optional vinculum (overline) notation multiplies the
 * overlined part by 1,000 for numbers up to 3,999,999.
 */

export const MAX_STANDARD = 3999;
export const MAX_VINCULUM = 3_999_999;
export const OVERLINE = '̅';

const VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
const TABLE: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

function greedy(n: number): string {
  let out = '';
  let rest = n;
  for (const [v, sym] of TABLE) {
    while (rest >= v) {
      out += sym;
      rest -= v;
    }
  }
  return out;
}

/** Standard form for 1 to 3,999, split by decimal place: 2026 gives MM, XX, VI. */
export function toRomanParts(n: number): [string, number][] {
  const parts: [string, number][] = [];
  for (const place of [1000, 100, 10, 1]) {
    const d = place === 1000 ? Math.floor(n / 1000) : Math.floor(n / place) % 10;
    if (d) parts.push([greedy(d * place), d * place]);
  }
  return parts;
}

export function toRoman(n: number): string {
  return toRomanParts(n)
    .map((p) => p[0])
    .join('');
}

const over = (s: string) => s.split('').map((c) => c + OVERLINE).join('');

/** Number to numeral. With vinculum, the thousands are overlined for n >= 4,000. */
export function numberToRoman(n: number, vinculum: boolean): { text: string; parts: [string, number][] } | { error: string } {
  if (!Number.isInteger(n)) return { error: 'Roman numerals only write whole numbers; there is no standard way to write fractions or decimals.' };
  if (n === 0) return { error: 'There is no Roman numeral for zero. Medieval writers who needed one used the word nulla, sometimes shortened to N.' };
  if (n < 0) return { error: 'Roman numerals have no negative numbers.' };
  if (n <= MAX_STANDARD) {
    const parts = toRomanParts(n);
    return { text: parts.map((p) => p[0]).join(''), parts };
  }
  if (!vinculum) {
    return { error: `Standard numerals stop at 3,999 (MMMCMXCIX). Tick "Use overlines" to write numbers up to ${MAX_VINCULUM.toLocaleString('en-AU')}.` };
  }
  if (n > MAX_VINCULUM) return { error: `Even with overlines the largest number is ${MAX_VINCULUM.toLocaleString('en-AU')}.` };
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const parts: [string, number][] = toRomanParts(thousands).map(([s, v]) => [over(s), v * 1000]);
  if (rest) parts.push(...toRomanParts(rest));
  return { text: parts.map((p) => p[0]).join(''), parts };
}

/** Lenient left-to-right value (subtract a symbol smaller than the next), used to guess what was meant. */
function lenientValue(s: string): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const v = VALUES[s[i]!]!;
    const next = i + 1 < s.length ? VALUES[s[i + 1]!]! : 0;
    total += v < next ? -v : v;
  }
  return total;
}

const ALLOWED_PAIRS = new Set(['IV', 'IX', 'XL', 'XC', 'CD', 'CM']);
const fmtN = (n: number) => n.toLocaleString('en-AU');

/**
 * Explain why a plain (non-overlined) numeral isn't standard, or return null
 * if it is. `max` is the highest value the plain part may reach.
 */
export function explainInvalid(s: string, max = MAX_STANDARD, suggest = true): string | null {
  const bad = s.match(/[^IVXLCDM]/);
  if (bad) return `"${bad[0]}" isn't a Roman numeral symbol. Only I, V, X, L, C, D and M are used.`;
  const guess = lenientValue(s);
  const said = (n: number) => (suggest && n >= 1 && n <= MAX_STANDARD ? ` ${fmtN(n)} is written ${toRoman(n)}.` : '');
  const meant = said(guess);

  const fiveRun = s.match(/([VLD])\1/);
  if (fiveRun) {
    const c = fiveRun[1]!;
    const dbl = { V: 'X', L: 'C', D: 'M' }[c]!;
    return `${c} is never repeated, because ${c}${c} would just be ${dbl}.${meant}`;
  }
  const run = s.match(/([IXCM])\1{3,}/);
  if (run) {
    const c = run[1]!;
    if (c === 'M') return `Standard numerals allow at most three Ms, so the largest is MMMCMXCIX (3,999). From 4,000 up, the thousands are written with overlines, such as I̅V̅ for 4,000.`;
    return `${c} can appear at most three times in a row. ${c.repeat(4)} is written ${toRoman(VALUES[c]! * 4)} in the standard subtractive form.${meant && run[0] !== s ? meant : ''}`;
  }
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i]!;
    const b = s[i + 1]!;
    if (VALUES[a]! >= VALUES[b]!) continue;
    const pair = a + b;
    if (a === 'V' || a === 'L' || a === 'D') {
      return `${a} is never placed before a larger symbol to subtract; only I, X and C can be. ${pair} breaks that rule.${meant}`;
    }
    if (!ALLOWED_PAIRS.has(pair)) {
      const allowed = { I: 'V and X', X: 'L and C', C: 'D and M' }[a]!;
      return `${a} can only be subtracted from ${allowed}, the next two symbols up. ${pair} skips too far.${meant}`;
    }
    if (i > 0 && s[i - 1] === a) {
      // Count the whole run being subtracted: IIX was probably meant as 8.
      let j = i;
      while (j > 0 && s[j - 1] === a) j--;
      const intended = lenientValue(s.slice(0, j)) + VALUES[b]! - (i + 1 - j) * VALUES[a]! + lenientValue(s.slice(i + 2));
      return `Only one symbol may be subtracted at a time, so ${s.slice(j, i + 2)} isn't valid.${said(intended)}`;
    }
    if (i > 0 && VALUES[s[i - 1]!]! < VALUES[b]! && s[i - 1] !== a) {
      return `Symbols must run from largest to smallest apart from subtractive pairs, and ${s.slice(i - 1, i + 2)} doesn't.${meant}`;
    }
  }
  if (guess > max) return `This adds up to ${fmtN(guess)}, above the limit of ${fmtN(max)} for this part.`;
  if (guess < 1 || toRoman(guess) !== s) {
    return `The symbols are out of the standard order. Each number has exactly one standard spelling.${meant}`;
  }
  return null;
}

/** Numeral to number, strictly. Accepts combining overlines (or "_" before a letter) for the thousands part. */
export function romanToNumber(
  raw: string,
  vinculum: boolean
): { value: number; parts: [string, number][]; canonical: string } | { error: string } | null {
  let s = raw.normalize('NFD').replace(/\s+/g, '').toUpperCase();
  if (!s) return null;
  // Convert "_X" to X with an overline, and accept a macron in place of an overline.
  s = s.replace(/_([A-Z])/g, `$1${OVERLINE}`).replace(/̄/g, OVERLINE);
  // Split into overlined and plain symbols.
  const symbols: { c: string; o: boolean }[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === OVERLINE) {
      if (!symbols.length) return { error: 'An overline must follow a letter.' };
      symbols[symbols.length - 1]!.o = true;
      continue;
    }
    symbols.push({ c, o: false });
  }
  const hasOver = symbols.some((x) => x.o);
  if (hasOver && !vinculum) {
    return { error: 'This numeral uses overlines. Tick "Use overlines" to read numbers above 3,999.' };
  }
  const firstPlain = symbols.findIndex((x) => !x.o);
  if (hasOver && symbols.slice(firstPlain < 0 ? symbols.length : firstPlain).some((x) => x.o)) {
    return { error: 'Overlined symbols must all come first, before the ordinary ones, because they stand for thousands.' };
  }
  const overPart = symbols.filter((x) => x.o).map((x) => x.c).join('');
  const plainPart = symbols.filter((x) => !x.o).map((x) => x.c).join('');

  let value = 0;
  const parts: [string, number][] = [];
  if (overPart) {
    const why = explainInvalid(overPart, MAX_STANDARD, false);
    if (why) return { error: `In the overlined part: ${why}` };
    const th = lenientValue(overPart);
    if (th < 4) {
      return { error: `Overlines are only used from 4,000 up. ${fmtN(th * 1000 + (plainPart ? lenientValue(plainPart) : 0))} is written with M instead.` };
    }
    value += th * 1000;
    parts.push(...toRomanParts(th).map(([p, v]): [string, number] => [over(p), v * 1000]));
  }
  if (plainPart) {
    const why = explainInvalid(plainPart);
    if (why) return { error: why };
    if (overPart && lenientValue(plainPart) >= 1000) {
      return { error: 'After an overlined part the rest must be under 1,000, so thousands belong in the overlined part (I̅ for 1,000, not M).' };
    }
    value += lenientValue(plainPart);
    parts.push(...toRomanParts(lenientValue(plainPart)));
  }
  return { value, parts, canonical: parts.map((p) => p[0]).join('') };
}

export function breakdown(parts: [string, number][]): string {
  if (parts.length < 2) return '';
  const total = parts.reduce((a, p) => a + p[1], 0);
  return `${parts.map(([s, v]) => `${s} (${fmtN(v)})`).join(' + ')} = ${fmtN(total)}`;
}

/** Parse a typed number, allowing thousands separators. Non-integers are returned as-is for a clear error. */
export function parseWhole(raw: string): number | null {
  let s = raw.trim().replace(/[\s_'\u00a0\u202f]/g, '');
  if (!s) return null;
  if (/^\d{1,3}([,.]\d{3})+$/.test(s)) s = s.replace(/[,.]/g, '');
  if (/^[-\u2212]\d/.test(s)) return -1;
  if (!/^\d*[.,]?\d+$/.test(s)) return NaN;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="roman-numeral-converter"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const numIn = $<HTMLInputElement>('#rom-number', root);
  if (!numIn) return;
  const romIn = $<HTMLInputElement>('#rom-numeral', root)!;
  const vinc = $<HTMLInputElement>('#rom-vinculum', root)!;
  const numErr = $('#rom-number-error', root)!;
  const romErr = $('#rom-numeral-error', root)!;
  const steps = $('#rom-steps', root)!;
  const big = $('#rom-big', root)!;
  const yearBtn = $<HTMLButtonElement>('#rom-this-year', root)!;
  const numCopy = $<HTMLButtonElement>('#rom-number-copy', root)!;
  const romCopy = $<HTMLButtonElement>('#rom-numeral-copy', root)!;

  let lastEdited: 'number' | 'numeral' = 'number';

  function clearErrors(): void {
    numErr.textContent = '';
    romErr.textContent = '';
    numIn.setAttribute('aria-invalid', 'false');
    romIn.setAttribute('aria-invalid', 'false');
  }

  function show(numberText: string, numeral: string, parts: [string, number][]): void {
    big.textContent = `${numberText} = ${numeral}`;
    big.classList.toggle('rom-big-long', numeral.replace(/\u0305/g, '').length > 9);
    steps.textContent = breakdown(parts);
    numCopy.disabled = false;
    romCopy.disabled = false;
  }

  function blank(message = ''): void {
    big.textContent = '–';
    big.classList.remove('rom-big-long');
    steps.textContent = message;
    numCopy.disabled = !numIn.value.trim();
    romCopy.disabled = !romIn.value.trim();
  }

  function fromNumber(): void {
    lastEdited = 'number';
    clearErrors();
    const n = parseWhole(numIn.value);
    if (n === null) {
      romIn.value = '';
      blank('Type a number or a numeral.');
      return;
    }
    if (Number.isNaN(n)) {
      numErr.textContent = 'Enter a whole number using digits, such as 1984.';
      numIn.setAttribute('aria-invalid', 'true');
      romIn.value = '';
      blank();
      return;
    }
    const r = numberToRoman(n, vinc.checked);
    if ('error' in r) {
      numErr.textContent = r.error;
      numIn.setAttribute('aria-invalid', 'true');
      romIn.value = '';
      blank();
      return;
    }
    romIn.value = r.text;
    show(n.toLocaleString(), r.text, r.parts);
  }

  function fromNumeral(): void {
    lastEdited = 'numeral';
    clearErrors();
    const r = romanToNumber(romIn.value, vinc.checked);
    if (r === null) {
      numIn.value = '';
      blank('Type a number or a numeral.');
      return;
    }
    if ('error' in r) {
      romErr.textContent = r.error;
      romIn.setAttribute('aria-invalid', 'true');
      numIn.value = '';
      blank();
      return;
    }
    numIn.value = String(r.value);
    show(r.value.toLocaleString(), r.canonical, r.parts);
  }

  numIn.addEventListener('input', fromNumber);
  romIn.addEventListener('input', fromNumeral);
  vinc.addEventListener('change', () => (lastEdited === 'number' ? fromNumber() : fromNumeral()));
  yearBtn.addEventListener('click', () => {
    numIn.value = String(new Date().getFullYear());
    fromNumber();
  });

  // Start on the visitor's current year if the default is untouched.
  const year = new Date().getFullYear();
  yearBtn.textContent = `This year (${year})`;
  if (numIn.defaultValue === numIn.value && numIn.value !== String(year)) numIn.value = String(year);
  fromNumber();
  yearBtn.disabled = false;
}
