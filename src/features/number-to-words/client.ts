import { $ } from '../../lib/dom';

/*
 * English number words, both directions. Whole parts are BigInt so every
 * digit up to 10^36 − 1 is exact; the decimal part is kept as a digit string.
 * Short-scale names (billion = 10^9). Pure functions are exported for the
 * build-time render in Ui.astro; DOM wiring is at the bottom.
 */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];
export const MAX_DIGITS = SCALES.length * 3;

export type Currency = 'dollar' | 'pound' | 'euro';
export type LetterCase = 'lower' | 'sentence' | 'title' | 'upper';

const CURRENCY: Record<Currency, { major: [string, string]; minor: [string, string] }> = {
  dollar: { major: ['dollar', 'dollars'], minor: ['cent', 'cents'] },
  pound: { major: ['pound', 'pounds'], minor: ['penny', 'pence'] },
  euro: { major: ['euro', 'euros'], minor: ['cent', 'cents'] },
};

export interface Options {
  british: boolean;
  currency: Currency;
  letterCase: LetterCase;
}

export interface ParsedNumber {
  negative: boolean;
  whole: bigint;
  /** Digits after the point, as typed (no trailing-zero trimming). */
  frac: string;
}

/** Parse "1,234,567.89", "-42", "0.5" or ".5". Returns an error string on failure. */
export function parseNumber(raw: string): ParsedNumber | string | null {
  const s = raw.trim().replace(/[\s_, ']/g, '');
  if (!s) return null;
  const m = s.match(/^([+\-−]?)(\d*)(?:\.(\d*))?$/);
  if (!m || (!m[2] && !m[3])) {
    if (/e/i.test(s)) return 'Scientific notation is not supported. Type the digits in full, such as 1500000.';
    const bad = s.replace(/[\d.+\-−]/g, '');
    if (bad) return `Use digits only. “${Array.from(bad)[0]}” is not part of a number (commas and spaces between groups are fine).`;
    return 'That is not a number. Use at most one decimal point and put any minus sign first.';
  }
  const intDigits = (m[2] || '0').replace(/^0+(?=\d)/, '');
  if (intDigits.length > MAX_DIGITS) {
    return `That has ${intDigits.length} digits before the point. The limit is ${MAX_DIGITS} (just under a thousand decillion).`;
  }
  const frac = m[3] ?? '';
  if (frac.length > 30) return 'Keep it to 30 digits after the decimal point.';
  return { negative: m[1] === '-' || m[1] === '−', whole: BigInt(intDigits), frac };
}

function underThousand(n: number, british: boolean): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(`${ONES[h]} hundred`);
  if (rest) {
    if (h && british) parts.push('and');
    parts.push(rest < 20 ? ONES[rest]! : TENS[Math.floor(rest / 10)]! + (rest % 10 ? `-${ONES[rest % 10]}` : ''));
  }
  return parts.join(' ');
}

/** Cardinal words for a non-negative whole number. */
export function wholeToWords(n: bigint, british: boolean): string {
  if (n === 0n) return 'zero';
  const groups: number[] = [];
  for (let v = n; v > 0n; v /= 1000n) groups.push(Number(v % 1000n));
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]!;
    if (!g) continue;
    // British usage puts "and" before a final group under 100: "two thousand and five".
    if (i === 0 && british && g < 100 && parts.length) parts.push('and');
    parts.push(underThousand(g, british) + (SCALES[i] ? ` ${SCALES[i]}` : ''));
  }
  return parts.join(' ');
}

const ORDINAL_IRREGULAR: Record<string, string> = {
  zero: 'zeroth',
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};

/** Turn cardinal words into ordinal words by changing the last word. */
export function toOrdinalWords(words: string): string {
  const m = words.match(/^(.*?)([a-z]+)$/)!;
  const last = m[2]!;
  let ord: string;
  if (ORDINAL_IRREGULAR[last]) ord = ORDINAL_IRREGULAR[last]!;
  else if (last.endsWith('y')) ord = `${last.slice(0, -1)}ieth`;
  else ord = `${last}th`;
  return m[1] + ord;
}

