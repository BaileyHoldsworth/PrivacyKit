import { $, $$ } from '../../lib/dom';
import { randomInt } from '../../lib/random';

/*
 * Dice roller with standard dice notation: NdS, keep/drop modifiers
 * (kh, kl, dh, dl) and flat modifiers, joined with + and -. Every die value
 * comes from randomInt in src/lib/random.ts. Parsing, rolling and the exact
 * probability maths are pure and exported for testing; DOM wiring is below.
 */

export const MAX_DICE = 100;
export const MAX_SIDES = 1000;
export const MAX_CONST = 10_000;

export type KeepMode = 'kh' | 'kl' | 'dh' | 'dl';
export interface DiceTerm {
  kind: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  keep?: { mode: KeepMode; n: number };
}
export interface ConstTerm {
  kind: 'const';
  sign: 1 | -1;
  value: number;
}
export type Term = DiceTerm | ConstTerm;

/** Canonical text for one dice term, such as 4d6dl1. */
export function termLabel(t: DiceTerm): string {
  return `${t.count}d${t.sides}${t.keep ? `${t.keep.mode}${t.keep.n}` : ''}`;
}

/** Canonical text for a whole expression, such as 2d20kh1 + 5. */
export function exprLabel(terms: Term[]): string {
  return terms
    .map((t, i) => {
      const body = t.kind === 'dice' ? termLabel(t) : String(t.value);
      if (i === 0) return t.sign < 0 ? `−${body}` : body;
      return `${t.sign < 0 ? ' − ' : ' + '}${body}`;
    })
    .join('');
}

/** Parse dice notation. Returns the terms or a readable error. */
export function parseNotation(input: string): { terms: Term[] } | { error: string } {
  if (/\d\s+\d/.test(input)) return { error: 'Join terms with + or \u2212, for example 3d6 + 4 rather than 3d6 4.' };
  const s = input
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[−–]/g, '-')
    .replace(/d%/g, 'd100');
  if (!s) return { error: 'Type some dice notation, such as 2d6 or 1d20+4.' };
  const re = /([+-]?)(?:(\d*)d(\d+)(?:(kh|kl|dh|dl|k|d)(\d+))?|(\d+))/y;
  const terms: Term[] = [];
  let pos = 0;
  let dice = 0;
  while (pos < s.length) {
    re.lastIndex = pos;
    const m = re.exec(s);
    if (!m || m[0] === '' || (terms.length > 0 && !m[1])) {
      return { error: `Couldn't read "${input.trim().slice(0, 40)}" near "${s.slice(pos, pos + 8)}". Use forms like 3d6, 2d20kh1, 4d6dl1 or 1d8+3.` };
    }
    pos = re.lastIndex;
    const sign = m[1] === '-' ? -1 : 1;
    if (m[6] !== undefined) {
      const value = Number(m[6]);
      if (value > MAX_CONST) return { error: `Modifiers are limited to ${MAX_CONST.toLocaleString('en-AU')}.` };
      terms.push({ kind: 'const', sign, value });
      continue;
    }
    const count = m[2] === '' ? 1 : Number(m[2]);
    const sides = Number(m[3]);
    if (count < 1) return { error: 'Roll at least one die per term (1d6, not 0d6).' };
    if (sides < 2 || sides > MAX_SIDES) return { error: `Dice need from 2 to ${MAX_SIDES} sides; d${sides} is outside that.` };
    dice += count;
    if (dice > MAX_DICE) return { error: `That's more than ${MAX_DICE} dice in one roll. Split it into smaller rolls.` };
    const term: DiceTerm = { kind: 'dice', sign, count, sides };
    if (m[4]) {
      const mode = (m[4] === 'k' ? 'kh' : m[4] === 'd' ? 'dl' : m[4]) as KeepMode;
      const n = Number(m[5]);
      const dropping = mode === 'dh' || mode === 'dl';
      if (dropping && n >= count) return { error: `Dropping ${n} of ${count} dice leaves none to count. Drop fewer.` };
      if (!dropping && (n < 1 || n > count)) return { error: `Keep from 1 to ${count} of ${count} dice, not ${n}.` };
      if (dropping && n < 1) return { error: 'Drop at least one die, or leave the drop part off.' };
      term.keep = { mode, n };
    }
    terms.push(term);
  }
  if (!terms.some((t) => t.kind === 'dice')) return { error: 'Add at least one die, such as 1d20 or d6.' };
  return { terms };
}

