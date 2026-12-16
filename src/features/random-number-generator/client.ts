import { $, $$ } from '../../lib/dom';
import { randomInt, shuffle } from '../../lib/random';
import { downloadText } from '../../lib/download';

/*
 * Every random value here comes from src/lib/random.ts (crypto.getRandomValues
 * with rejection sampling). Pure helpers are exported for testing; the DOM
 * wiring is at the bottom.
 */

export const MAX_RESULTS = 10_000;
export const MAX_LIST_ITEMS = 100_000;
const TWO_32 = 0x1_0000_0000;
const TWO_53 = 2 ** 53;

// ------------------------------------------------------------- Primitives

/**
 * Uniform integer in [0, n), for any integer 1 <= n <= 2^53. Up to 2^32 this
 * is one rejection-sampled 32-bit draw; above that a 21-bit and a 32-bit draw
 * form a 53-bit value, rejected at or above the largest multiple of n (BigInt
 * keeps that limit exact).
 */
export function uniformBelow(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > TWO_53) throw new RangeError(`uniformBelow: bad bound ${n}`);
  if (n <= TWO_32) return randomInt(n);
  const N = BigInt(n);
  const space = 1n << 53n;
  const limit = space - (space % N);
  for (;;) {
    const v = BigInt(randomInt(2 ** 21)) * 4294967296n + BigInt(randomInt(TWO_32));
    if (v < limit) return Number(v % N);
  }
}

/**
 * `count` integers from the inclusive range [lo, hi]. With `unique`, no value
 * repeats: sparse requests redraw collisions, dense ones (more than half the
 * range) take the head of a partial Fisher-Yates shuffle of the whole range.
 */
export function drawIntegers(lo: number, hi: number, count: number, unique: boolean): number[] {
  if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || hi < lo) throw new RangeError('Invalid range');
  if (!Number.isInteger(count) || count < 0) throw new RangeError('Invalid count');
  const spanBig = BigInt(hi) - BigInt(lo) + 1n;
  if (spanBig > BigInt(TWO_53)) throw new RangeError('Range too wide');
  const span = Number(spanBig);
  if (!unique) return Array.from({ length: count }, () => lo + uniformBelow(span));
  if (count > span) throw new RangeError(`Only ${span} distinct values in range`);
  if (count * 2 <= span) {
    const seen = new Set<number>();
    const out: number[] = [];
    while (out.length < count) {
      const v = lo + uniformBelow(span);
      if (!seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    }
    return out;
  }
  // Here span < 2 * count <= 2 * MAX_RESULTS, so the array stays small.
  const pool = Array.from({ length: span }, (_, i) => lo + i);
  for (let i = 0; i < count; i++) {
    const j = i + randomInt(span - i);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, count);
}

// ------------------------------------------------------ Decimal handling

/**
 * Parse a decimal string into an integer scaled by 10^places, exactly (no
 * float multiplication). Returns an error message string on failure.
 */
export function toScaled(text: string, places: number, name: string): number | string {
  const s = text.trim();
  if (!s) return `Enter a ${name}.`;
  const m = s.match(/^([+-]?)(\d*)(?:\.(\d*))?$/);
  if (!m || (!m[2] && !m[3])) return `The ${name} "${s.slice(0, 30)}" isn't a number.`;
  const sign = m[1] === '-' ? -1n : 1n;
  const whole = m[2] || '0';
  const frac = m[3] ?? '';
  if (frac.length > places && /[1-9]/.test(frac.slice(places))) {
    return places === 0
      ? `The ${name} must be a whole number, or set decimal places above 0.`
      : `The ${name} has more than ${places} decimal place${places === 1 ? '' : 's'}.`;
  }
  const digits = whole + frac.slice(0, places).padEnd(places, '0');
  const v = sign * BigInt(digits);
  if (v > BigInt(Number.MAX_SAFE_INTEGER) || v < -BigInt(Number.MAX_SAFE_INTEGER)) {
    return `The ${name} is too large to handle exactly. Keep it within ±${formatInt(Math.floor(Number.MAX_SAFE_INTEGER / 10 ** places))}.`;
  }
  return Number(v);
}

/** Format an integer scaled by 10^places back to a decimal string. */
export function formatScaled(v: number, places: number): string {
  if (places === 0) return String(v);
  const neg = v < 0;
  const digits = String(Math.abs(v)).padStart(places + 1, '0');
  const out = `${digits.slice(0, -places)}.${digits.slice(-places)}`;
  return neg ? `-${out}` : out;
}

