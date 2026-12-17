import { $, $$ } from '../../lib/dom';

/*
 * Credit card number checks: Luhn (mod 10) with every step kept for display,
 * network detection from IIN prefix ranges, and length rules per network.
 * Pure helpers are exported (Ui.astro renders the default number with them at
 * build time); the DOM wiring is at the bottom. Nothing here touches the
 * network.
 */

export interface Network {
  id: string;
  name: string;
  /** Number lengths the network issues. */
  lengths: number[];
  /** Inclusive IIN prefix ranges; both ends have the same number of digits. */
  ranges: [string, string][];
}

const span = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const NETWORKS: Network[] = [
  { id: 'visa', name: 'Visa', lengths: [13, 16, 19], ranges: [['4', '4']] },
  { id: 'mastercard', name: 'Mastercard', lengths: [16], ranges: [['51', '55'], ['2221', '2720']] },
  { id: 'amex', name: 'American Express', lengths: [15], ranges: [['34', '34'], ['37', '37']] },
  { id: 'discover', name: 'Discover', lengths: span(16, 19), ranges: [['6011', '6011'], ['644', '649'], ['65', '65']] },
  { id: 'jcb', name: 'JCB', lengths: span(16, 19), ranges: [['3528', '3589']] },
  { id: 'unionpay', name: 'UnionPay', lengths: span(16, 19), ranges: [['62', '62']] },
  {
    id: 'diners',
    name: 'Diners Club',
    lengths: span(14, 19),
    ranges: [['30', '30'], ['36', '36'], ['38', '39']],
  },
  {
    id: 'maestro',
    name: 'Maestro',
    lengths: span(12, 19),
    ranges: [['5018', '5018'], ['5020', '5020'], ['5038', '5038'], ['5893', '5893'], ['6304', '6304'], ['6759', '6759'], ['6761', '6763']],
  },
  { id: 'mir', name: 'Mir', lengths: span(16, 19), ranges: [['2200', '2204']] },
];

/** Major industry identifier: what the first digit says about the issuer. */
export const MII: Record<string, string> = {
  '0': 'ISO/TC 68 and other industry assignments',
  '1': 'Airlines',
  '2': 'Airlines, financial and future industry assignments',
  '3': 'Travel and entertainment',
  '4': 'Banking and financial',
  '5': 'Banking and financial',
  '6': 'Merchandising and banking',
  '7': 'Petroleum and other future industry assignments',
  '8': 'Healthcare, telecommunications and other future assignments',
  '9': 'National assignment',
};

/** Published sandbox numbers (Stripe and Braintree documentation). */
export const SAMPLES: { label: string; number: string }[] = [
  { label: 'Visa', number: '4012 8888 8888 1881' },
  { label: 'Mastercard', number: '5555 5555 5555 4444' },
  { label: 'Mastercard 2-series', number: '2223 0031 2200 3222' },
  { label: 'Amex', number: '3782 822463 10005' },
  { label: 'Discover', number: '6011 1111 1111 1117' },
  { label: 'JCB', number: '3566 0020 2036 0505' },
  { label: 'UnionPay', number: '6200 0000 0000 0005' },
  { label: 'Diners Club', number: '3622 720627 1667' },
  { label: 'Maestro', number: '6304 0000 0000 0000' },
];

export const MIN_DIGITS = 8;
export const MAX_DIGITS = 19;

export interface Step {
  digit: number;
  doubled: boolean;
  /** digit × 2 when doubled, else the digit. */
  product: number;
  /** What the digit adds to the sum (product, minus 9 when it exceeds 9). */
  value: number;
  isCheck: boolean;
}

export type Status = 'empty' | 'error' | 'short' | 'valid' | 'warn' | 'invalid';

export interface Analysis {
  status: Status;
  digits: string;
  error: string;
  network: Network | null;
  /** Networks a partial number could still belong to. */
  possible: Network[];
  steps: Step[];
  sum: number;
  luhnOk: boolean;
  /** The check digit the other digits call for. */
  expectedCheck: number;
  formatted: string;
  lengthOk: boolean | null;
  lengthNote: string;
  verdict: string;
  badge: string;
}