export interface TermRoll {
  term: DiceTerm;
  values: number[];
  kept: boolean[];
  subtotal: number;
}
export interface Roll {
  expr: string;
  rolls: TermRoll[];
  constant: number;
  total: number;
}

/** Which dice of a term count after keep/drop. Ties drop the earliest-rolled. */
export function keptMask(values: number[], keep?: DiceTerm['keep']): boolean[] {
  const mask = values.map(() => true);
  if (!keep) return mask;
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const n = values.length;
  const lowFirst = order.map((o) => o[1]);
  let drop: number[];
  switch (keep.mode) {
    case 'kh':
      drop = lowFirst.slice(0, n - keep.n);
      break;
    case 'kl':
      drop = lowFirst.slice(keep.n);
      break;
    case 'dl':
      drop = lowFirst.slice(0, keep.n);
      break;
    case 'dh':
      drop = lowFirst.slice(n - keep.n);
      break;
  }
  for (const i of drop) mask[i] = false;
  return mask;
}

export function roll(terms: Term[], rand: (n: number) => number = randomInt): Roll {
  const rolls: TermRoll[] = [];
  let constant = 0;
  let total = 0;
  for (const t of terms) {
    if (t.kind === 'const') {
      constant += t.sign * t.value;
      total += t.sign * t.value;
      continue;
    }
    const values = Array.from({ length: t.count }, () => rand(t.sides) + 1);
    const kept = keptMask(values, t.keep);
    const subtotal = values.reduce((a, v, i) => a + (kept[i] ? v : 0), 0);
    rolls.push({ term: t, values, kept, subtotal });
    total += t.sign * subtotal;
  }
  return { expr: exprLabel(terms), rolls, constant, total };
}

/** One-line account of a roll: "4d6dl1: 5 + 3 + 6 (dropped 2) + 2 = 16". */
export function describe(r: Roll): string {
  const parts = r.rolls.map((tr, i) => {
    const kept = tr.values.filter((_, j) => tr.kept[j]);
    const dropped = tr.values.filter((_, j) => !tr.kept[j]);
    const body = `${termLabel(tr.term)} [${kept.join(', ')}${dropped.length ? `; dropped ${dropped.join(', ')}` : ''}]`;
    return i === 0 && tr.term.sign > 0 ? body : `${tr.term.sign < 0 ? '−' : '+'} ${body}`;
  });
  if (r.constant) parts.push(`${r.constant < 0 ? '−' : '+'} ${Math.abs(r.constant)}`);
  return `${parts.join(' ')} = ${r.total}`;
}

// ------------------------------------------------------- Probability maths

/** Probability distribution of a sum: probs[i] is P(total = offset + i). */
export interface Dist {
  offset: number;
  probs: Float64Array;
}

const OUTCOME_LIMIT = 60_000;
const CONV_LIMIT = 4_000_000;

function convolve(a: Dist, b: Dist): Dist {
  const probs = new Float64Array(a.probs.length + b.probs.length - 1);
  for (let i = 0; i < a.probs.length; i++) {
    const pa = a.probs[i]!;
    if (!pa) continue;
    for (let j = 0; j < b.probs.length; j++) probs[i + j]! += pa * b.probs[j]!;
  }
  return { offset: a.offset + b.offset, probs };
}

function negate(d: Dist): Dist {
  const n = d.probs.length;
  const probs = new Float64Array(n);
  for (let i = 0; i < n; i++) probs[n - 1 - i] = d.probs[i]!;
  return { offset: -(d.offset + n - 1), probs };
}

