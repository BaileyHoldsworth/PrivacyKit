import { $, $$ } from '../../lib/dom';
import { COUNTRIES, type Country } from './countries';

/*
 * IBAN validation per ISO 13616: country length, BBAN character classes from
 * the SWIFT registry layout, and the ISO 7064 mod 97-10 checksum, worked in
 * 9-digit pieces exactly as a person would do it on paper. Pure helpers are
 * exported for the build-time render in Ui.astro; DOM wiring is at the bottom.
 */

/** Registry example IBANs, published by SWIFT for testing. */
export const SAMPLES: { label: string; iban: string }[] = [
  { label: 'Germany', iban: 'DE89 3704 0044 0532 0130 00' },
  { label: 'United Kingdom', iban: 'GB29 NWBK 6016 1331 9268 19' },
  { label: 'France', iban: 'FR14 2004 1010 0505 0001 3M02 606' },
  { label: 'Netherlands', iban: 'NL91 ABNA 0417 1643 00' },
  { label: 'Spain', iban: 'ES91 2100 0418 4502 0005 1332' },
  { label: 'Italy', iban: 'IT60 X054 2811 1010 0000 0123 456' },
  { label: 'Ireland', iban: 'IE29 AIBK 9311 5212 3456 78' },
  { label: 'Switzerland', iban: 'CH93 0076 2011 6238 5295 7' },
  { label: 'UAE', iban: 'AE07 0331 2345 6789 0123 456' },
];

export const MAX_LEN = 34;

const LABELS: Record<string, string> = {
  b: 'Bank code',
  s: 'Branch code',
  c: 'Account number',
  x: 'National check digits',
  p: 'Account number prefix',
  t: 'Account type',
  m: 'Currency code',
  i: 'Account holder ID (kennitala)',
  n: 'Owner account number',
  a: 'Balance account number',
  '0': 'Reserved (always 0)',
};

/** Country-specific names for the fields people know by another name. */
const LABEL_OVERRIDES: Record<string, Record<string, string>> = {
  GB: { b: 'Bank code (from the BIC)', s: 'Sort code' },
  IE: { b: 'Bank code (from the BIC)', s: 'Sort code' },
  DE: { b: 'Bank code (Bankleitzahl)' },
  FR: { b: 'Bank code (code banque)', s: 'Branch code (code guichet)', x: 'RIB key' },
  MC: { b: 'Bank code (code banque)', s: 'Branch code (code guichet)', x: 'RIB key' },
  IT: { x: 'CIN check character', b: 'Bank code (ABI)', s: 'Branch code (CAB)' },
  SM: { x: 'CIN check character', b: 'Bank code (ABI)', s: 'Branch code (CAB)' },
  NL: { b: 'Bank code (from the BIC)', x: 'Check digit' },
  FI: { b: 'Bank and branch code' },
  RO: { b: 'Bank code (from the BIC)', c: 'Branch and account number' },
  ES: { x: 'Control digits' },
};

export interface Field {
  label: string;
  value: string;
  /** 1-based position of the field's first character in the IBAN. */
  start: number;
}

export interface Mod97Step {
  n: string;
  r: number;
}

export type Status = 'empty' | 'short' | 'error' | 'invalid' | 'valid';

export interface Analysis {
  status: Status;
  error: string;
  iban: string;
  country: Country | null;
  problems: string[];
  rearranged: string;
  letters: { ch: string; value: number }[];
  digits: string;
  steps: Mod97Step[];
  remainder: number | null;
  expectedCheck: string;
  fields: Field[];
  formatted: string;
}

/** Strip spaces, hyphens, dots and an "IBAN" prefix, and upper-case. */
export function normalise(raw: string): string {
  return raw
    .trim()
    .replace(/^iban[:\s]*/i, '')
    .replace(/[\s.\- ]/g, '')
    .toUpperCase();
}

export function formatIban(iban: string): string {
  return iban.replace(/(.{4})(?=.)/g, '$1 ');
}

/** A=10 … Z=35, digits unchanged. */
export function toDigits(s: string): string {
  return s.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
}