/** Luhn steps, left to right, doubling every second digit counted from the right. */
export function luhnSteps(digits: string): Step[] {
  const n = digits.length;
  return Array.from(digits, (ch, i) => {
    const digit = ch.charCodeAt(0) - 48;
    const fromRight = n - 1 - i;
    const doubled = fromRight % 2 === 1;
    const product = doubled ? digit * 2 : digit;
    return { digit, doubled, product, value: product > 9 ? product - 9 : product, isCheck: fromRight === 0 };
  });
}

/** The digit that, appended to `payload`, makes the whole number pass. */
export function checkDigitFor(payload: string): number {
  const sum = luhnSteps(payload + '0').reduce((s, st) => s + st.value, 0);
  return (10 - (sum % 10)) % 10;
}

function inRange(digits: string, from: string, to: string): 'full' | 'partial' | null {
  const L = from.length;
  if (digits.length >= L) {
    const p = Number(digits.slice(0, L));
    return p >= Number(from) && p <= Number(to) ? 'full' : null;
  }
  const lo = Number(digits.padEnd(L, '0'));
  const hi = Number(digits.padEnd(L, '9'));
  return lo <= Number(to) && hi >= Number(from) ? 'partial' : null;
}

/** Most specific network for the prefix, plus every network still possible. */
export function detectNetwork(digits: string): { network: Network | null; possible: Network[] } {
  if (!digits) return { network: null, possible: [] };
  let best: Network | null = null;
  let bestLen = 0;
  const possible: Network[] = [];
  for (const net of NETWORKS) {
    let partial = false;
    for (const [from, to] of net.ranges) {
      const hit = inRange(digits, from, to);
      if (hit === 'full' && from.length > bestLen) {
        best = net;
        bestLen = from.length;
      } else if (hit === 'partial') partial = true;
    }
    if (partial) possible.push(net);
  }
  return { network: best, possible: best ? [] : possible };
}

/** Digit group sizes used when the number is printed on a card. */
function groupSizes(digits: string, net: Network | null): number[] {
  if (net?.id === 'amex' || digits.length === 15) return [4, 6, 5];
  if ((net?.id === 'diners' && digits.startsWith('36')) || digits.length === 14) return [4, 6, 4];
  if (digits.length === 13) return [4, 3, 3, 3];
  return [];
}

export function formatCardNumber(digits: string, net: Network | null): string {
  const sizes = groupSizes(digits, net);
  const out: string[] = [];
  let i = 0;
  for (const size of sizes) {
    if (i >= digits.length) break;
    out.push(digits.slice(i, i + size));
    i += size;
  }
  for (; i < digits.length; i += 4) out.push(digits.slice(i, i + 4));
  return out.join(' ');
}