const intFmt = new Intl.NumberFormat('en-AU');
export const formatInt = (n: number | bigint): string => intFmt.format(n);

// ------------------------------------------------------------- Counting

/** n choose k, exact. */
export function choose(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  let r = 1n;
  const kk = Math.min(k, n - k);
  for (let i = 1; i <= kk; i++) r = (r * BigInt(n - kk + i)) / BigInt(i);
  return r;
}

/** n! as a readable string: exact up to 20!, scientific notation above. */
export function factorialText(n: number): string {
  if (n <= 20) {
    let r = 1n;
    for (let i = 2; i <= n; i++) r *= BigInt(i);
    return formatInt(r);
  }
  let log10 = 0;
  for (let i = 2; i <= n; i++) log10 += Math.log10(i);
  const exp = Math.floor(log10);
  return `${(10 ** (log10 - exp)).toFixed(1)} × 10^${exp}`;
}

/** Plain-English account of how one draw over `span` outcomes is made. */
export function methodNote(span: number): string {
  if (span <= 1) return 'Only one value is possible, so no randomness is needed.';
  if (span <= TWO_32) {
    const limit = Math.floor(TWO_32 / span) * span;
    const rejected = TWO_32 - limit;
    if (rejected === 0) {
      return `Each value takes one 32-bit number from crypto.getRandomValues(). 4,294,967,296 divides exactly by ${formatInt(span)}, so no draw is ever rejected and the remainder modulo ${formatInt(span)} is perfectly uniform.`;
    }
    const odds = TWO_32 / rejected;
    const oddsText = odds >= 1e9 ? `about 1 in ${(odds / 1e9).toFixed(1)} billion` : odds >= 1e6 ? `about 1 in ${(odds / 1e6).toFixed(1)} million` : `about 1 in ${formatInt(Math.round(odds))}`;
    return `Each value takes one 32-bit number from crypto.getRandomValues(). Numbers of ${formatInt(limit)} or more (the top ${formatInt(rejected)} of 4,294,967,296, a chance of ${oddsText} per draw) are thrown away and redrawn, so the remainder modulo ${formatInt(span)} gives all ${formatInt(span)} outcomes exactly equal odds.`;
  }
  return `This range has ${formatInt(span)} outcomes, more than one 32-bit draw covers, so a 21-bit and a 32-bit draw from crypto.getRandomValues() are joined into a 53-bit number. Values at or above the largest multiple of ${formatInt(span)} below 2⁵³ are redrawn before taking the remainder, keeping every outcome equally likely.`;
}

// -------------------------------------------------------------------- DOM