/** D mod 97 in pieces of at most nine digits, keeping each step. */
export function mod97Steps(d: string): Mod97Step[] {
  const steps: Mod97Step[] = [];
  let i = Math.min(9, d.length);
  let n = d.slice(0, i);
  let r = Number(n) % 97;
  steps.push({ n, r });
  while (i < d.length) {
    const take = 9 - String(r).length;
    n = String(r) + d.slice(i, i + take);
    i += take;
    r = Number(n) % 97;
    steps.push({ n, r });
  }
  return steps;
}

function mod97(d: string): number {
  let r = 0;
  for (let i = 0; i < d.length; i += 7) r = Number(String(r) + d.slice(i, i + 7)) % 97;
  return r;
}

/** The two check digits that make country + BBAN pass. */
export function checkDigitsFor(code: string, bban: string): string {
  const r = mod97(toDigits(bban + code + '00'));
  return String(98 - r).padStart(2, '0');
}

/** Parse a BBAN format like "4a,6n,8c" into a per-character class string. */
function classes(format: string): string {
  return format
    .split(',')
    .map((part) => part.slice(-1).repeat(parseInt(part, 10)))
    .join('');
}

const CLASS_TEST: Record<string, RegExp> = { n: /[0-9]/, a: /[A-Z]/, c: /[A-Z0-9]/ };
const CLASS_NAME: Record<string, string> = { n: 'a digit', a: 'a letter', c: 'a letter or digit' };

/** "4a,14n" as words: "4 letters, then 14 digits". */
export function describeBban(format: string): string {
  const words: Record<string, [string, string]> = {
    n: ['digit', 'digits'],
    a: ['letter', 'letters'],
    c: ['letter or digit', 'letters or digits'],
  };
  return format
    .split(',')
    .map((part) => {
      const n = parseInt(part, 10);
      const w = words[part.slice(-1)]!;
      return `${n} ${n === 1 ? w[0] : w[1]}`;
    })
    .join(', then ');
}

