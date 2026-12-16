import { $, $$, onInput } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';
import { copyText } from '../../lib/clipboard';

/* ======================================================================
   Detection engine. Every detector is a regular expression plus, where a
   real checksum exists, a validator: Luhn for cards, ISO 7064 mod-97 for
   IBANs, the ATO weighted sum for TFNs and the Medicare check digit.
   ====================================================================== */

type TypeId =
  | 'email'
  | 'phone'
  | 'ip'
  | 'card'
  | 'iban'
  | 'tfn'
  | 'medicare'
  | 'url'
  | 'key'
  | 'jwt'
  | 'dob'
  | 'custom';

interface TypeInfo {
  label: string;
  tag: string;
  /** Tie-break when two detectors claim the exact same span. */
  rank: number;
}

const TYPES: Record<TypeId, TypeInfo> = {
  email: { label: 'Email addresses', tag: 'EMAIL', rank: 8 },
  phone: { label: 'Phone numbers', tag: 'PHONE', rank: 3 },
  ip: { label: 'IP addresses', tag: 'IP', rank: 4 },
  card: { label: 'Card numbers', tag: 'CARD', rank: 6 },
  iban: { label: 'IBANs', tag: 'IBAN', rank: 7 },
  tfn: { label: 'Tax file numbers', tag: 'TFN', rank: 5 },
  medicare: { label: 'Medicare numbers', tag: 'MEDICARE', rank: 5 },
  url: { label: 'URL query strings', tag: 'URL_QUERY', rank: 9 },
  key: { label: 'API keys & secrets', tag: 'SECRET', rank: 10 },
  jwt: { label: 'JWTs', tag: 'JWT', rank: 11 },
  dob: { label: 'Dates of birth', tag: 'DOB', rank: 2 },
  custom: { label: 'Custom words', tag: 'REDACTED', rank: 12 },
};

const TYPE_ORDER = Object.keys(TYPES) as TypeId[];

interface Finding {
  start: number;
  end: number;
  type: TypeId;
}

type Style = 'label' | 'numbered' | 'blocks';

const BLOCK = '█'.repeat(8);

// ---------- validators ----------

function luhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/** IBAN lengths by country, from the SWIFT IBAN registry. */
const IBAN_LENGTHS: Record<string, number> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BI: 27, BR: 29,
  BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DJ: 27, DK: 18, DO: 28, EE: 20, EG: 29,
  ES: 24, FI: 18, FK: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28,
  HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28,
  LC: 32, LI: 21, LT: 20, LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MN: 20,
  MR: 27, MT: 31, MU: 30, NI: 28, NL: 18, NO: 15, OM: 23, PK: 24, PL: 28, PS: 29, PT: 25,
  QA: 29, RO: 24, RS: 22, RU: 33, SA: 24, SC: 31, SD: 18, SE: 24, SI: 19, SK: 24, SM: 27,
  SO: 23, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20,
};

function ibanValid(compact: string): boolean {
  if (IBAN_LENGTHS[compact.slice(0, 2)] !== compact.length) return false;
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let rem = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const c = rearranged.charCodeAt(i);
    if (c >= 65) rem = (rem * 100 + (c - 55)) % 97; // A=10 ... Z=35
    else rem = (rem * 10 + (c - 48)) % 97;
  }
  return rem === 1;
}