export function ordinalSuffix(n: bigint): string {
  const h = n % 100n;
  if (h >= 11n && h <= 13n) return 'th';
  return ['th', 'st', 'nd', 'rd'][Number(n % 10n)] ?? 'th';
}

export function groupDigits(n: bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export function applyCase(text: string, c: LetterCase): string {
  switch (c) {
    case 'upper':
      return text.toUpperCase();
    case 'sentence':
      return text.charAt(0).toUpperCase() + text.slice(1);
    case 'title':
      return text.replace(/[a-z]+/g, (w, i: number) => (w === 'and' && i > 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)));
    default:
      return text;
  }
}

/** Round a whole + fraction to cents (half up). */
function toCents(p: ParsedNumber): { whole: bigint; cents: number; rounded: boolean } {
  const frac = p.frac.padEnd(3, '0');
  let cents = Number(frac.slice(0, 2));
  let whole = p.whole;
  const rest = frac.slice(2);
  const rounded = /[1-9]/.test(rest);
  if (Number(rest[0]) >= 5) cents += 1;
  if (cents === 100) {
    cents = 0;
    whole += 1n;
  }
  return { whole, cents, rounded };
}

export interface Result {
  error: string;
  words: string;
  ordinal: string;
  currency: string;
  cheque: string;
  formatted: string;
  ordinalNumeral: string;
  scale: string;
  digits: string;
  notes: string[];
}

const EMPTY: Result = {
  error: '',
  words: '',
  ordinal: '',
  currency: '',
  cheque: '',
  formatted: '–',
  ordinalNumeral: '–',
  scale: '–',
  digits: '–',
  notes: [],
};

function scaleLabel(n: bigint): string {
  if (n < 1000n) return 'Under a thousand';
  const s = n.toString();
  const group = Math.floor((s.length - 1) / 3);
  const lead = s.slice(0, s.length - group * 3);
  const after = s.slice(lead.length, lead.length + 3).replace(/0+$/, '');
  const inexact = /[1-9]/.test(s.slice(lead.length + 3));
  return `${inexact ? 'about ' : ''}${lead}${after ? `.${after}` : ''} ${SCALES[group]}`;
}

export function convert(raw: string, opts: Options): Result {
  const p = parseNumber(raw);
  if (p === null) return { ...EMPTY };
  if (typeof p === 'string') return { ...EMPTY, error: p };

  const notes: string[] = [];
  const zero = p.whole === 0n && !/[1-9]/.test(p.frac);
  const sign = p.negative && !zero ? 'minus ' : '';
  const frac = p.frac.replace(/0+$/, '');
  let words = sign + wholeToWords(p.whole, opts.british);
  if (frac) words += ` point ${Array.from(frac, (d) => DIGIT_WORDS[Number(d)]).join(' ')}`;

  let ordinal = '';
  if (frac) notes.push('Ordinals are only defined for whole numbers, so the ordinal row is empty.');
  else if (sign) notes.push('Ordinals are only defined for numbers of zero or more, so the ordinal row is empty.');
  else ordinal = toOrdinalWords(wholeToWords(p.whole, opts.british));

  const cur = CURRENCY[opts.currency];
  const c = toCents(p);
  if (c.rounded) notes.push(`Money is rounded to the nearest ${cur.minor[0]}: ${p.frac.length} decimal places were given.`);
  const major = `${wholeToWords(c.whole, opts.british)} ${c.whole === 1n ? cur.major[0] : cur.major[1]}`;
  const minor = c.cents ? `${wholeToWords(BigInt(c.cents), opts.british)} ${c.cents === 1 ? cur.minor[0] : cur.minor[1]}` : '';
  const currency = sign + (minor ? (c.whole === 0n ? minor : `${major} and ${minor}`) : major);
  let cheque = '';
  if (sign) notes.push('A cheque cannot be written for a negative amount, so the cheque row is empty.');
  else cheque = `${major} and ${String(c.cents).padStart(2, '0')}/100`;

  const chequeCase: LetterCase = opts.letterCase === 'lower' ? 'sentence' : opts.letterCase;
  const intText = groupDigits(p.whole);
  return {
    error: '',
    words: applyCase(words, opts.letterCase),
    ordinal: ordinal ? applyCase(ordinal, opts.letterCase) : '',
    currency: applyCase(currency, opts.letterCase),
    cheque: cheque ? applyCase(cheque, chequeCase) : '',
    formatted: `${sign ? '−' : ''}${intText}${p.frac ? `.${p.frac}` : ''}`,
    ordinalNumeral: ordinal ? `${intText}${ordinalSuffix(p.whole)}` : '–',
    scale: scaleLabel(p.whole),
    digits: String(p.whole.toString().length + p.frac.length),
    notes,
  };
}