function termDist(t: DiceTerm): Dist | null {
  if (!t.keep || (t.keep.mode === 'kh' && t.keep.n === t.count) || (t.keep.mode === 'kl' && t.keep.n === t.count)) {
    if (t.count * t.count * t.sides * t.sides > CONV_LIMIT) return null;
    const one: Dist = { offset: 1, probs: new Float64Array(t.sides).fill(1 / t.sides) };
    let d = one;
    for (let i = 1; i < t.count; i++) d = convolve(d, one);
    return d;
  }
  // Keep/drop: enumerate every outcome when that is cheap enough.
  if (t.sides ** t.count > OUTCOME_LIMIT) return null;
  const keepN = t.keep.mode === 'kh' || t.keep.mode === 'kl' ? t.keep.n : t.count - t.keep.n;
  const probs = new Float64Array(keepN * t.sides + 1);
  const p = 1 / t.sides ** t.count;
  const v = new Array<number>(t.count).fill(1);
  for (;;) {
    const mask = keptMask(v, t.keep);
    let sum = 0;
    for (let i = 0; i < t.count; i++) if (mask[i]) sum += v[i]!;
    probs[sum]! += p;
    let k = 0;
    while (k < t.count && v[k] === t.sides) v[k++] = 1;
    if (k === t.count) break;
    v[k]!++;
  }
  return { offset: 0, probs };
}

/** Exact distribution of the expression's total, or null if too costly to compute. */
export function distribution(terms: Term[]): Dist | null {
  let d: Dist = { offset: 0, probs: new Float64Array([1]) };
  for (const t of terms) {
    if (t.kind === 'const') {
      d = { offset: d.offset + t.sign * t.value, probs: d.probs };
      continue;
    }
    let td = termDist(t);
    if (!td) return null;
    if (t.sign < 0) td = negate(td);
    if (d.probs.length * td.probs.length > CONV_LIMIT) return null;
    d = convolve(d, td);
  }
  return d;
}

/** Smallest and largest possible totals. */
export function range(terms: Term[]): [number, number] {
  let lo = 0;
  let hi = 0;
  for (const t of terms) {
    if (t.kind === 'const') {
      lo += t.sign * t.value;
      hi += t.sign * t.value;
      continue;
    }
    const n = !t.keep ? t.count : t.keep.mode === 'kh' || t.keep.mode === 'kl' ? t.keep.n : t.count - t.keep.n;
    const [a, b] = [n, n * t.sides];
    if (t.sign > 0) {
      lo += a;
      hi += b;
    } else {
      lo -= b;
      hi -= a;
    }
  }
  return [lo, hi];
}

export function mean(d: Dist): number {
  let m = 0;
  for (let i = 0; i < d.probs.length; i++) m += (d.offset + i) * d.probs[i]!;
  return m;
}

/** P(total >= x) */
export function atLeast(d: Dist, x: number): number {
  let p = 0;
  for (let i = Math.max(0, x - d.offset); i < d.probs.length; i++) p += d.probs[i]!;
  return Math.min(1, p);
}

// -------------------------------------------------------------------- DOM

