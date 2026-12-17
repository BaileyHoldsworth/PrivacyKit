import { $ } from '../../lib/dom';
import { randomInt } from '../../lib/random';

/*
 * Coin flip. Every result comes from randomInt(2) in src/lib/random.ts
 * (crypto.getRandomValues); the animation is chosen to land on a face that
 * was decided before it started. Pure helpers are exported for testing.
 */

export type Face = 'H' | 'T';
export const MAX_COINS = 100;
export const HISTORY_CAP = 10_000;
const SHOWN_CHIPS = 120;

export function flipOne(): Face {
  return randomInt(2) === 0 ? 'H' : 'T';
}

/** The longest run in a sequence, and the run at its end. */
export function runs(seq: readonly Face[]): { longest: number; longestFace: Face | null; current: number } {
  let longest = 0;
  let longestFace: Face | null = null;
  let run = 0;
  for (let i = 0; i < seq.length; i++) {
    run = i > 0 && seq[i] === seq[i - 1] ? run + 1 : 1;
    if (run > longest) {
      longest = run;
      longestFace = seq[i]!;
    }
  }
  return { longest, longestFace, current: run };
}

const word = (f: Face) => (f === 'H' ? 'heads' : 'tails');
const pct = (k: number, n: number) => (n ? `${((k / n) * 100).toFixed(1)}%` : '–');
const nf = new Intl.NumberFormat('en-AU');