function listLengths(lengths: number[]): string {
  if (lengths.length > 2 && lengths.every((l, i) => i === 0 || l === lengths[i - 1]! + 1)) {
    return `${lengths[0]} to ${lengths[lengths.length - 1]}`;
  }
  if (lengths.length === 1) return String(lengths[0]);
  return `${lengths.slice(0, -1).join(', ')} or ${lengths[lengths.length - 1]}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function analyse(raw: string): Analysis {
  const base: Analysis = {
    status: 'empty',
    digits: '',
    error: '',
    network: null,
    possible: [],
    steps: [],
    sum: 0,
    luhnOk: false,
    expectedCheck: 0,
    formatted: '',
    lengthOk: null,
    lengthNote: '',
    verdict: 'Type or paste a card number to check it.',
    badge: '',
  };
  const trimmed = raw.trim();
  if (!trimmed) return base;

  const bad = trimmed.replace(/[\d\s.\- ]/g, '');
  if (bad) {
    const ch = Array.from(bad)[0]!;
    return {
      ...base,
      status: 'error',
      error: `Card numbers are digits only. Remove “${ch}” (spaces and hyphens are fine).`,
      verdict: 'Fix the input to check it.',
    };
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length > MAX_DIGITS) {
    return {
      ...base,
      status: 'error',
      digits,
      error: `That is ${digits.length} digits. Card numbers have at most ${MAX_DIGITS} (ISO/IEC 7812).`,
      verdict: 'Too many digits to be a card number.',
    };
  }

  const { network, possible } = detectNetwork(digits);
  const steps = luhnSteps(digits);
  const sum = steps.reduce((s, st) => s + st.value, 0);
  const luhnOk = sum % 10 === 0;
  const expectedCheck = checkDigitFor(digits.slice(0, -1));
  const formatted = formatCardNumber(digits, network);
  const a: Analysis = { ...base, digits, network, possible, steps, sum, luhnOk, expectedCheck, formatted };

  if (network) {
    a.lengthOk = network.lengths.includes(digits.length);
    a.lengthNote = `${network.name} numbers have ${listLengths(network.lengths)} digits; this one has ${digits.length}.`;
  } else {
    a.lengthOk = digits.length >= MIN_DIGITS && digits.length <= MAX_DIGITS;
    a.lengthNote =
      possible.length > 0
        ? `Could still be ${possible.map((p) => p.name).join(' or ')}. Type more digits to narrow it down.`
        : `No network in this tool's list starts with ${digits.slice(0, Math.min(4, digits.length))}. This number has ${digits.length} digits.`;
  }

  if (digits.length < MIN_DIGITS) {
    a.status = 'short';
    a.badge = 'Keep typing';
    a.verdict = `${plural(digits.length, 'digit')} so far. Card numbers have at least ${MIN_DIGITS}, and most have 15 or 16.`;
    return a;
  }
  if (!luhnOk) {
    a.status = 'invalid';
    a.badge = 'Invalid';
    a.verdict = `Fails the Luhn check: the sum is ${sum}, which is not a multiple of 10. With these first ${digits.length - 1} digits, the last digit would have to be ${expectedCheck}.`;
    return a;
  }
  if (network && a.lengthOk) {
    a.status = 'valid';
    a.badge = 'Valid';
    a.verdict = `Passes the Luhn check (sum ${sum}) and has a valid ${network.name} length. The digits are well formed; only the issuer can say whether the card exists.`;
    return a;
  }
  a.status = 'warn';
  a.badge = 'Check length';
  a.verdict = network
    ? `Passes the Luhn check (sum ${sum}), but ${network.name} does not issue ${digits.length}-digit numbers, so a digit is probably missing or extra.`
    : `Passes the Luhn check (sum ${sum}), but the first digits match none of the networks this tool knows.`;
  if (!network) a.badge = 'Unknown network';
  return a;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** HTML for the digit-by-digit working (digits only, so safe to inject). */
export function stepsHtml(a: Analysis): string {
  if (!a.steps.length) return '';
  return a.steps
    .map((st) => {
      const cls = ['ccv-cell', st.doubled ? 'is-doubled' : '', st.isCheck ? 'is-check' : ''].filter(Boolean).join(' ');
      const mid = st.doubled ? `×2=${st.product}` : '';
      const title = st.doubled
        ? st.product > 9
          ? `${st.digit} doubled is ${st.product}; ${st.product} minus 9 is ${st.value}`
          : `${st.digit} doubled is ${st.product}`
        : st.isCheck
          ? `Check digit ${st.digit}, added as it is`
          : `${st.digit}, added as it is`;
      return `<span class="${cls}" title="${esc(title)}"><span class="ccv-d">${st.digit}</span><span class="ccv-x">${mid}</span><span class="ccv-v">${st.value}</span></span>`;
    })
    .join('');
}