const TFN_WEIGHTS = [1, 4, 3, 7, 5, 8, 6, 9, 10];
function tfnValid(d: string): boolean {
  if (/^0+$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (d.charCodeAt(i) - 48) * TFN_WEIGHTS[i]!;
  return sum % 11 === 0;
}

const MEDICARE_WEIGHTS = [1, 3, 7, 9, 1, 3, 7, 9];
function medicareValid(d: string): boolean {
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += (d.charCodeAt(i) - 48) * MEDICARE_WEIGHTS[i]!;
  return sum % 10 === d.charCodeAt(8) - 48;
}

// ---------- patterns ----------

const EMAIL_RE =
  /(?<![\w.%+-])[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}(?![\w-])/g;

// "+" then either an unbroken 8-15 digit run or groups that are always split
// by a separator, so the engine never has to try every way of cutting a run.
const PHONE_INTL_RE =
  /(?<![\w+])\+(?:\d{8,15}|\d{1,3}(?:(?:[ .-]|[ .-]?\(\d{1,4}\)[ .-]?)\d{1,5}){1,6})(?!\d)/g;
// Australian mobiles, landlines (with or without the bracketed area code) and 13/18 numbers.
const PHONE_AU_RE =
  /(?<![\w+]|\d[ .-])(?:04\d{2}[ .-]?\d{3}[ .-]?\d{3}|\(0[2378]\)[ ]?\d{4}[ .-]?\d{4}|0[2-478][ .-]?\d{4}[ .-]?\d{4}|1[38]00[ .-]?\d{3}[ .-]?\d{3})(?![\w]|[ .-]\d)/g;
// North American (NANP) numbers written with separators: (415) 555-0132, 415-555-0132.
const PHONE_NANP_RE =
  /(?<![\w+(]|\d[ .-])(?:\([2-9]\d{2}\)[ ]?|[2-9]\d{2}[ .-])[2-9]\d{2}[ .-]\d{4}(?![\w]|[ .-]\d)/g;

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4_RE = new RegExp(
  `(?<![\\w.])${OCTET}(?:\\.${OCTET}){3}(?:/(?:3[0-2]|[12]?\\d))?(?![\\w]|\\.\\d)`,
  'g'
);
const H = '[0-9A-Fa-f]{1,4}';
const IPV6_BODY = [
  `(?:${H}:){7}${H}`,
  `(?:${H}:){1,7}:`,
  `(?:${H}:){1,6}:${H}`,
  `(?:${H}:){1,5}(?::${H}){1,2}`,
  `(?:${H}:){1,4}(?::${H}){1,3}`,
  `(?:${H}:){1,3}(?::${H}){1,4}`,
  `(?:${H}:){1,2}(?::${H}){1,5}`,
  `${H}:(?::${H}){1,6}`,
  `:(?::${H}){1,7}`,
].join('|');
const IPV6_RE = new RegExp(
  `(?<![\\w:.])(?:${IPV6_BODY})(?:%[\\w.]+)?(?:/(?:12[0-8]|1[01]\\d|[1-9]?\\d))?(?![\\w:])`,
  'g'
);

// A maximal run of 13+ digits with optional single spaces or hyphens.
const CARD_RE = /(?<!\d|\d[ -])\d(?:[ -]?\d){12,22}(?![ -]?\d)/g;
const IBAN_RE = /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}(?![A-Za-z0-9])/g;
const TFN_RE = /(?<!\d|\d[ -])\d{3}([ -]?)\d{3}\1\d{3}(?![ -]?\d)/g;
const MEDICARE_RE = /(?<!\d|\d[ -])[2-6]\d{3}([ -]?)\d{5}\1\d(?:(?:\1|[ ]?\/[ ]?)[1-9])?(?![ -]?\d)/g;
const TFN_LABEL = /(?:\btfn\b|\btax\s+file\s+(?:number|no\b))[^\d\n]{0,20}$/i;
const MEDICARE_LABEL = /\bmedicare\b[^\d\n]{0,25}$/i;

const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;

const KEY_RES = [
  // AWS access key IDs
  /(?<![A-Z0-9])(?:AKIA|ASIA|ABIA|ACCA|AGPA|AIDA|AIPA|ANPA|ANVA|APKA|AROA)[A-Z0-9]{16}(?![A-Z0-9])/g,
  // GitHub tokens
  /(?<![A-Za-z0-9_])(?:gh[pousr]_[A-Za-z0-9]{36,251}|github_pat_[A-Za-z0-9_]{22,251})(?![A-Za-z0-9_])/g,
  // Slack tokens
  /(?<![\w-])xox[abposr]-[A-Za-z0-9-]{10,250}(?![\w-])/g,
  // Stripe secret and restricted keys
  /(?<!\w)(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,247}(?!\w)/g,
  // Google API keys
  /(?<![\w-])AIza[0-9A-Za-z_-]{35}(?![\w-])/g,
];
// Secrets identified by the label in front of them; only the value is masked.
const AWS_SECRET_RE =
  /(\b(?:aws_?)?secret_?access_?key)(["']?\s*[:=]\s*["']?)([A-Za-z0-9/+]{40})(?![A-Za-z0-9/+=])/gi;
const BEARER_RE = /(\bBearer\s+)([A-Za-z0-9\-._~+/]{20,}=*)/g;
const LABELLED_SECRET_RE =
  /(\b(?:password|passwd|pwd|passcode|api[_-]?key|apikey|client[_-]?secret|access[_-]?token|auth[_-]?token|secret|token)\b["']?[ \t]*[:=][ \t]*["']?)([^\s"',;]{6,200})/gi;
const PEM_RE = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/g;

const JWT_RE = /(?<![\w-])eyJ[A-Za-z0-9_-]{4,}\.eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*(?![\w-])/g;

const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE =
  `(?:\\d{1,2}[/.-]\\d{1,2}[/.-](?:\\d{4}|\\d{2})` +
  `|\\d{4}[/.-]\\d{1,2}[/.-]\\d{1,2}` +
  `|\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}\\.?,? \\d{4}` +
  `|${MONTH}\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4})`;
const DOB_RE = new RegExp(
  `(\\b(?:d\\.?o\\.?b\\b\\.?|date of birth|birth ?date|birthday|born(?: on)?)[^\\d\\n]{0,20}?)(${DATE})(?![\\d/.-]?\\d)`,
  'gi'
);

function scan(re: RegExp, text: string, fn: (m: RegExpExecArray) => void): void {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    fn(m);
    if (m[0].length === 0) re.lastIndex++;
  }
}

/** Trailing punctuation that ends a sentence rather than a URL. */
function trimUrl(u: string): string {
  let out = u;
  for (;;) {
    const last = out.at(-1);
    if (!last) break;
    if ('.,;:!?\'"]}>*'.includes(last)) {
      out = out.slice(0, -1);
      continue;
    }
    if (last === ')' && (out.match(/\(/g)?.length ?? 0) < (out.match(/\)/g)?.length ?? 0)) {
      out = out.slice(0, -1);
      continue;
    }
    break;
  }
  return out;
}

/** Run every enabled line-local detector over one slice of the text. */
function detectSlice(
  text: string,
  base: number,
  full: string,
  on: Set<TypeId>,
  customRe: RegExp | null,
  out: Finding[]
): void {
  const push = (start: number, end: number, type: TypeId) => {
    if (end > start) out.push({ start: base + start, end: base + end, type });
  };

  if (on.has('email')) scan(EMAIL_RE, text, (m) => push(m.index, m.index + m[0].length, 'email'));

  if (on.has('phone')) {
    scan(PHONE_INTL_RE, text, (m) => {
      const digits = m[0].replace(/\D/g, '').length;
      const opens = m[0].split('(').length - 1;
      if (digits >= 8 && digits <= 15 && opens === m[0].split(')').length - 1 && opens <= 1) {
        push(m.index, m.index + m[0].length, 'phone');
      }
    });
    scan(PHONE_AU_RE, text, (m) => push(m.index, m.index + m[0].length, 'phone'));
    scan(PHONE_NANP_RE, text, (m) => push(m.index, m.index + m[0].length, 'phone'));
  }

  if (on.has('ip')) {
    scan(IPV4_RE, text, (m) => push(m.index, m.index + m[0].length, 'ip'));
    scan(IPV6_RE, text, (m) => {
      const groups = m[0].split(/[:%/]/).filter((g) => /^[0-9A-Fa-f]{1,4}$/.test(g));
      if (groups.length >= 2 && /\d/.test(m[0])) push(m.index, m.index + m[0].length, 'ip');
    });
  }

  if (on.has('card')) {
    scan(CARD_RE, text, (m) => {
      const ok = (s: string) => {
        const d = s.replace(/\D/g, '');
        return d.length >= 13 && d.length <= 19 && d[0]! >= '2' && d[0]! <= '6' && luhn(d);
      };
      let s = m[0];
      if (!ok(s)) {
        // Allow a short trailing group such as an expiry or CVV typed after the number.
        const cut = s.search(/[ -]\d{1,4}$/);
        if (cut === -1 || !ok(s.slice(0, cut))) return;
        s = s.slice(0, cut);
      }
      push(m.index, m.index + s.length, 'card');
    });
  }

  if (on.has('iban')) {
    scan(IBAN_RE, text, (m) => {
      // The match may run on into a following capitalised word, so try
      // shorter prefixes at each space until one validates.
      let s = m[0];
      for (;;) {
        if (ibanValid(s.replace(/ /g, ''))) {
          push(m.index, m.index + s.length, 'iban');
          return;
        }
        const sp = s.lastIndexOf(' ');
        if (sp < 15) return;
        s = s.slice(0, sp);
      }
    });
  }

  if (on.has('tfn')) {
    scan(TFN_RE, text, (m) => {
      const d = m[0].replace(/\D/g, '');
      if (!tfnValid(d)) return;
      const labelled = TFN_LABEL.test(full.slice(Math.max(0, base + m.index - 48), base + m.index));
      if (m[1] || labelled) push(m.index, m.index + m[0].length, 'tfn');
    });
  }

  if (on.has('medicare')) {
    scan(MEDICARE_RE, text, (m) => {
      const d = m[0].replace(/\D/g, '');
      if (!medicareValid(d)) return;
      const labelled = MEDICARE_LABEL.test(full.slice(Math.max(0, base + m.index - 48), base + m.index));
      if (m[1] || labelled) push(m.index, m.index + m[0].length, 'medicare');
    });
  }

  if (on.has('url')) {
    scan(URL_RE, text, (m) => {
      const u = trimUrl(m[0]);
      const q = u.indexOf('?');
      const h = u.indexOf('#');
      let cut = -1;
      if (q !== -1 && q < u.length - 1) cut = q + 1;
      else if (h !== -1 && u.indexOf('=', h) !== -1) cut = h + 1;
      if (cut !== -1) push(m.index + cut, m.index + u.length, 'url');
    });
  }

  if (on.has('key')) {
    for (const re of KEY_RES) scan(re, text, (m) => push(m.index, m.index + m[0].length, 'key'));
    scan(AWS_SECRET_RE, text, (m) => {
      const start = m.index + m[1]!.length + m[2]!.length;
      push(start, start + m[3]!.length, 'key');
    });
    scan(BEARER_RE, text, (m) => {
      const start = m.index + m[1]!.length;
      push(start, start + m[2]!.length, 'key');
    });
    scan(LABELLED_SECRET_RE, text, (m) => {
      const value = m[2]!;
      // A secret-looking value: has a digit, or is long. Keeps "Token: expired" in prose.
      if (!/\d/.test(value) && value.length < 12) return;
      const start = m.index + m[1]!.length;
      push(start, start + value.length, 'key');
    });
  }

  if (on.has('jwt')) scan(JWT_RE, text, (m) => push(m.index, m.index + m[0].length, 'jwt'));

  if (on.has('dob')) {
    scan(DOB_RE, text, (m) => {
      const start = m.index + m[1]!.length;
      push(start, start + m[2]!.length, 'dob');
    });
  }

  if (customRe) scan(customRe, text, (m) => push(m.index, m.index + m[0].length, 'custom'));
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCustomRe(raw: string): RegExp | null {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const piece of raw.split(/[\n,]/)) {
    const w = piece.trim().replace(/\s+/g, ' ');
    if (w === '' || seen.has(w.toLowerCase())) continue;
    seen.add(w.toLowerCase());
    words.push(w);
  }
  if (words.length === 0) return null;
  words.sort((a, b) => b.length - a.length);
  const alt = words.map((w) => escapeRe(w).replace(/ /g, '\\s+')).join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alt})(?![\\p{L}\\p{N}_])`, 'giu');
}

/**
 * Overlaps: the longer match wins (an email inside a URL query is covered by
 * the query), exact ties go to the higher-ranked type, and partial overlaps
 * merge so no detected character is left unmasked.
 */
function resolve(found: Finding[]): Finding[] {
  found.sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start) || TYPES[b.type].rank - TYPES[a.type].rank
  );
  const out: Finding[] = [];
  for (const f of found) {
    const last = out[out.length - 1];
    if (!last || f.start >= last.end) {
      out.push({ ...f });
      continue;
    }
    if (f.end <= last.end) continue;
    if (f.end - f.start > last.end - last.start) last.type = f.type;
    last.end = f.end;
  }
  return out;
}

/** Normalised identity of a value, so numbered placeholders repeat for the same thing. */
function identity(type: TypeId, value: string): string {
  switch (type) {
    case 'phone': {
      let d = value.replace(/\D/g, '');
      if (d.startsWith('610') && d.length === 12) d = '0' + d.slice(3);
      else if (d.startsWith('61') && d.length === 11) d = '0' + d.slice(2);
      return d;
    }
    case 'card':
    case 'tfn':
    case 'medicare':
      return value.replace(/\D/g, '');
    case 'iban':
      return value.replace(/\s/g, '').toUpperCase();
    case 'url':
    case 'key':
    case 'jwt':
      return value;
    default:
      return value.toLowerCase().replace(/\s+/g, ' ');
  }
}

/** Replacement text for each finding, in order. */
function masks(full: string, findings: Finding[], style: Style): string[] {
  const numbers = new Map<string, number>();
  const perType = new Map<TypeId, number>();
  return findings.map((f) => {
    const tag = TYPES[f.type].tag;
    if (style === 'blocks') return BLOCK;
    if (style === 'label') return `[${tag}]`;
    const id = `${f.type}\u0000${identity(f.type, full.slice(f.start, f.end))}`;
    let n = numbers.get(id);
    if (n === undefined) {
      n = (perType.get(f.type) ?? 0) + 1;
      perType.set(f.type, n);
      numbers.set(id, n);
    }
    return `[${tag}_${n}]`;
  });
}

const SAMPLE = `Hi support team,

My name is Dana Whitfield and I can't log in. My email is dana.whitfield@example.com and my mobile is 0491 570 156. The office line is (02) 5550 1234 and our US branch is on +1 (415) 555-0132. Please reply to Dana.Whitfield@example.com rather than the shared inbox.

The card on file is 4111 1111 1111 1111 and refunds go to IBAN GB82 WEST 1234 5698 7654 32. For payroll, my TFN is 123 456 782 and my Medicare number is 2123 45670 1. DOB: 14/03/1987.

The reset link was https://portal.example.com/reset?token=8f2c91e7&user=dana and the error came from 203.0.113.42 (IPv6 2001:db8:85a3::8a2e:370:7334).

The build log showed AKIAIOSFODNN7EXAMPLE and the header Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjdXN0LTU4MjEzIiwic2NvcGUiOiJ0aWNrZXRzOnJlYWQiLCJleHAiOjE3OTYwODMyMDB9.rVdB5LnddoXFz6lLiEykFI8IzxtGUyfoR3sBaq3O_vs

Order 58213 shipped on 2 December; the invoice came to 1,284.50 and I live at 14 Wattle Street, Katoomba.`;

/* ======================================================================
   UI
   ====================================================================== */

const root = document.querySelector<HTMLElement>('[data-tool="text-redactor"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#red-input', root)!;
  const sampleBtn = $<HTMLButtonElement>('#red-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#red-clear', root)!;
  const typeBoxes = $$<HTMLInputElement>('[data-red-type]', root);
  const styleSelect = $<HTMLSelectElement>('#red-style', root)!;
  const custom = $<HTMLTextAreaElement>('#red-custom', root)!;
  const runBtn = $<HTMLButtonElement>('#red-run', root)!;
  const status = $('#red-status', root)!;
  const error = $('#red-error', root)!;
  const total = $('#red-total', root)!;
  const tally = $<HTMLUListElement>('#red-tally', root)!;
  const preview = $('#red-preview', root)!;
  const output = $<HTMLTextAreaElement>('#red-output', root)!;
  const outputNote = $('#red-output-note', root)!;
  const copyBtn = $<HTMLButtonElement>('#red-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#red-download', root)!;

  /** Above this many characters, typing no longer triggers a scan; the Redact button does. */
  const LIVE_LIMIT = 200_000;
  /** Scan this much text per task so a huge paste never blocks input for long. */
  const SLICE = 64 * 1024;
  /** Characters of highlighted preview rendered into the DOM. Output always has everything. */
  const PREVIEW_CAP = 100_000;
  /** Characters shown in the output box; laying out megabytes of textarea blocks the page. Copy and Download use the full text. */
  const OUTPUT_CAP = 500_000;

  const placeholderHtml = preview.innerHTML;
  const defaultStatus = status.textContent ?? '';

  let runId = 0;
  let last: { text: string; findings: Finding[] } | null = null;
  /** The complete redacted text; the output box may show only the start of it. */
  let redacted = '';

  function showOutput(text: string): void {
    redacted = text;
    const capped = text.length > OUTPUT_CAP;
    output.value = capped ? text.slice(0, OUTPUT_CAP) : text;
    outputNote.hidden = !capped;
    outputNote.textContent = capped
      ? `The box shows the first ${OUTPUT_CAP.toLocaleString('en-AU')} characters. Copy and Download include all ${text.length.toLocaleString('en-AU')}.`
      : '';
  }

  function enabledTypes(): Set<TypeId> {
    const on = new Set<TypeId>();
    for (const box of typeBoxes) if (box.checked) on.add(box.dataset.redType as TypeId);
    return on;
  }

  async function detect(full: string, on: Set<TypeId>, customRe: RegExp | null, id: number): Promise<Finding[] | null> {
    const found: Finding[] = [];
    let pos = 0;
    while (pos < full.length) {
      let end = Math.min(full.length, pos + SLICE);
      if (end < full.length) {
        // Cut after a newline (patterns never span lines), or failing that a space.
        const nl = full.lastIndexOf('\n', end);
        const sp = full.lastIndexOf(' ', end);
        if (nl > pos) end = nl + 1;
        else if (sp > pos) end = sp + 1;
      }
      detectSlice(full.slice(pos, end), pos, full, on, customRe, found);
      pos = end;
      if (pos < full.length) {
        await new Promise((r) => setTimeout(r, 0));
        if (id !== runId) return null;
      }
    }
    // Private key blocks span lines, so they are found over the whole text in one cheap pass.
    if (on.has('key')) scan(PEM_RE, full, (m) => found.push({ start: m.index, end: m.index + m[0].length, type: 'key' }));
    if (full.length > SLICE) {
      await new Promise((r) => setTimeout(r, 0));
      if (id !== runId) return null;
    }
    return resolve(found);
  }

  function renderCounts(findings: Finding[] | null): void {
    tally.textContent = '';
    if (findings === null) {
      total.textContent = '–';
      return;
    }
    total.textContent = findings.length.toLocaleString('en-AU');
    const byType = new Map<TypeId, number>();
    for (const f of findings) byType.set(f.type, (byType.get(f.type) ?? 0) + 1);
    for (const t of TYPE_ORDER) {
      const n = byType.get(t);
      if (!n) continue;
      const li = document.createElement('li');
      li.className = 'badge';
      li.dataset.type = t;
      const count = document.createElement('strong');
      count.textContent = n.toLocaleString('en-AU');
      li.append(`${TYPES[t].label} `, count);
      tally.appendChild(li);
    }
  }

  function renderPreview(full: string, findings: Finding[], replacements: string[], style: Style): void {
    const frag = document.createDocumentFragment();
    const cap = Math.min(full.length, PREVIEW_CAP);
    let pos = 0;
    for (let i = 0; i < findings.length; i++) {
      const f = findings[i]!;
      if (f.start >= cap) break;
      if (f.start > pos) frag.append(full.slice(pos, f.start));
      const mark = document.createElement('mark');
      mark.textContent = full.slice(f.start, f.end);
      mark.dataset.tag = style === 'numbered' ? replacements[i]!.slice(1, -1) : TYPES[f.type].tag;
      mark.title = TYPES[f.type].label;
      frag.append(mark);
      pos = f.end;
    }
    if (pos < cap) frag.append(full.slice(pos, cap));
    if (full.length > PREVIEW_CAP) {
      const more = document.createElement('span');
      more.className = 'red-more';
      more.textContent = `Preview shows the first ${PREVIEW_CAP.toLocaleString('en-AU')} characters. The redacted text below covers all ${full.length.toLocaleString('en-AU')}.`;
      frag.append(more);
    }
    preview.textContent = '';
    preview.append(frag);
  }

  /**
   * Output first, then counts and preview. With `pause`, the two halves run
   * as separate tasks so a large result never holds the page for long.
   */
  async function render(full: string, findings: Finding[], pause?: () => Promise<boolean>): Promise<void> {
    const style = styleSelect.value as Style;
    const reps = masks(full, findings, style);
    const parts: string[] = [];
    let pos = 0;
    findings.forEach((f, i) => {
      parts.push(full.slice(pos, f.start), reps[i]!);
      pos = f.end;
    });
    parts.push(full.slice(pos));
    showOutput(parts.join(''));
    if (pause && !(await pause())) return;
    renderCounts(findings);
    renderPreview(full, findings, reps, style);
  }

  function reset(): void {
    runId++;
    last = null;
    showOutput('');
    preview.innerHTML = placeholderHtml;
    renderCounts(null);
    error.textContent = '';
    status.textContent = defaultStatus;
  }

  async function run(): Promise<void> {
    const full = input.value;
    if (full === '') {
      reset();
      return;
    }
    const id = ++runId;
    error.textContent = '';
    const on = enabledTypes();
    let customRe: RegExp | null = null;
    try {
      customRe = buildCustomRe(custom.value);
    } catch {
      error.textContent = 'One of the custom words could not be used as a search term. Remove unusual symbols and try again.';
    }
    const big = full.length > SLICE;
    if (big) {
      status.textContent = `Scanning ${formatBytes(new TextEncoder().encode(full).length)}…`;
      runBtn.disabled = true;
    }
    const started = performance.now();
    let findings: Finding[] | null;
    try {
      findings = await detect(full, on, customRe, id);
    } catch {
      findings = null;
      if (id === runId) error.textContent = 'Scanning failed on this text. Try a smaller piece at a time.';
    } finally {
      if (id === runId) runBtn.disabled = false;
    }
    if (findings === null || id !== runId) return;
    last = { text: full, findings };
    // Yield between stages on big inputs; a newer run cancels this one.
    const pause = big
      ? () => new Promise<boolean>((r) => setTimeout(() => r(id === runId), 0))
      : undefined;
    if (pause && !(await pause())) return;
    await render(full, findings, pause);
    if (id !== runId) return;
    const ms = Math.round(performance.now() - started);
    status.textContent =
      on.size === 0 && !customRe
        ? 'Every detector is switched off, so nothing is masked.'
        : findings.length === 0
          ? `Nothing matched (${ms} ms). That does not mean the text is clean; read it through.`
          : `Masked ${findings.length} item${findings.length === 1 ? '' : 's'} in ${ms} ms.`;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  function schedule(): void {
    clearTimeout(timer);
    if (input.value.length > LIVE_LIMIT) {
      runId++; // cancel any scan in flight; the result would be stale
      status.textContent = 'Large text: press Redact to scan it.';
      return;
    }
    timer = setTimeout(() => void run(), 150);
  }

  input.addEventListener('input', schedule);
  onInput(custom, schedule, 0);
  for (const box of typeBoxes) box.addEventListener('change', schedule);
  styleSelect.addEventListener('change', () => {
    // Masks change but matches don't; reuse them when the text is unchanged.
    if (last && last.text === input.value) void render(last.text, last.findings);
    else schedule();
  });
  runBtn.addEventListener('click', () => {
    clearTimeout(timer);
    void run();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      clearTimeout(timer);
      void run();
    }
  });

  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE;
    clearTimeout(timer);
    void run();
    input.focus();
    // Keep the start of the example in view rather than jumping to the caret at the end.
    input.setSelectionRange(0, 0);
    input.scrollTop = 0;
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearTimeout(timer);
    reset();
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (redacted === '') {
      showToast('Paste some text to redact first.', 'error');
      return;
    }
    downloadText(redacted, 'redacted.txt');
  });

  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  copyBtn.addEventListener('click', () => {
    if (redacted === '') {
      showToast('Paste some text to redact first.', 'error');
      return;
    }
    void copyText(redacted).then((ok) => {
      if (!ok) return;
      clearTimeout(copiedTimer);
      copyBtn.textContent = 'Copied';
      copyBtn.dataset.copied = '';
      copiedTimer = setTimeout(() => {
        copyBtn.textContent = 'Copy';
        delete copyBtn.dataset.copied;
      }, 1400);
    });
  });

  // Text the browser restored on back navigation.
  if (input.value !== '') schedule();
}