// ------------------------------------------------------------ Words to number

const WORD_VALUES: Record<string, number> = {
  zero: 0, nought: 0, naught: 0, nil: 0, oh: 0, o: 0,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ORDINAL_VALUES: Record<string, string> = {
  zeroth: 'zero', first: 'one', second: 'two', third: 'three', fourth: 'four', fifth: 'five', sixth: 'six', seventh: 'seven',
  eighth: 'eight', ninth: 'nine', tenth: 'ten', eleventh: 'eleven', twelfth: 'twelve', thirteenth: 'thirteen',
  fourteenth: 'fourteen', fifteenth: 'fifteen', sixteenth: 'sixteen', seventeenth: 'seventeen', eighteenth: 'eighteen',
  nineteenth: 'nineteen', twentieth: 'twenty', thirtieth: 'thirty', fortieth: 'forty', fiftieth: 'fifty', sixtieth: 'sixty',
  seventieth: 'seventy', eightieth: 'eighty', ninetieth: 'ninety', hundredth: 'hundred',
};
for (const s of SCALES) if (s) ORDINAL_VALUES[`${s}th`] = s;

/** Exact decimal: digits × 10^exp. */
interface Dec {
  d: bigint;
  e: number;
}
const dec = (d: bigint, e = 0): Dec => ({ d, e });
function add(a: Dec, b: Dec): Dec {
  if (a.e === b.e) return dec(a.d + b.d, a.e);
  if (a.e > b.e) return dec(a.d * 10n ** BigInt(a.e - b.e) + b.d, b.e);
  return dec(a.d + b.d * 10n ** BigInt(b.e - a.e), a.e);
}
const shift = (a: Dec, n: number): Dec => dec(a.d, a.e + n);
const isZero = (a: Dec) => a.d === 0n;
function fromNumeral(t: string): Dec {
  const [i, f = ''] = t.split('.');
  return dec(BigInt((i || '0') + f), -f.length);
}
export function decToString(a: Dec, group: boolean, cents = false): string {
  let { d, e } = a;
  const neg = d < 0n;
  if (neg) d = -d;
  if (cents && e > -2) {
    d *= 10n ** BigInt(e + 2);
    e = -2;
  }
  let s = d.toString();
  if (e >= 0) s += '0'.repeat(e);
  else {
    s = s.padStart(-e + 1, '0');
    s = `${s.slice(0, e)}.${s.slice(e)}`;
    s = cents ? s.replace(/(\.\d\d\d*?)0+$/, '$1') : s.replace(/\.?0+$/, '');
  }
  if (group) {
    const [i, f] = s.split('.');
    s = i!.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? `.${f}` : '');
  }
  return (neg ? '-' : '') + s;
}

export interface WordsResult {
  error: string;
  value: string;
  plain: string;
  note: string;
}