export function sumLine(a: Analysis): string {
  if (!a.steps.length) return '';
  const terms = a.steps.map((s) => s.value).join(' + ');
  const mod = a.sum % 10;
  return `${terms} = ${a.sum}. ${a.sum} mod 10 = ${mod}, so the check ${mod === 0 ? 'passes' : 'fails'}.`;
}

export function networkLabel(a: Analysis): string {
  if (a.network) return a.network.name;
  if (a.possible.length === 1) return `${a.possible[0]!.name}?`;
  return a.digits ? 'Not recognised' : '–';
}

const BADGE_CLASS: Record<Status, string> = {
  empty: 'badge',
  error: 'badge badge-danger',
  short: 'badge',
  valid: 'badge badge-ok',
  warn: 'badge badge-warn',
  invalid: 'badge badge-danger',
};

/** Every piece of text the result area shows, shared by the build-time render and the live one. */
export function view(a: Analysis) {
  const has = a.status !== 'empty' && a.status !== 'error';
  return {
    has,
    badge: a.badge,
    badgeClass: BADGE_CLASS[a.status],
    verdict: a.verdict,
    formatted: has ? a.formatted : '–',
    digits: has ? a.digits : '',
    network: has ? networkLabel(a) : '–',
    length: has ? String(a.digits.length) : '–',
    sum: has ? String(a.sum) : '–',
    check:
      has && a.digits.length > 1
        ? a.luhnOk
          ? a.digits.slice(-1)
          : `${a.digits.slice(-1)}, should be ${a.expectedCheck}`
        : '–',
    lengthNote: has ? a.lengthNote : '',
    iin:
      has && a.digits.length >= 6
        ? `IIN (first 8 digits; older systems use 6): ${a.digits.slice(0, 8)}. Major industry identifier ${a.digits[0]}: ${MII[a.digits[0]!]}.`
        : '',
    stepsHtml: has ? stepsHtml(a) : '',
    sumLine: has ? sumLine(a) : 'The working appears here as you type.',
  };
}

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="credit-card-validator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLInputElement>('#ccv-input', root)!;
  const error = $('#ccv-error', root)!;
  const badge = $('#ccv-badge', root)!;
  const verdict = $('#ccv-verdict', root)!;
  const formatted = $('#ccv-formatted', root)!;
  const statNet = $('#ccv-network', root)!;
  const statLen = $('#ccv-length', root)!;
  const statSum = $('#ccv-sum', root)!;
  const statCheck = $('#ccv-check', root)!;
  const lengthNote = $('#ccv-length-note', root)!;
  const iin = $('#ccv-iin', root)!;
  const steps = $('#ccv-steps', root)!;
  const sum = $('#ccv-sumline', root)!;
  const copyBtn = $<HTMLButtonElement>('#ccv-copy', root)!;
  const copyDigitsBtn = $<HTMLButtonElement>('#ccv-copy-digits', root)!;
  const digitsOut = $('#ccv-digits', root)!;
  const clearBtn = $<HTMLButtonElement>('#ccv-clear', root)!;

  function render(): void {
    const a = analyse(input.value);
    const v = view(a);
    error.textContent = a.error;
    input.setAttribute('aria-invalid', a.status === 'error' || a.status === 'invalid' ? 'true' : 'false');
    badge.className = v.badgeClass;
    badge.textContent = v.badge;
    badge.hidden = !v.badge;
    verdict.textContent = v.verdict;
    formatted.textContent = v.formatted;
    digitsOut.textContent = v.digits;
    copyBtn.disabled = !v.has;
    copyDigitsBtn.disabled = !v.has;
    statNet.textContent = v.network;
    statLen.textContent = v.length;
    statSum.textContent = v.sum;
    statCheck.textContent = v.check;
    lengthNote.textContent = v.lengthNote;
    iin.textContent = v.iin;
    steps.innerHTML = v.stepsHtml;
    sum.textContent = v.sumLine;
  }

  input.addEventListener('input', render);
  $$<HTMLButtonElement>('[data-ccv-sample]', root).forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.ccvSample ?? '';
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