const PIPS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};
const SHAPES: Record<number, string> = {
  4: '50,7 95,88 5,88',
  8: '50,4 95,50 50,96 5,50',
  10: '50,4 95,40 50,96 5,40',
  12: '50,5 95,38 78,93 22,93 5,38',
  20: '50,3 93,27 93,73 50,97 7,73 7,27',
};
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Draw one die's face into an element: pips for a d6, a shape and numeral otherwise. */
export function paintDie(el: HTMLElement, sides: number, value: number, note = ''): void {
  el.replaceChildren();
  const label = document.createElement('span');
  label.className = 'visually-hidden';
  label.textContent = `d${sides}: ${value}${note}`;
  if (sides === 6) {
    el.className = el.className.replace(/\bdice-poly\b/, '').trim();
    el.classList.add('dice-d6');
    for (let i = 1; i <= 9; i++) {
      const cell = document.createElement('span');
      if (PIPS[value]!.includes(i)) cell.className = 'dice-pip';
      el.append(cell);
    }
    el.append(label);
    return;
  }
  el.classList.add('dice-poly');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  const shape = SHAPES[sides];
  let body: SVGElement;
  if (shape) {
    body = document.createElementNS(SVG_NS, 'polygon');
    body.setAttribute('points', shape);
  } else if (sides === 100) {
    body = document.createElementNS(SVG_NS, 'circle');
    body.setAttribute('cx', '50');
    body.setAttribute('cy', '50');
    body.setAttribute('r', '46');
  } else {
    body = document.createElementNS(SVG_NS, 'rect');
    for (const [k, v] of [['x', '5'], ['y', '5'], ['width', '90'], ['height', '90'], ['rx', '14']]) body.setAttribute(k!, v!);
  }
  body.setAttribute('class', 'dice-body');
  svg.append(body);
  if (sides === 20) {
    const tri = document.createElementNS(SVG_NS, 'polygon');
    tri.setAttribute('points', '50,22 79,70 21,70');
    tri.setAttribute('class', 'dice-facet');
    svg.append(tri);
  }
  const text = document.createElementNS(SVG_NS, 'text');
  text.setAttribute('x', '50');
  text.setAttribute('y', sides === 4 ? '74' : sides === 20 ? '62' : '61');
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('class', `dice-num${String(value).length > 2 ? ' dice-num-sm' : ''}`);
  text.textContent = String(value);
  svg.append(text);
  el.append(svg, label);
}

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="dice-roller"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const rollBtn = $<HTMLButtonElement>('#dice-roll', root);
  if (!rollBtn) return;
  const countSel = $<HTMLSelectElement>('#dice-count', root)!;
  const typeBtns = $$<HTMLButtonElement>('[data-dice-sides]', root);
  const presetBtns = $$<HTMLButtonElement>('[data-dice-preset]', root);
  const notation = $<HTMLInputElement>('#dice-notation', root)!;
  const error = $('#dice-error', root)!;
  const tray = $('#dice-tray', root)!;
  const totalEl = $('#dice-total', root)!;
  const detail = $('#dice-detail', root)!;
  const sRange = $('#dice-s-range', root)!;
  const sMean = $('#dice-s-mean', root)!;
  const sOdds = $('#dice-s-odds', root)!;
  const sOddsLabel = $('#dice-s-odds-label', root)!;
  const historyList = $('#dice-history', root)!;
  const historyText = $('#dice-history-text', root)!;
  const copyBtn = $<HTMLButtonElement>('#dice-copy', root)!;
  const clearBtn = $<HTMLButtonElement>('#dice-clear', root)!;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const history: string[] = [];
  let parsed: Term[] | null = null;
  let timers: number[] = [];
  let pending: (() => void) | null = null;

  function syncPickers(terms: Term[] | null): void {
    const simple = terms && terms.length === 1 && terms[0]!.kind === 'dice' && !terms[0]!.keep ? (terms[0] as DiceTerm) : null;
    for (const b of typeBtns) {
      const on = !!simple && Number(b.dataset.diceSides) === simple.sides;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    if (simple && simple.count <= 12) countSel.value = String(simple.count);
  }

  function readNotation(): Term[] | null {
    const r = parseNotation(notation.value);
    if ('error' in r) {
      error.textContent = r.error;
      notation.setAttribute('aria-invalid', 'true');
      parsed = null;
      rollBtn.disabled = true;
      syncPickers(null);
      return null;
    }
    error.textContent = '';
    notation.setAttribute('aria-invalid', 'false');
    parsed = r.terms;
    rollBtn.disabled = false;
    syncPickers(r.terms);
    updateOddsInfo(r.terms);
    return r.terms;
  }

  let dist: Dist | null = null;
  function updateOddsInfo(terms: Term[]): void {
    const [lo, hi] = range(terms);
    sRange.textContent = `${lo}–${hi}`;
    dist = distribution(terms);
    sMean.textContent = dist ? String(Math.round(mean(dist) * 1000) / 1000) : '–';
  }

  function setNotation(text: string): void {
    notation.value = text;
    readNotation();
  }

  function finishPending(): void {
    for (const t of timers) clearTimeout(t);
    timers = [];
    if (pending) {
      const p = pending;
      pending = null;
      p();
    }
  }

  function doRoll(): void {
    finishPending();
    const terms = parsed ?? readNotation();
    if (!terms) return;
    const r = roll(terms);
    const line = describe(r);

    // Build the tray: one element per die, in roll order.
    const items: { el: HTMLElement; sides: number; value: number; note: string }[] = [];
    const frag = document.createDocumentFragment();
    for (const tr of r.rolls) {
      tr.values.forEach((v, i) => {
        const li = document.createElement('li');
        li.className = `dice-die${tr.kept[i] ? '' : ' dice-dropped'}${v === tr.term.sides && tr.term.sides > 2 ? ' dice-max' : ''}`;
        const note = tr.kept[i] ? '' : ', dropped';
        paintDie(li, tr.term.sides, v, note);
        frag.append(li);
        items.push({ el: li, sides: tr.term.sides, value: v, note });
      });
    }
    tray.replaceChildren(frag);

    const show = () => {
      totalEl.textContent = String(r.total);
      totalEl.classList.remove('dice-total-pending');
      detail.textContent = line;
      if (dist) {
        const p = atLeast(dist, r.total);
        sOddsLabel.textContent = `Chance of ${r.total} or more`;
        sOdds.textContent = p >= 0.9995 ? '100%' : p < 0.0005 ? `${(p * 100).toPrecision(2)}%` : `${(p * 100).toFixed(1)}%`;
      } else {
        sOddsLabel.textContent = 'Chance of this or more';
        sOdds.textContent = '–';
      }
      history.unshift(line);
      if (history.length > 500) history.length = 500;
      const li = document.createElement('li');
      li.textContent = line;
      historyList.prepend(li);
      while (historyList.childElementCount > 50) historyList.lastElementChild!.remove();
      historyText.textContent = history.join('\n');
      copyBtn.disabled = false;
      clearBtn.disabled = false;
    };

    if (reduceMotion.matches || typeof tray.animate !== 'function') {
      show();
      return;
    }
    totalEl.classList.add('dice-total-pending');
    items.forEach(({ el }, i) => {
      el.animate(
        [
          { transform: 'translate(-14px, -18px) rotate(-200deg) scale(0.8)', opacity: 0.3 },
          { transform: 'translate(4px, 3px) rotate(14deg) scale(1.03)', opacity: 1, offset: 0.7 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 560, delay: Math.min(i * 35, 280), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'backwards' }
      );
    });
    // Purely cosmetic face changes while the dice tumble; the result is already fixed.
    for (let f = 1; f <= 5; f++) {
      timers.push(
        window.setTimeout(() => {
          for (const it of items) paintDie(it.el, it.sides, f === 5 ? it.value : randomInt(it.sides) + 1, it.note);
        }, f * 80)
      );
    }
    pending = show;
    timers.push(
      window.setTimeout(() => {
        timers = [];
        const p = pending;
        pending = null;
        p?.();
      }, 560 + Math.min(items.length * 35, 280))
    );
  }

  // Wiring
  for (const b of typeBtns) {
    b.addEventListener('click', () => setNotation(`${countSel.value}d${b.dataset.diceSides}`));
  }
  countSel.addEventListener('change', () => {
    const pressed = typeBtns.find((b) => b.getAttribute('aria-pressed') === 'true');
    setNotation(`${countSel.value}d${pressed?.dataset.diceSides ?? '6'}`);
  });
  for (const b of presetBtns) {
    b.addEventListener('click', () => {
      setNotation(b.dataset.dicePreset!);
      doRoll();
    });
  }
  notation.addEventListener('input', readNotation);
  notation.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doRoll();
    }
  });
  rollBtn.addEventListener('click', doRoll);
  clearBtn.addEventListener('click', () => {
    history.length = 0;
    historyList.replaceChildren();
    historyText.textContent = '';
    copyBtn.disabled = true;
    clearBtn.disabled = true;
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const box = root.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    e.preventDefault();
    doRoll();
  });

  readNotation();
  countSel.disabled = false;
  for (const b of [...typeBtns, ...presetBtns]) b.disabled = false;
}