function fieldsOf(country: Country, iban: string): Field[] {
  const fields: Field[] = [];
  const s = country.structure;
  const over = LABEL_OVERRIDES[country.code] ?? {};
  for (let i = 0; i < s.length; ) {
    const k = s[i]!;
    let j = i;
    while (j < s.length && s[j] === k) j++;
    let label = over[k] ?? LABELS[k] ?? 'Other';
    if (k === 'x' && j - i === 1 && !over[k]) label = 'National check digit';
    fields.push({ label, value: iban.slice(4 + i, 4 + j), start: 5 + i });
    i = j;
  }
  return fields;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function analyse(raw: string): Analysis {
  const a: Analysis = {
    status: 'empty',
    error: '',
    iban: '',
    country: null,
    problems: [],
    rearranged: '',
    letters: [],
    digits: '',
    steps: [],
    remainder: null,
    expectedCheck: '',
    fields: [],
    formatted: '',
  };
  const iban = normalise(raw);
  if (!iban) return a;
  a.iban = iban;

  const bad = iban.replace(/[A-Z0-9]/g, '');
  if (bad) {
    a.status = 'error';
    a.error = `An IBAN holds only letters A to Z and digits. Remove “${Array.from(bad)[0]}”.`;
    return a;
  }
  if (iban.length > MAX_LEN) {
    a.status = 'error';
    a.error = `That is ${iban.length} characters. No IBAN is longer than ${MAX_LEN}.`;
    return a;
  }
  if (iban.length < 5) {
    a.status = 'short';
    return a;
  }
  a.formatted = formatIban(iban);

  const code = iban.slice(0, 2);
  const check = iban.slice(2, 4);
  const bban = iban.slice(4);
  const country = COUNTRIES.get(code) ?? null;
  a.country = country;

  if (!/^[A-Z]{2}$/.test(code)) a.problems.push(`An IBAN must start with a two-letter country code, not “${code}”.`);
  else if (!country) a.problems.push(`${code} is not one of the 89 countries in the IBAN registry.`);
  if (!/^\d\d$/.test(check)) a.problems.push(`Characters 3 and 4 must be the two check digits, not “${check}”.`);

  if (country) {
    if (iban.length !== country.length) {
      const diff = iban.length - country.length;
      a.problems.push(
        `IBANs from ${country.name} have ${country.length} characters; this one has ${iban.length} (${plural(Math.abs(diff), 'character')} ${diff > 0 ? 'too many' : 'short'}).`,
      );
    }
    const cls = classes(country.bban);
    for (let i = 0; i < Math.min(cls.length, bban.length); i++) {
      const k = cls[i]!;
      if (!CLASS_TEST[k]!.test(bban[i]!)) {
        const hint = bban[i] === 'O' && k === 'n' ? ' (a letter O where a zero belongs?)' : '';
        a.problems.push(`Character ${i + 5} is “${bban[i]}”, but IBANs from ${country.name} need ${CLASS_NAME[k]} there${hint}.`);
        break;
      }
    }
    a.fields = fieldsOf(country, iban);
  }

  // Mod 97 is defined for any alphanumeric string, so show it regardless.
  a.rearranged = bban + code + check;
  const seen = new Set<string>();
  for (const ch of a.rearranged) {
    if (/[A-Z]/.test(ch) && !seen.has(ch)) {
      seen.add(ch);
      a.letters.push({ ch, value: ch.charCodeAt(0) - 55 });
    }
  }
  a.digits = toDigits(a.rearranged);
  a.steps = mod97Steps(a.digits);
  a.remainder = a.steps[a.steps.length - 1]!.r;
  if (/^[A-Z]{2}$/.test(code)) a.expectedCheck = checkDigitsFor(code, bban);
  if (a.remainder !== 1) {
    a.problems.push(
      a.expectedCheck && /^\d\d$/.test(check)
        ? `The checksum fails: the remainder is ${a.remainder}, not 1. For this country code and BBAN the check digits would be ${a.expectedCheck}, not ${check}, so a character is probably mistyped.`
        : `The checksum fails: the remainder is ${a.remainder}, not 1.`,
    );
  }
  a.status = a.problems.length ? 'invalid' : 'valid';
  return a;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Everything the result area shows, shared by the build-time and live renders. */
export function view(a: Analysis) {
  const has = a.status === 'valid' || a.status === 'invalid';
  const c = a.country;
  let verdict = 'Paste or type an IBAN to check it.';
  if (a.status === 'valid') {
    verdict = `Valid IBAN (${c!.name}): ${c!.length} characters, the BBAN matches the national format, and the mod 97 remainder is 1. That proves the number is well formed, not that the account is open.`;
  } else if (a.status === 'invalid') {
    verdict = a.problems.length === 1 ? a.problems[0]! : `${a.problems.length} problems found.`;
  } else if (a.status === 'error') {
    verdict = 'Fix the input to check it.';
  } else if (a.status === 'short') {
    verdict = 'Keep typing: an IBAN is a two-letter country code, two check digits, then the national account number.';
  }
  const problemsHtml =
    a.status === 'invalid' && a.problems.length > 1 ? a.problems.map((p) => `<li>${esc(p)}</li>`).join('') : '';
  const fieldsHtml = has
    ? [
        { label: 'Country', value: c ? `${a.iban.slice(0, 2)} (${c.name})` : a.iban.slice(0, 2) },
        { label: 'IBAN check digits', value: a.iban.slice(2, 4) },
        ...a.fields.map((f) => ({ label: f.label, value: f.value || '–' })),
        { label: 'BBAN (national account number)', value: a.iban.slice(4) || '–' },
      ]
        .map((f) => `<li><span class="iban-k">${esc(f.label)}</span><code>${esc(f.value)}</code></li>`)
        .join('')
    : '';
  const lettersText = a.letters.length ? a.letters.map((l) => `${l.ch} = ${l.value}`).join(', ') : 'no letters to convert';
  const stepsHtml = a.steps
    .map((s) => `<li><code>${s.n}</code> mod 97 = <strong>${s.r}</strong></li>`)
    .join('');
  return {
    has,
    badge: a.status === 'valid' ? 'Valid' : a.status === 'invalid' ? 'Invalid' : '',
    badgeClass: a.status === 'valid' ? 'badge badge-ok' : 'badge badge-danger',
    verdict,
    problemsHtml,
    formatted: has ? a.formatted : '–',
    electronic: has ? a.iban : '',
    country: has ? (c ? c.name : 'Unknown') : '–',
    length: has ? (c ? `${a.iban.length} of ${c.length}` : String(a.iban.length)) : '–',
    check: has ? (a.remainder === 1 ? a.iban.slice(2, 4) : `${a.iban.slice(2, 4)}, should be ${a.expectedCheck || '?'}`) : '–',
    remainder: has && a.remainder !== null ? String(a.remainder) : '–',
    format: has && c ? `${c.name}: ${c.length} characters. After the country code and check digits come ${describeBban(c.bban)}.` : '',
    fieldsHtml,
    rearranged: has ? a.rearranged : '',
    letters: has ? lettersText : '',
    digits: has ? a.digits : '',
    stepsHtml: has ? stepsHtml : '',
    conclusion: has
      ? a.remainder === 1
        ? 'The remainder is 1, so the check digits are right.'
        : `The remainder is ${a.remainder}, not 1, so the check fails.${a.expectedCheck ? ` Check digits that would pass: ${a.expectedCheck} (98 minus the remainder of the same number with 00 in their place).` : ''}`
      : '',
  };
}

// ------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="iban-validator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLInputElement>('#iban-input', root)!;
  const error = $('#iban-error', root)!;
  const out = {
    badge: $('#iban-badge', root)!,
    verdict: $('#iban-verdict', root)!,
    problems: $('#iban-problems', root)!,
    formatted: $('#iban-formatted', root)!,
    electronic: $('#iban-electronic', root)!,
    country: $('#iban-country', root)!,
    length: $('#iban-length', root)!,
    check: $('#iban-check', root)!,
    remainder: $('#iban-remainder', root)!,
    format: $('#iban-format', root)!,
    fields: $('#iban-fields', root)!,
    rearranged: $('#iban-rearranged', root)!,
    letters: $('#iban-letters', root)!,
    digits: $('#iban-digits', root)!,
    steps: $('#iban-steps', root)!,
    conclusion: $('#iban-conclusion', root)!,
    work: $('#iban-work', root)!,
  };
  const copyBtns = $$<HTMLButtonElement>('[data-iban-copy]', root);
  const clearBtn = $<HTMLButtonElement>('#iban-clear', root)!;

  function render(): void {
    const a = analyse(input.value);
    const v = view(a);
    error.textContent = a.error;
    input.setAttribute('aria-invalid', a.status === 'error' || a.status === 'invalid' ? 'true' : 'false');
    out.badge.className = v.badgeClass;
    out.badge.textContent = v.badge;
    out.badge.hidden = !v.badge;
    out.verdict.textContent = v.verdict;
    out.problems.innerHTML = v.problemsHtml;
    out.formatted.textContent = v.formatted;
    out.electronic.textContent = v.electronic;
    out.country.textContent = v.country;
    out.length.textContent = v.length;
    out.check.textContent = v.check;
    out.remainder.textContent = v.remainder;
    out.format.textContent = v.format;
    out.fields.innerHTML = v.fieldsHtml;
    out.rearranged.textContent = v.rearranged;
    out.letters.textContent = v.letters;
    out.digits.textContent = v.digits;
    out.steps.innerHTML = v.stepsHtml;
    out.conclusion.textContent = v.conclusion;
    out.work.hidden = !v.has;
    copyBtns.forEach((b) => (b.disabled = !v.has));
  }

  input.addEventListener('input', render);
  $$<HTMLButtonElement>('[data-iban-sample]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.ibanSample ?? '';
      render();
    });
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    render();
    input.focus();
  });
  clearBtn.disabled = false;
  render();
}