type Mode = 'numbers' | 'dice' | 'coin' | 'list' | 'lottery';

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="random-number-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const modeButtons = $$<HTMLButtonElement>('[data-rng-mode]', root);
  const panels = $$<HTMLElement>('[data-rng-panel]', root);
  const form = $<HTMLFormElement>('#rng-form', root)!;
  const generateBtn = $<HTMLButtonElement>('#rng-generate', root)!;
  const errorEl = $('#rng-error', root)!;
  const output = $<HTMLTextAreaElement>('#rng-output', root)!;
  const sepSel = $<HTMLSelectElement>('#rng-sep', root)!;
  const downloadBtn = $<HTMLButtonElement>('#rng-download', root)!;
  const copyBtn = $<HTMLButtonElement>('#rng-copy', root)!;
  const big = $('#rng-big', root)!;
  const status = $('#rng-status', root)!;
  const method = $('#rng-method', root)!;
  const statLabels = [1, 2, 3, 4].map((i) => $(`#rng-s${i}-label`, root)!);
  const statValues = [1, 2, 3, 4].map((i) => $(`#rng-s${i}`, root)!);

  const field = <T extends HTMLElement = HTMLInputElement>(id: string) => $<T>(`#rng-${id}`, root)!;
  const minIn = field('min');
  const maxIn = field('max');
  const countIn = field('count');
  const decimalsSel = field<HTMLSelectElement>('decimals');
  const uniqueBox = field('unique');
  const sortSel = field<HTMLSelectElement>('sort');
  const diceCountIn = field('dice-count');
  const diceSidesSel = field<HTMLSelectElement>('dice-sides');
  const coinCountIn = field('coin-count');
  const listIn = field<HTMLTextAreaElement>('list');
  const listActionSel = field<HTMLSelectElement>('list-action');
  const listCountIn = field('list-count');
  const listRepeatBox = field('list-repeat');
  const lotPickIn = field('lot-pick');
  const lotMaxIn = field('lot-max');
  const lotBonusIn = field('lot-bonus');
  const lotBonusMaxIn = field('lot-bonus-max');
  const lotLinesIn = field('lot-lines');

  let mode: Mode = 'numbers';
  let items: string[] = [];

  const BUTTON_TEXT: Record<Mode, string> = {
    numbers: 'Generate numbers',
    dice: 'Roll dice',
    coin: 'Flip',
    list: 'Pick from list',
    lottery: 'Draw numbers',
  };

  function setMode(next: Mode): void {
    mode = next;
    for (const b of modeButtons) {
      const on = b.dataset.rngMode === next;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    for (const p of panels) p.hidden = p.dataset.rngPanel !== next;
    errorEl.textContent = '';
    updateButtonText();
  }

  function updateButtonText(): void {
    generateBtn.textContent =
      mode === 'list' && listActionSel.value === 'shuffle' ? 'Shuffle list' : BUTTON_TEXT[mode];
    listCountIn.disabled = listActionSel.value === 'shuffle';
    listRepeatBox.disabled = listActionSel.value === 'shuffle';
  }

  /** Parse a whole number from an input within [lo, hi], or throw a readable message. */
  function intField(el: HTMLInputElement, name: string, lo: number, hi: number): number {
    const s = el.value.trim();
    if (!/^\d+$/.test(s)) throw new Error(`${name} must be a whole number from ${formatInt(lo)} to ${formatInt(hi)}.`);
    const n = Number(s);
    if (n < lo || n > hi) throw new Error(`${name} must be from ${formatInt(lo)} to ${formatInt(hi)}.`);
    return n;
  }

  type Stat = [label: string, value: string];
  interface Result {
    items: string[];
    stats: Stat[];
    status: string;
    big?: string;
    method: string;
    file: string;
  }

  // ----------------------------------------------------------- Generators

  function genNumbers(): Result {
    const places = Number(decimalsSel.value);
    const lo = toScaled(minIn.value, places, 'minimum');
    if (typeof lo === 'string') throw new Error(lo);
    const hi = toScaled(maxIn.value, places, 'maximum');
    if (typeof hi === 'string') throw new Error(hi);
    if (lo > hi) throw new Error('The minimum is larger than the maximum. Swap them or change one.');
    const count = intField(countIn, 'How many', 1, MAX_RESULTS);
    const spanBig = BigInt(hi) - BigInt(lo) + 1n;
    if (spanBig > BigInt(TWO_53)) {
      throw new Error('That range holds more than 2⁵³ possible values, too many to draw from exactly. Narrow it or use fewer decimal places.');
    }
    const span = Number(spanBig);
    const unique = uniqueBox.checked;
    const minText = formatScaled(lo, places);
    const maxText = formatScaled(hi, places);
    if (unique && count > span) {
      throw new Error(
        `You asked for ${formatInt(count)} different numbers, but ${minText} to ${maxText}${places ? ` in steps of ${formatScaled(1, places)}` : ''} holds only ${formatInt(span)}. Lower the count or allow repeats.`
      );
    }
    const values = drawIntegers(lo, hi, count, unique);
    if (sortSel.value === 'asc') values.sort((a, b) => a - b);
    else if (sortSel.value === 'desc') values.sort((a, b) => b - a);
    let sum = 0n;
    let min = values[0]!;
    let max = values[0]!;
    for (const v of values) {
      sum += BigInt(v);
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const mean = Number(sum) / count / 10 ** places;
    const out = values.map((v) => formatScaled(v, places));
    return {
      items: out,
      stats: [
        ['Results', formatInt(count)],
        ['Lowest', formatScaled(min, places)],
        ['Highest', formatScaled(max, places)],
        ['Average', mean.toFixed(Math.min(places + 2, 8))],
      ],
      status:
        count === 1
          ? `Your number: ${out[0]} (from ${minText} to ${maxText}).`
          : `Generated ${formatInt(count)} ${unique ? 'different ' : ''}numbers from ${minText} to ${maxText}.`,
      big: count === 1 ? out[0] : undefined,
      method:
        (places ? `With ${places} decimal place${places === 1 ? '' : 's'} the range is ${formatInt(span)} equally spaced values, drawn as whole numbers and then scaled. ` : '') +
        methodNote(span) +
        (unique ? ' A value already drawn is discarded and drawn again, so the set has no repeats.' : ''),
      file: 'random-numbers.txt',
    };
  }

  function genDice(): Result {
    const n = intField(diceCountIn, 'Number of dice', 1, MAX_RESULTS);
    const sides = Number(diceSidesSel.value);
    const rolls = drawIntegers(1, sides, n, false);
    const total = rolls.reduce((a, b) => a + b, 0);
    const label = `${n}d${sides}`;
    const shown = n <= 20 ? `: ${rolls.join(', ')}` : '';
    return {
      items: rolls.map(String),
      stats: [
        ['Dice', label],
        ['Total', formatInt(total)],
        ['Possible totals', `${formatInt(n)}–${formatInt(n * sides)}`],
        ['Expected average', formatInt((n * (sides + 1)) / 2)],
      ],
      status: `Rolled ${label}${shown}. Total ${formatInt(total)}.`,
      big: formatInt(total),
      method: methodNote(sides),
      file: 'dice-rolls.txt',
    };
  }

  function genCoin(): Result {
    const n = intField(coinCountIn, 'Number of flips', 1, MAX_RESULTS);
    const flips = drawIntegers(0, 1, n, false).map((v) => (v === 0 ? 'Heads' : 'Tails'));
    const heads = flips.filter((f) => f === 'Heads').length;
    let longest = 0;
    let run = 0;
    let longestFace = flips[0]!;
    flips.forEach((f, i) => {
      run = i > 0 && flips[i - 1] === f ? run + 1 : 1;
      if (run > longest) {
        longest = run;
        longestFace = f;
      }
    });
    return {
      items: flips,
      stats: [
        ['Heads', formatInt(heads)],
        ['Tails', formatInt(n - heads)],
        ['Heads share', `${((heads / n) * 100).toFixed(1)}%`],
        ['Longest run', `${formatInt(longest)} ${longestFace.toLowerCase()}`],
      ],
      status: n === 1 ? `${flips[0]}.` : `Flipped ${formatInt(n)} times: ${formatInt(heads)} heads, ${formatInt(n - heads)} tails.`,
      big: n === 1 ? flips[0] : undefined,
      method: methodNote(2),
      file: 'coin-flips.txt',
    };
  }

  function genList(): Result {
    const list = listIn.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 0) throw new Error('Paste or type at least one item, one per line.');
    if (list.length > MAX_LIST_ITEMS) throw new Error(`The list has ${formatInt(list.length)} items; the limit is ${formatInt(MAX_LIST_ITEMS)}.`);
    if (listActionSel.value === 'shuffle') {
      const order = shuffle([...list]);
      return {
        items: order,
        stats: [
          ['Items', formatInt(list.length)],
          ['Possible orders', factorialText(list.length)],
          ['First', order[0]!],
          ['Last', order[order.length - 1]!],
        ],
        status: `Shuffled ${formatInt(list.length)} item${list.length === 1 ? '' : 's'}. First: ${order[0]}.`,
        method: `A Fisher-Yates shuffle: working from the last position down, each item swaps with a position picked uniformly from those not yet fixed, using the same rejection-sampled crypto.getRandomValues() draw as the number mode. Every one of the ${factorialText(list.length)} possible orders is equally likely.`,
        file: 'shuffled-list.txt',
      };
    }
    const repeat = listRepeatBox.checked;
    const k = intField(listCountIn, 'How many to pick', 1, MAX_RESULTS);
    if (!repeat && k > list.length) {
      throw new Error(
        `You asked for ${formatInt(k)} picks without repeats, but the list has only ${formatInt(list.length)} item${list.length === 1 ? '' : 's'}. Lower the count or allow repeats.`
      );
    }
    const picks = drawIntegers(0, list.length - 1, k, !repeat).map((i) => list[i]!);
    return {
      items: picks,
      stats: [
        ['Items in list', formatInt(list.length)],
        ['Picked', formatInt(k)],
        ['Chance per pick', `1 in ${formatInt(list.length)}`],
        ['Repeats', repeat ? 'Allowed' : 'None'],
      ],
      status: k === 1 ? `Picked: ${picks[0]}.` : `Picked ${formatInt(k)} of ${formatInt(list.length)} items.`,
      big: k === 1 ? picks[0] : undefined,
      method:
        `Each pick chooses a line number. ${methodNote(list.length)}` +
        (repeat ? '' : ' A line already picked is redrawn, so nobody is chosen twice.') +
        ' Duplicate lines count as separate entries, so an item listed twice is twice as likely.',
      file: 'picks.txt',
    };
  }

  function genLottery(): Result {
    const k = intField(lotPickIn, 'Numbers per line', 1, 100);
    const n = intField(lotMaxIn, 'Highest main number', 1, 10_000);
    if (k > n) throw new Error(`You can't pick ${formatInt(k)} different numbers from 1 to ${formatInt(n)}. Lower the pick or raise the highest number.`);
    const b = intField(lotBonusIn, 'Bonus numbers', 0, 10);
    const p = b > 0 ? intField(lotBonusMaxIn, 'Highest bonus number', 1, 10_000) : 0;
    if (b > p && b > 0) throw new Error(`You can't pick ${formatInt(b)} different bonus numbers from 1 to ${formatInt(p)}.`);
    const lines = intField(lotLinesIn, 'Lines', 1, 100);
    const width = String(Math.max(n, p)).length;
    const pad = (v: number) => String(v).padStart(width, '0');
    const out: string[] = [];
    for (let i = 0; i < lines; i++) {
      const main = drawIntegers(1, n, k, true).sort((x, y) => x - y);
      let line = main.map(pad).join(' ');
      if (b > 0) line += ` + ${drawIntegers(1, p, b, true).sort((x, y) => x - y).map(pad).join(' ')}`;
      out.push(line);
    }
    const combos = choose(n, k) * (b > 0 ? choose(p, b) : 1n);
    const desc = `${k} from 1–${n}${b > 0 ? ` plus ${b} from 1–${p}` : ''}`;
    return {
      items: out,
      stats: [
        ['Lines', formatInt(lines)],
        ['Format', desc],
        ['Possible lines', formatInt(combos)],
        ['Odds per line', `1 in ${formatInt(combos)}`],
      ],
      status: lines === 1 ? `Your line: ${out[0]}.` : `Drew ${formatInt(lines)} lines of ${desc}.`,
      big: lines === 1 ? out[0] : undefined,
      method: `Each line draws ${k} different numbers from 1 to ${n}, redrawing any repeat, then sorts them. ${methodNote(n)} Every combination is equally likely, so no line has better odds than another.`,
      file: 'lottery-lines.txt',
    };
  }

  const GENERATORS: Record<Mode, () => Result> = {
    numbers: genNumbers,
    dice: genDice,
    coin: genCoin,
    list: genList,
    lottery: genLottery,
  };

  // --------------------------------------------------------------- Output

  const separator = () => (sepSel.value === 'comma' ? ', ' : sepSel.value === 'space' ? ' ' : '\n');
  let fileName = 'random-numbers.txt';

  function renderOutput(): void {
    output.value = items.join(separator());
  }

  function run(): void {
    let result: Result;
    try {
      result = GENERATORS[mode]();
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : 'Something went wrong generating results.';
      return;
    }
    errorEl.textContent = '';
    items = result.items;
    fileName = result.file;
    renderOutput();
    result.stats.forEach(([label, value], i) => {
      statLabels[i]!.textContent = label;
      statValues[i]!.textContent = value;
    });
    status.textContent = result.status;
    method.textContent = result.method;
    big.hidden = result.big === undefined;
    big.textContent = result.big ?? '';
    big.classList.toggle('rng-big-long', (result.big ?? '').length > 14);
    copyBtn.disabled = false;
    downloadBtn.disabled = false;
  }

  // --------------------------------------------------------------- Wiring

  for (const b of modeButtons) b.addEventListener('click', () => setMode(b.dataset.rngMode as Mode));
  listActionSel.addEventListener('change', updateButtonText);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run();
  });
  sepSel.addEventListener('change', renderOutput);
  downloadBtn.addEventListener('click', () => {
    if (items.length) downloadText(items.join(separator()) + '\n', fileName);
  });

  setMode('numbers');
  generateBtn.disabled = false;
}
