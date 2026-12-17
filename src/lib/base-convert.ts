/**
 * Build-time maths for the /convert/<x>-in-<base>/ pages: the step-by-step
 * working (repeated division, place-value expansion), bit facts, two's
 * complement forms and the value read as a character code. Everything here is
 * computed from the number itself, so each page's figures are its own.
 */

export type Base = 2 | 8 | 10 | 16;

export const BASE_NAME: Record<Base, string> = { 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hexadecimal' };

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** 2 and 7 -> "2⁷" */
export const pow = (base: number, exp: number) =>
  `${base}${String(exp).split('').map((d) => SUPERSCRIPT[Number(d)]).join('')}`;

/** Digits of n in a base, upper-case for hex. */
export const toBase = (n: bigint, base: number) => n.toString(base).toUpperCase();

/** Thousands separators for decimal figures in prose. */
export const commas = (n: bigint | number) => n.toLocaleString('en-AU');

export interface DivisionStep {
  dividend: bigint;
  quotient: bigint;
  remainder: number;
  /** The remainder written as a digit of the target base (A-F for hex). */
  digit: string;
}

/** Repeated division: the way to turn a decimal number into another base. */
export function divisionSteps(n: bigint, base: number): DivisionStep[] {
  const steps: DivisionStep[] = [];
  let x = n;
  const b = BigInt(base);
  do {
    const q = x / b;
    const r = Number(x % b);
    steps.push({ dividend: x, quotient: q, remainder: r, digit: r.toString(base).toUpperCase() });
    x = q;
  } while (x > 0n);
  return steps;
}

export interface PlaceTerm {
  digit: string;
  digitValue: number;
  exponent: number;
  placeValue: bigint;
  product: bigint;
}

/** Place-value expansion: the way to turn a number in any base into decimal. */
export function placeTerms(digits: string, base: number): PlaceTerm[] {
  const ds = digits.toUpperCase().split('');
  return ds.map((digit, i) => {
    const exponent = ds.length - 1 - i;
    const digitValue = parseInt(digit, base);
    const placeValue = BigInt(base) ** BigInt(exponent);
    return { digit, digitValue, exponent, placeValue, product: BigInt(digitValue) * placeValue };
  });
}

/** Greedy powers-of-two decomposition: 1000 = 512 + 256 + 128 + 64 + 32 + 8. */
export function powerOfTwoSubtraction(n: bigint): { before: bigint; power: number; value: bigint; after: bigint }[] {
  const out: { before: bigint; power: number; value: bigint; after: bigint }[] = [];
  let x = n;
  while (x > 0n) {
    const power = x.toString(2).length - 1;
    const value = 1n << BigInt(power);
    out.push({ before: x, power, value, after: x - value });
    x -= value;
  }
  return out;
}

/** Which way a preset converts: to or from binary or hex (octal counts as hex). */
export type PresetKind = 'bin-to' | 'bin-from' | 'hex-to' | 'hex-from';
export function presetKind(from: Base, to: Base): PresetKind {
  if (from === 10) return to === 2 ? 'bin-to' : 'hex-to';
  return from === 2 ? 'bin-from' : 'hex-from';
}

/** Prime factorisation by trial division (fine for the small preset values). */
export function factorise(x: bigint): [bigint, number][] {
  const out: [bigint, number][] = [];
  let m = x;
  for (let p = 2n; p * p <= m; p++) {
    let e = 0;
    while (m % p === 0n) {
      m /= p;
      e++;
    }
    if (e) out.push([p, e]);
  }
  if (m > 1n) out.push([m, 1]);
  return out;
}

export const bitLength = (n: bigint) => (n === 0n ? 1 : n.toString(2).length);
export const popcount = (n: bigint) => n.toString(2).split('').filter((c) => c === '1').length;
export const isPowerOfTwo = (n: bigint) => n > 0n && (n & (n - 1n)) === 0n;

/** Pad a binary string to a width and group it in fours for reading. */
export function groupBits(bits: string, size = 4): string {
  const width = Math.ceil(bits.length / size) * size;
  const padded = bits.padStart(width, '0');
  return padded.match(new RegExp(`.{${size}}`, 'g'))!.join(' ');
}

/** Each hex digit with its four bits, most significant first. */
export const nibbles = (n: bigint) =>
  toBase(n, 16).split('').map((h) => ({ hex: h, bits: parseInt(h, 16).toString(2).padStart(4, '0') }));

/** Each octal digit with its three bits, most significant first. */
export const triads = (n: bigint) =>
  toBase(n, 8).split('').map((o) => ({ oct: o, bits: parseInt(o, 8).toString(2).padStart(3, '0') }));

/** Two's complement bit pattern of a (possibly negative) value in a width. */
export function twos(value: bigint, width: number): string {
  const mod = 1n << BigInt(width);
  const v = ((value % mod) + mod) % mod;
  return v.toString(2).padStart(width, '0');
}

/** Smallest standard integer width (8, 16, 32, 64) that holds n unsigned. */
export const unsignedWidth = (n: bigint) => [8, 16, 32, 64].find((w) => n < 1n << BigInt(w)) ?? 128;
/** Smallest standard width that holds +n as a signed value. */
export const signedWidth = (n: bigint) => [8, 16, 32, 64].find((w) => n < 1n << BigInt(w - 1)) ?? 128;

/** Bytes of a value in a width, big-endian first, as hex pairs. */
export function bytesOf(n: bigint, width: number): string[] {
  const hex = n.toString(16).toUpperCase().padStart(width / 4, '0');
  return hex.match(/.{2}/g)!;
}

// ------------------------------------------------------------ characters

const C0: [string, string][] = [
  ['NUL', 'null'], ['SOH', 'start of heading'], ['STX', 'start of text'], ['ETX', 'end of text'],
  ['EOT', 'end of transmission'], ['ENQ', 'enquiry'], ['ACK', 'acknowledge'], ['BEL', 'bell'],
  ['BS', 'backspace'], ['HT', 'horizontal tab'], ['LF', 'line feed'], ['VT', 'vertical tab'],
  ['FF', 'form feed'], ['CR', 'carriage return'], ['SO', 'shift out'], ['SI', 'shift in'],
  ['DLE', 'data link escape'], ['DC1', 'device control 1'], ['DC2', 'device control 2'],
  ['DC3', 'device control 3'], ['DC4', 'device control 4'], ['NAK', 'negative acknowledge'],
  ['SYN', 'synchronous idle'], ['ETB', 'end of transmission block'], ['CAN', 'cancel'],
  ['EM', 'end of medium'], ['SUB', 'substitute'], ['ESC', 'escape'], ['FS', 'file separator'],
  ['GS', 'group separator'], ['RS', 'record separator'], ['US', 'unit separator'],
];

/** Backslash escapes most languages share, keyed by code point. */
const ESCAPES: Record<number, string> = { 0: '\\0', 7: '\\a', 8: '\\b', 9: '\\t', 10: '\\n', 11: '\\v', 12: '\\f', 13: '\\r' };

/** Extra context for the control codes people actually meet. */
const CONTROL_NOTES: Record<number, string> = {
  0: 'C strings use it as the end-of-string marker.',
  9: 'It is the tab key, and the separator in TSV files.',
  10: 'It is the newline on Linux and macOS; Windows text files put a carriage return (13) in front of it.',
  13: 'Windows ends lines with it followed by a line feed (10), and HTTP headers use the same pair.',
  27: 'Terminals use it to start colour and cursor-movement sequences.',
  127: 'On punched tape, punching every hole in a row erased a mistyped character, which is why "delete" got the all-ones 7-bit code.',
};

const ASCII_NAMES: Record<string, string> = {
  ' ': 'the space', '!': 'the exclamation mark', '"': 'the double quote', '#': 'the hash sign',
  $: 'the dollar sign', '%': 'the percent sign', '&': 'the ampersand', "'": 'the apostrophe',
  '(': 'the opening parenthesis', ')': 'the closing parenthesis', '*': 'the asterisk', '+': 'the plus sign',
  ',': 'the comma', '-': 'the hyphen-minus', '.': 'the full stop', '/': 'the slash', ':': 'the colon',
  ';': 'the semicolon', '<': 'the less-than sign', '=': 'the equals sign', '>': 'the greater-than sign',
  '?': 'the question mark', '@': 'the at sign', '[': 'the opening square bracket', '\\': 'the backslash',
  ']': 'the closing square bracket', '^': 'the caret', _: 'the underscore', '`': 'the grave accent',
  '{': 'the opening brace', '|': 'the vertical bar', '}': 'the closing brace', '~': 'the tilde',
};

/** Unicode blocks up to U+0FFF (enough for any value these pages cover). */
const BLOCKS: [number, number, string][] = [
  [0x0000, 0x007f, 'Basic Latin'], [0x0080, 0x00ff, 'Latin-1 Supplement'], [0x0100, 0x017f, 'Latin Extended-A'],
  [0x0180, 0x024f, 'Latin Extended-B'], [0x0250, 0x02af, 'IPA Extensions'], [0x02b0, 0x02ff, 'Spacing Modifier Letters'],
  [0x0300, 0x036f, 'Combining Diacritical Marks'], [0x0370, 0x03ff, 'Greek and Coptic'], [0x0400, 0x04ff, 'Cyrillic'],
  [0x0500, 0x052f, 'Cyrillic Supplement'], [0x0530, 0x058f, 'Armenian'], [0x0590, 0x05ff, 'Hebrew'],
  [0x0600, 0x06ff, 'Arabic'], [0x0700, 0x074f, 'Syriac'], [0x0750, 0x077f, 'Arabic Supplement'],
  [0x0780, 0x07bf, 'Thaana'], [0x07c0, 0x07ff, 'NKo'], [0x0800, 0x083f, 'Samaritan'], [0x0840, 0x085f, 'Mandaic'],
  [0x0860, 0x086f, 'Syriac Supplement'], [0x0870, 0x089f, 'Arabic Extended-B'], [0x08a0, 0x08ff, 'Arabic Extended-A'],
  [0x0900, 0x097f, 'Devanagari'], [0x0980, 0x09ff, 'Bengali'], [0x0a00, 0x0a7f, 'Gurmukhi'], [0x0a80, 0x0aff, 'Gujarati'],
  [0x0b00, 0x0b7f, 'Oriya'], [0x0b80, 0x0bff, 'Tamil'], [0x0c00, 0x0c7f, 'Telugu'], [0x0c80, 0x0cff, 'Kannada'],
  [0x0d00, 0x0d7f, 'Malayalam'], [0x0d80, 0x0dff, 'Sinhala'], [0x0e00, 0x0e7f, 'Thai'], [0x0e80, 0x0eff, 'Lao'],
  [0x0f00, 0x0fff, 'Tibetan'],
];

const SCRIPTS = [
  'Latin', 'Greek', 'Coptic', 'Cyrillic', 'Armenian', 'Hebrew', 'Arabic', 'Syriac', 'Thaana', 'Nko', 'Samaritan',
  'Mandaic', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam',
  'Sinhala', 'Thai', 'Lao', 'Tibetan',
];
const SCRIPT_LABEL: Record<string, string> = { Nko: "N'Ko" };

const CATEGORIES: [RegExp, string][] = [
  [/\p{Lu}/u, 'an uppercase letter'], [/\p{Ll}/u, 'a lowercase letter'], [/\p{Lo}/u, 'a letter'],
  [/\p{Lm}/u, 'a modifier letter'], [/\p{M}/u, 'a combining mark'], [/\p{Nd}/u, 'a digit'], [/\p{N}/u, 'a number sign'],
  [/\p{P}/u, 'a punctuation mark'], [/\p{Sc}/u, 'a currency sign'], [/\p{S}/u, 'a symbol'], [/\p{Zs}/u, 'a space'],
  [/\p{Cc}/u, 'a control character'], [/\p{Cn}/u, 'an unassigned code point'],
];

export interface CharInfo {
  /** "U+00FF" */
  codePoint: string;
  /** The character itself when it is visible, otherwise null. */
  glyph: string | null;
  kind: 'control' | 'ascii' | 'latin1' | 'c1' | 'unicode';
  /** Short label such as "LF" or "the at sign". */
  label: string;
  /** Longer description, a full sentence. */
  detail: string;
  utf8: string[];
  block: string;
  escape?: string;
}

export function charInfo(n: number): CharInfo {
  const codePoint = `U+${n.toString(16).toUpperCase().padStart(4, '0')}`;
  const ch = String.fromCodePoint(n);
  const utf8 = [...new TextEncoder().encode(ch)].map((b) => b.toString(16).toUpperCase().padStart(2, '0'));
  const block = BLOCKS.find(([lo, hi]) => n >= lo && n <= hi)?.[2] ?? 'a block beyond U+0FFF';
  const category = CATEGORIES.find(([re]) => re.test(ch))?.[1] ?? 'a character';
  const script = SCRIPTS.find((s) => new RegExp(`\\p{Script=${s}}`, 'u').test(ch));
  const scriptLabel = script ? SCRIPT_LABEL[script] ?? script : null;
  const escape = ESCAPES[n];

  if (n < 32 || n === 127) {
    const [abbr, name] = n === 127 ? ['DEL', 'delete'] : C0[n]!;
    return {
      codePoint, glyph: null, kind: 'control', label: abbr, utf8, block, escape,
      detail: `In ASCII, code ${n} is ${abbr} (${name}), a control character with no printed form. ${CONTROL_NOTES[n] ?? ''}`.trim(),
    };
  }
  if (n < 127) {
    let label = ASCII_NAMES[ch] ?? `the character ${ch}`;
    let detail: string;
    if (/[a-z]/.test(ch)) {
      label = `lowercase ${ch}`;
      detail = `In ASCII, code ${n} is the lowercase letter ${ch}. Clearing bit 5 (value 32) gives ${n - 32}, the uppercase ${ch.toUpperCase()}, which is how simple case conversion works on ASCII text.`;
    } else if (/[A-Z]/.test(ch)) {
      label = `uppercase ${ch}`;
      detail = `In ASCII, code ${n} is the capital letter ${ch}. Setting bit 5 (value 32) gives ${n + 32}, the lowercase ${ch.toLowerCase()}.`;
    } else if (/[0-9]/.test(ch)) {
      label = `the digit ${ch}`;
      detail = `In ASCII, code ${n} is the digit character ${ch}. Subtracting 48 (the code for 0) turns the character back into the number ${ch}.`;
    } else {
      detail = `In ASCII, code ${n} is ${label} (${ch}). It encodes as the single byte ${utf8[0]} in ASCII, Latin-1 and UTF-8 alike.`;
    }
    return { codePoint, glyph: ch, kind: 'ascii', label, detail, utf8, block };
  }
  if (n < 160) {
    const cp1252 = new TextDecoder('windows-1252').decode(new Uint8Array([n]));
    const visible = cp1252 !== ch && !/\p{Cc}/u.test(cp1252);
    return {
      codePoint, glyph: null, kind: 'c1', label: `${codePoint}, a C1 control`, utf8, block,
      detail:
        `Unicode ${codePoint} is a C1 control code with no printed form, and as a code point it takes two bytes in UTF-8 (${utf8.join(' ')}). ` +
        (visible
          ? `Old Windows text in the Windows-1252 code page, though, uses byte ${n.toString(16).toUpperCase()} for ${cp1252}, so a stray ${cp1252} in mis-decoded text usually comes from here.`
          : `Windows-1252 leaves byte ${n.toString(16).toUpperCase()} unassigned as well.`),
    };
  }
  if (n < 256) {
    return {
      codePoint, glyph: ch, kind: 'latin1', label: `${ch} (${codePoint})`, utf8, block,
      detail:
        `As a character code, ${n} is ${ch} (${codePoint}), ${category} in the ${block} block. ` +
        `Latin-1 and Windows-1252 store it as the single byte ${n.toString(16).toUpperCase()}, but UTF-8 needs two bytes, ${utf8.join(' ')}, which is why it shows up as "${new TextDecoder('windows-1252').decode(new TextEncoder().encode(ch))}" when UTF-8 text is read as Latin-1.`,
    };
  }
  return {
    codePoint, glyph: /\p{C}/u.test(ch) ? null : ch, kind: 'unicode', label: `${ch} (${codePoint})`, utf8, block,
    detail:
      `Used as a Unicode code point, ${n} is ${codePoint}, ${category}${scriptLabel ? ` of the ${scriptLabel} script` : ''} in the ${block} block` +
      `${/\p{C}/u.test(ch) ? '' : ` (${ch}, if your device has a font for it)`}. It is past the one-byte range, so UTF-8 spends ${utf8.length} bytes on it (${utf8.join(' ')}) and UTF-16 one 16-bit unit (${n.toString(16).toUpperCase().padStart(4, '0')}).`,
  };
}