function parseCardinal(tokens: string[]): { value: Dec; ordinal: boolean } | string {
  let total = dec(0n);
  let current = dec(0n);
  let seenAny = false;
  let lastScale = Infinity;
  let ordinal = false;
  let afterPoint = false;
  let fracDigits = '';
  for (let i = 0; i < tokens.length; i++) {
    let t = tokens[i]!;
    if (t === 'and') continue;
    if (ordinal) return `“${t}” cannot follow an ordinal word.`;
    if (ORDINAL_VALUES[t] !== undefined) {
      t = ORDINAL_VALUES[t]!;
      ordinal = true;
    }
    if (afterPoint) {
      if (/^\d+$/.test(t)) fracDigits += t;
      else if (WORD_VALUES[t] !== undefined && WORD_VALUES[t]! < 10) fracDigits += String(WORD_VALUES[t]);
      else return `After “point”, read the digits one at a time (“point two five”), not “${t}”.`;
      continue;
    }
    if (t === 'point' || t === 'dot') {
      afterPoint = true;
      continue;
    }
    if (t === 'a' || t === 'an') {
      const next = tokens[i + 1];
      if (next !== 'hundred' && !SCALES.includes(next ?? '') && next !== 'hundredth' && !SCALES.some((s) => s && `${s}th` === next)) {
        return `“${t}” only works before hundred, thousand, million and so on.`;
      }
      current = add(current, dec(1n));
      seenAny = true;
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(t)) {
      current = add(current, fromNumeral(t));
      seenAny = true;
      continue;
    }
    if (WORD_VALUES[t] !== undefined) {
      current = add(current, dec(BigInt(WORD_VALUES[t]!)));
      seenAny = true;
      continue;
    }
    if (t === 'hundred') {
      current = shift(isZero(current) ? dec(1n) : current, 2);
      seenAny = true;
      continue;
    }
    const si = SCALES.indexOf(t);
    if (si > 0) {
      if (si >= lastScale) return `“${t}” is out of order: larger scales come first, as in “two million three thousand”.`;
      lastScale = si;
      total = add(total, shift(isZero(current) ? dec(1n) : current, si * 3));
      current = dec(0n);
      seenAny = true;
      continue;
    }
    return `“${t}” is not a number word this tool knows.`;
  }
  if (!seenAny && !fracDigits) return 'Type a number in words, such as “three thousand and twelve”.';
  let value = add(total, current);
  if (fracDigits) value = add(value, dec(BigInt(fracDigits), -fracDigits.length));
  return { value, ordinal };
}

export function wordsToNumber(raw: string): WordsResult | null {
  let s = raw.toLowerCase().replace(/[\u2010\u2011\u2013\u2014]/g, '-').trim();
  if (!s) return null;
  let negative = false;
  let cents: Dec | null = null;
  const money = s.match(/^(.*?)\b(dollars?|pounds?|euros?)\b(.*)$/);
  if (money) {
    s = money[1]!;
    let rest = money[3]!.replace(/[,.]/g, ' ').replace(/\bonly\b/, '').trim().replace(/^and\s+/, '');
    if (!rest) cents = dec(0n);
    else {
      const frac = rest.match(/^(\d{1,2})\s*\/\s*100$/);
      const words = rest.match(/^(.*?)\s*\b(cents?|pence|penny|p)$/);
      if (frac) cents = dec(BigInt(frac[1]!), -2);
      else if (words) {
        const r = parseCardinal(words[1]!.replace(/-/g, ' ').split(/\s+/).filter(Boolean));
        if (typeof r === 'string') return { error: r, value: '', plain: '', note: '' };
        cents = shift(r.value, -2);
        rest = '';
      } else return { error: `After the ${money[2]}, write the cents as “and 50/100” or “and fifty cents”.`, value: '', plain: '', note: '' };
    }
  }
  const tokens = s
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/,/g, ' ')
    .replace(/(\D)-|-(\D)/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens[0] === 'minus' || tokens[0] === 'negative' || tokens[0] === '-') {
    negative = true;
    tokens.shift();
  } else if (tokens[0] && /^-\d/.test(tokens[0])) {
    negative = true;
    tokens[0] = tokens[0].slice(1);
  }
  const r = parseCardinal(tokens);
  if (typeof r === 'string') return { error: r, value: '', plain: '', note: '' };
  let value = r.value;
  if (cents) value = add(value, cents);
  if (negative) value = dec(-value.d, value.e);
  const whole = value.e >= 0 ? value.d * 10n ** BigInt(value.e) : null;
  const suffix = r.ordinal && whole !== null ? ordinalSuffix(whole < 0n ? -whole : whole) : '';
  return {
    error: '',
    value: decToString(value, true, !!money) + suffix,
    plain: decToString(value, false, !!money),
    note: r.ordinal ? 'Read as an ordinal (a position in order).' : money ? 'Read as a money amount.' : '',
  };
}