// -------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="coin-flip"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const flipBtn = $<HTMLButtonElement>('#coin-flip', root);
  if (!flipBtn) return;
  const coinBtn = $<HTMLButtonElement>('#coin-coin', root)!;
  const toss = $('#coin-toss', root)!;
  const coin = $('#coin-disc', root)!;
  const shadow = $('#coin-shadow', root)!;
  const single = $('#coin-single', root)!;
  const multi = $('#coin-multi', root)!;
  const result = $('#coin-result', root)!;
  const status = $('#coin-status', root)!;
  const countIn = $<HTMLInputElement>('#coin-count', root)!;
  const countErr = $('#coin-count-error', root)!;
  const resetBtn = $<HTMLButtonElement>('#coin-reset', root)!;
  const copyBtn = $<HTMLButtonElement>('#coin-copy', root)!;
  const historyList = $('#coin-history', root)!;
  const historyEmpty = $('#coin-history-empty', root)!;
  const seqEl = $('#coin-seq', root)!;
  const sFlips = $('#coin-s-flips', root)!;
  const sHeads = $('#coin-s-heads', root)!;
  const sTails = $('#coin-s-tails', root)!;
  const sRun = $('#coin-s-run', root)!;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const history: Face[] = [];
  let heads = 0;
  let total = 0;
  let angle = 0; // current rotateX of the big coin, in degrees
  let running: Animation[] = [];
  let pendingFinish: (() => void) | null = null;

  function coinCount(): number | null {
    const s = countIn.value.trim();
    if (!/^\d+$/.test(s) || Number(s) < 1 || Number(s) > MAX_COINS) {
      countErr.textContent = `Choose a whole number of coins from 1 to ${MAX_COINS}.`;
      countIn.setAttribute('aria-invalid', 'true');
      return null;
    }
    countErr.textContent = '';
    countIn.setAttribute('aria-invalid', 'false');
    return Number(s);
  }

  function setMode(n: number): void {
    const many = n > 1;
    single.hidden = many;
    multi.hidden = !many;
    flipBtn.textContent = many ? `Flip ${n} coins` : 'Flip coin';
    // Blank coins stand in until the first flip of a new count.
    if (many && multi.childElementCount !== n && running.length === 0) {
      multi.replaceChildren(
        ...Array.from({ length: n }, () => {
          const li = document.createElement('li');
          li.className = 'coin-mini coin-mini-blank';
          return li;
        })
      );
    }
  }

  /** Finish any animation in progress so its result is recorded before a new flip. */
  function settle(): void {
    for (const a of running) a.finish();
    running = [];
    if (pendingFinish) {
      const f = pendingFinish;
      pendingFinish = null;
      f();
    }
  }

  function record(faces: Face[]): void {
    for (const f of faces) {
      history.push(f);
      if (f === 'H') heads++;
      total++;
    }
    if (history.length > HISTORY_CAP) history.splice(0, history.length - HISTORY_CAP);

    const frag = document.createDocumentFragment();
    for (const f of faces.slice(-SHOWN_CHIPS)) {
      const li = document.createElement('li');
      li.className = `coin-chip coin-chip-${f === 'H' ? 'h' : 't'}`;
      li.textContent = f;
      li.title = f === 'H' ? 'Heads' : 'Tails';
      frag.append(li);
    }
    historyList.append(frag);
    while (historyList.childElementCount > SHOWN_CHIPS) historyList.firstElementChild!.remove();
    historyEmpty.hidden = true;
    seqEl.textContent = history.join(' ');
    copyBtn.disabled = false;
    resetBtn.disabled = false;

    const tails = total - heads;
    sFlips.textContent = nf.format(total);
    sHeads.textContent = `${nf.format(heads)} (${pct(heads, total)})`;
    sTails.textContent = `${nf.format(tails)} (${pct(tails, total)})`;
    const r = runs(history);
    sRun.textContent = r.longestFace ? `${nf.format(r.longest)} ${word(r.longestFace)}` : '–';

    if (faces.length === 1) {
      const f = faces[0]!;
      result.textContent = f === 'H' ? 'Heads' : 'Tails';
      status.textContent =
        r.current > 1
          ? `${f === 'H' ? 'Heads' : 'Tails'} again: ${r.current} in a row. Flip ${nf.format(total)}.`
          : `${f === 'H' ? 'Heads' : 'Tails'}. Flip ${nf.format(total)}.`;
    } else {
      const h = faces.filter((f) => f === 'H').length;
      result.textContent = `${h} heads, ${faces.length - h} tails`;
      status.textContent = `${faces.length} coins: ${h} heads and ${faces.length - h} tails. ${nf.format(total)} coins flipped so far.`;
    }
  }

  function flipSingle(): void {
    const face = flipOne();
    const base = Math.floor(angle / 360) * 360;
    const target = base + 360 * 4 + (face === 'T' ? 180 : 0);
    const from = angle;
    angle = target;
    coin.style.transform = `rotateX(${target}deg)`;
    result.classList.add('coin-result-pending');
    const finish = () => {
      result.classList.remove('coin-result-pending');
      coinBtn.setAttribute('aria-label', `Flip the coin. Showing ${face === 'H' ? 'heads' : 'tails'}.`);
      record([face]);
    };
    if (reduceMotion.matches || typeof coin.animate !== 'function') {
      finish();
      return;
    }
    const dur = 1100;
    const spin = coin.animate([{ transform: `rotateX(${from}deg)` }, { transform: `rotateX(${target}deg)` }], {
      duration: dur,
      easing: 'cubic-bezier(0.25, 0.6, 0.35, 1)',
    });
    const lift = toss.animate(
      [
        { transform: 'translateY(0) scale(1)', easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
        { transform: 'translateY(-28%) scale(1.1)', offset: 0.45, easing: 'cubic-bezier(0.6, 0, 0.8, 0.5)' },
        { transform: 'translateY(0) scale(1)' },
      ],
      { duration: dur }
    );
    const shade = shadow.animate(
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(0.55)', opacity: 0.35, offset: 0.45 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: dur }
    );
    running = [spin, lift, shade];
    pendingFinish = finish;
    spin.finished
      .then(() => {
        if (pendingFinish === finish) {
          pendingFinish = null;
          running = [];
          finish();
        }
      })
      .catch(() => {});
  }

  function flipMany(n: number): void {
    const faces = Array.from({ length: n }, flipOne);
    const frag = document.createDocumentFragment();
    faces.forEach((f) => {
      const li = document.createElement('li');
      li.className = `coin-mini coin-mini-${f === 'H' ? 'h' : 't'}`;
      li.textContent = f;
      li.title = f === 'H' ? 'Heads' : 'Tails';
      frag.append(li);
    });
    multi.replaceChildren(frag);
    const finish = () => record(faces);
    if (reduceMotion.matches || typeof multi.animate !== 'function') {
      finish();
      return;
    }
    const anims = Array.from(multi.children).map((el, i) =>
      (el as HTMLElement).animate(
        [
          { transform: 'rotateX(0deg) translateY(0)', opacity: 0.4 },
          { transform: 'rotateX(540deg) translateY(-6px)', opacity: 1, offset: 0.6 },
          { transform: 'rotateX(720deg) translateY(0)', opacity: 1 },
        ],
        { duration: 520, delay: Math.min(i * 6, 300), easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)', fill: 'backwards' }
      )
    );
    running = anims;
    pendingFinish = finish;
    void Promise.all(anims.map((a) => a.finished))
      .then(() => {
        if (pendingFinish === finish) {
          pendingFinish = null;
          running = [];
          finish();
        }
      })
      .catch(() => {});
  }

  function flip(): void {
    const n = coinCount();
    if (n === null) return;
    settle();
    setMode(n);
    if (n === 1) flipSingle();
    else flipMany(n);
  }

  function reset(): void {
    settle();
    history.length = 0;
    heads = 0;
    total = 0;
    historyList.replaceChildren();
    historyEmpty.hidden = false;
    seqEl.textContent = '';
    for (const el of [sFlips, sHeads, sTails, sRun]) el.textContent = el === sFlips ? '0' : '–';
    result.textContent = 'Ready to flip';
    status.textContent = 'Tally cleared.';
    copyBtn.disabled = true;
    resetBtn.disabled = true;
  }

  flipBtn.addEventListener('click', flip);
  coinBtn.addEventListener('click', flip);
  resetBtn.addEventListener('click', reset);
  countIn.addEventListener('input', () => {
    const n = coinCount();
    if (n !== null) setMode(n);
    flipBtn.disabled = n === null;
  });
  countIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      flip();
    }
  });

  // Space or Enter flips while nothing else has focus and the coin is on screen.
  document.addEventListener('keydown', (e) => {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== root) return;
    const box = root.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    e.preventDefault();
    flip();
  });

  setMode(coinCount() ?? 1);
  flipBtn.disabled = false;
  coinBtn.disabled = false;
}