// ------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="number-to-words"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLInputElement>('#n2w-input', root)!;
  const error = $('#n2w-error', root)!;
  const british = $<HTMLInputElement>('#n2w-british', root)!;
  const currency = $<HTMLSelectElement>('#n2w-currency', root)!;
  const letterCase = $<HTMLSelectElement>('#n2w-case', root)!;
  const notes = $('#n2w-notes', root)!;
  const outs = {
    words: $('#n2w-words', root)!,
    ordinal: $('#n2w-ordinal', root)!,
    currency: $('#n2w-currency-out', root)!,
    cheque: $('#n2w-cheque', root)!,
    formatted: $('#n2w-formatted', root)!,
    ordinalNumeral: $('#n2w-ordnum', root)!,
    scale: $('#n2w-scale', root)!,
    digits: $('#n2w-digits', root)!,
  };
  const wInput = $<HTMLTextAreaElement>('#n2w-back-input', root)!;
  const wError = $('#n2w-back-error', root)!;
  const wOut = $('#n2w-back-out', root)!;
  const wPlain = $('#n2w-back-plain', root)!;
  const wNote = $('#n2w-back-note', root)!;

  function render(): void {
    const r = convert(input.value, {
      british: british.checked,
      currency: currency.value as Currency,
      letterCase: letterCase.value as LetterCase,
    });
    error.textContent = r.error;
    input.setAttribute('aria-invalid', r.error ? 'true' : 'false');
    outs.words.textContent = r.words || '–';
    outs.ordinal.textContent = r.ordinal || '–';
    outs.currency.textContent = r.currency || '–';
    outs.cheque.textContent = r.cheque || '–';
    outs.formatted.textContent = r.formatted;
    outs.ordinalNumeral.textContent = r.ordinalNumeral;
    outs.scale.textContent = r.scale;
    outs.digits.textContent = r.digits;
    notes.textContent = r.notes.join(' ');
    root.querySelectorAll<HTMLButtonElement>('[data-n2w-copy]').forEach((b) => {
      const target = root.querySelector(b.dataset.copyTarget!);
      b.disabled = !target || target.textContent === '–';
    });
  }

  function renderBack(): void {
    const r = wordsToNumber(wInput.value);
    wError.textContent = r?.error ?? '';
    wInput.setAttribute('aria-invalid', r?.error ? 'true' : 'false');
    wOut.textContent = r && !r.error ? r.value : '–';
    wPlain.textContent = r && !r.error ? r.plain : '';
    wNote.textContent = r?.note ?? '';
    $<HTMLButtonElement>('#n2w-back-copy', root)!.disabled = !r || !!r.error;
  }

  input.addEventListener('input', render);
  british.addEventListener('change', render);
  currency.addEventListener('change', render);
  letterCase.addEventListener('change', render);
  wInput.addEventListener('input', renderBack);
  render();
  renderBack();
}
