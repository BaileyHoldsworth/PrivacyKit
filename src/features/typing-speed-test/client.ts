import { $, $$ } from '../../lib/dom';
import { shuffle } from '../../lib/random';
import { PASSAGES } from './passages';

/*
 * Scoring, with a "word" defined as 5 characters (spaces and punctuation
 * included):
 *   raw WPM = characters typed / 5 / minutes
 *   WPM     = raw WPM - uncorrected errors / minutes   (never below 0)
 *   accuracy = correct keystrokes / all character keystrokes, so a mistake
 *              you went back and fixed still counts against it.
 */

export interface Score {
  wpm: number;
  raw: number;
  accuracy: number;
}

export function score(typedChars: number, uncorrected: number, keys: number, correctKeys: number, minutes: number): Score {
  if (minutes <= 0) return { wpm: 0, raw: 0, accuracy: 100 };
  const raw = typedChars / 5 / minutes;
  const wpm = Math.max(0, raw - uncorrected / minutes);
  const accuracy = keys ? (correctKeys / keys) * 100 : 100;
  return { wpm, raw, accuracy };
}

const BEST_KEY = 'pk-typing-best-v1';
const DURATIONS = [60, 120, 300] as const;
type Duration = (typeof DURATIONS)[number];

interface Best {
  wpm: number;
  raw: number;
  acc: number;
  at: string;
}

/** Keep the next passage ready this many characters before the end. */
const APPEND_MARGIN = 400;
const LIVE_DELAY_MS = 2000;

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="typing-speed-test"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const durBtns = $$<HTMLButtonElement>('[data-typ-dur]', root);
  const stage = $('#typ-stage', root)!;
  const textEl = $('#typ-text', root)!;
  const input = $<HTMLTextAreaElement>('#typ-input', root)!;
  const hint = $('#typ-hint', root)!;
  const message = $('#typ-message', root)!;
  const timeEl = $('#typ-time', root)!;
  const wpmEl = $('#typ-wpm', root)!;
  const rawEl = $('#typ-raw', root)!;
  const accEl = $('#typ-acc', root)!;
  const restartBtn = $<HTMLButtonElement>('#typ-restart', root)!;
  const newTextBtn = $<HTMLButtonElement>('#typ-newtext', root)!;
  const result = $('#typ-result', root)!;
  const resWpm = $('#typ-res-wpm', root)!;
  const resDetail = $('#typ-res-detail', root)!;
  const resBest = $('#typ-res-best', root)!;
  const resSummary = $('#typ-res-summary', root)!;
  const againBtn = $<HTMLButtonElement>('#typ-again', root)!;
  const bestEls = new Map<Duration, HTMLElement>(DURATIONS.map((d) => [d, $(`#typ-best-${d}`, root)!]));
  const clearBestBtn = $<HTMLButtonElement>('#typ-clear-best', root)!;
  const storageNote = $('#typ-storage-note', root)!;

  let duration: Duration = 60;
  let order: number[] = [];
  let nextPassage = 0;
  let target = '';
  let spans: HTMLSpanElement[] = [];
  let typed = '';
  let errors = 0; // uncorrected: positions where typed differs from target
  let keys = 0;
  let correctKeys = 0;
  let corrected = 0;
  let startedAt = 0;
  let finished = false;
  let tick: ReturnType<typeof setInterval> | undefined;
  let lineHeight = 0;

  const nf0 = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // ------------------------------------------------------------ best scores

  function readBest(): Partial<Record<Duration, Best>> {
    try {
      const obj = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, unknown>;
      const out: Partial<Record<Duration, Best>> = {};
      for (const d of DURATIONS) {
        const b = obj[d] as Best | undefined;
        if (b && typeof b.wpm === 'number' && typeof b.acc === 'number' && typeof b.at === 'string') out[d] = b;
      }
      return out;
    } catch {
      return {};
    }
  }

  function writeBest(all: Partial<Record<Duration, Best>>): boolean {
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(all));
      return true;
    } catch {
      return false;
    }
  }

  const dateFmt = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });

  function renderBest(): void {
    const all = readBest();
    for (const d of DURATIONS) {
      const b = all[d];
      bestEls.get(d)!.textContent = b
        ? `${nf0.format(b.wpm)} WPM at ${nf1.format(b.acc)}% accuracy, ${dateFmt.format(new Date(b.at))}`
        : 'No result yet';
    }
    clearBestBtn.disabled = Object.keys(all).length === 0;
  }

  // ------------------------------------------------------------- text stage

  function appendPassage(): void {
    if (nextPassage >= order.length) {
      order = shuffle(PASSAGES.map((_, i) => i));
      nextPassage = 0;
    }
    const chunk = (target ? ' ' : '') + PASSAGES[order[nextPassage++]!]!;
    const frag = document.createDocumentFragment();
    for (const ch of chunk) {
      const s = document.createElement('span');
      s.textContent = ch;
      frag.appendChild(s);
      spans.push(s);
    }
    textEl.appendChild(frag);
    target += chunk;
  }

  function measureLine(): void {
    const cs = getComputedStyle(textEl);
    lineHeight = parseFloat(cs.lineHeight) || 32;
    padTop = parseFloat(cs.paddingTop) || 0;
  }

  let padTop = 0;

  /** Keep the line being typed second from the top, so the next line is always visible. */
  function keepCaretInView(): void {
    const cur = spans[typed.length];
    if (!cur) return;
    textEl.scrollTop = Math.max(0, cur.offsetTop - padTop - lineHeight);
  }

  function setupText(newOrder: boolean): void {
    if (newOrder) {
      order = shuffle(PASSAGES.map((_, i) => i));
    }
    nextPassage = 0;
    target = '';
    spans = [];
    textEl.replaceChildren();
    textEl.scrollTop = 0;
    appendPassage();
    appendPassage();
    spans[0]?.classList.add('typ-cur');
  }

  // ----------------------------------------------------------------- state

  function setDuration(d: Duration): void {
    duration = d;
    for (const b of durBtns) {
      const on = Number(b.dataset.typDur) === d;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
  }

  function fmtClock(sec: number): string {
    const s = Math.max(0, Math.ceil(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function reset(newOrder: boolean): void {
    clearInterval(tick);
    tick = undefined;
    typed = '';
    errors = 0;
    keys = 0;
    correctKeys = 0;
    corrected = 0;
    startedAt = 0;
    finished = false;
    input.value = '';
    input.readOnly = false;
    message.textContent = '';
    result.hidden = true;
    stage.classList.remove('typ-done');
    setupText(newOrder);
    timeEl.textContent = fmtClock(duration);
    wpmEl.textContent = '–';
    rawEl.textContent = '–';
    accEl.textContent = '–';
    hint.textContent = 'Click here or press Tab, then start typing. The clock starts with your first key.';
  }

  function elapsedMs(): number {
    return startedAt ? performance.now() - startedAt : 0;
  }

  function current(): Score {
    const ms = Math.min(elapsedMs(), duration * 1000);
    return score(typed.length, errors, keys, correctKeys, ms / 60000);
  }

  function renderLive(): void {
    const ms = elapsedMs();
    timeEl.textContent = fmtClock(duration - ms / 1000);
    if (ms < LIVE_DELAY_MS) return;
    const s = current();
    wpmEl.textContent = nf0.format(s.wpm);
    rawEl.textContent = nf0.format(s.raw);
    accEl.textContent = `${nf1.format(s.accuracy)}%`;
  }

  function finish(): void {
    if (finished) return;
    finished = true;
    clearInterval(tick);
    tick = undefined;
    input.readOnly = true;
    stage.classList.add('typ-done');
    const s = score(typed.length, errors, keys, correctKeys, duration / 60);
    timeEl.textContent = '0:00';
    wpmEl.textContent = nf0.format(s.wpm);
    rawEl.textContent = nf0.format(s.raw);
    accEl.textContent = `${nf1.format(s.accuracy)}%`;

    resWpm.textContent = `${nf0.format(s.wpm)} WPM`;
    const mins = duration / 60;
    resDetail.textContent =
      `Raw ${nf0.format(s.raw)} WPM, ${nf1.format(s.accuracy)}% accuracy. ` +
      `${nf0.format(typed.length)} characters in ${mins} minute${mins === 1 ? '' : 's'}, ` +
      `${nf0.format(errors)} left uncorrected and ${nf0.format(corrected)} fixed along the way.`;

    const all = readBest();
    const prev = all[duration];
    const label = `${mins} minute${mins === 1 ? '' : 's'}`;
    if (typed.length === 0) {
      resBest.textContent = 'Nothing was typed, so this run was not recorded.';
    } else if (!prev || s.wpm > prev.wpm) {
      all[duration] = { wpm: Math.round(s.wpm * 10) / 10, raw: Math.round(s.raw * 10) / 10, acc: Math.round(s.accuracy * 10) / 10, at: new Date().toISOString() };
      const saved = writeBest(all);
      resBest.textContent = saved
        ? prev
          ? `New best for ${label}, up from ${nf0.format(prev.wpm)} WPM.`
          : `First result for ${label}, saved as your best on this device.`
        : `Your best for ${label} couldn't be saved, because this browser is blocking site storage.`;
    } else {
      resBest.textContent = `Your best for ${label} is ${nf0.format(prev.wpm)} WPM.`;
    }
    resSummary.textContent = `${nf0.format(s.wpm)} WPM, raw ${nf0.format(s.raw)}, accuracy ${nf1.format(s.accuracy)}%, ${label} typing test.`;
    result.hidden = false;
    result.scrollIntoView({ block: 'nearest' });
    renderBest();
    hint.textContent = 'Time is up. Press Restart, New text or Esc to go again.';
  }

  function start(): void {
    startedAt = performance.now();
    tick = setInterval(() => {
      if (elapsedMs() >= duration * 1000) finish();
      else renderLive();
    }, 200);
  }

  // ----------------------------------------------------------------- typing

  function cls(i: number): void {
    const s = spans[i];
    if (!s) return;
    s.classList.remove('typ-ok', 'typ-bad', 'typ-cur');
    if (i < typed.length) s.classList.add(typed[i] === target[i] ? 'typ-ok' : 'typ-bad');
    else if (i === typed.length) s.classList.add('typ-cur');
  }

  function onInput(): void {
    if (finished) {
      input.value = typed;
      return;
    }
    if (startedAt && elapsedMs() >= duration * 1000) {
      input.value = typed;
      finish();
      return;
    }
    const next = input.value.replace(/[\r\n\t]/g, ' ');
    if (next !== input.value) input.value = next;
    if (!startedAt && next.length > 0) start();

    let p = 0;
    const lim = Math.min(typed.length, next.length);
    while (p < lim && typed[p] === next[p]) p++;

    // Removed characters: an error removed is a correction.
    for (let i = p; i < typed.length; i++) {
      if (typed[i] !== target[i]) {
        errors--;
        corrected++;
      }
    }
    // Added characters: each is one keystroke.
    for (let i = p; i < next.length; i++) {
      keys++;
      if (next[i] === target[i]) correctKeys++;
      else errors++;
    }
    const prevLen = typed.length;
    typed = next;

    while (target.length - typed.length < APPEND_MARGIN) appendPassage();
    const end = Math.max(prevLen, typed.length) + 1;
    for (let i = p; i <= end; i++) cls(i);
    keepCaretInView();
    if (startedAt) renderLive();
  }

  function caretToEnd(): void {
    const n = input.value.length;
    if (input.selectionStart !== n || input.selectionEnd !== n) input.setSelectionRange(n, n);
  }

  input.addEventListener('input', onInput);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      reset(true);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      return;
    }
    const nav = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];
    if (nav.includes(e.key) || ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'z' || e.key === 'y'))) {
      e.preventDefault();
    }
  });
  input.addEventListener('paste', (e) => {
    e.preventDefault();
    message.textContent = 'Pasting is switched off during the test.';
  });
  input.addEventListener('drop', (e) => e.preventDefault());
  for (const ev of ['click', 'focus', 'select', 'keyup']) input.addEventListener(ev, caretToEnd);
  input.addEventListener('focus', () => {
    if (!finished) hint.textContent = startedAt ? 'Keep going.' : 'Ready. The clock starts with your first key.';
  });
  input.addEventListener('blur', () => {
    if (!finished) hint.textContent = 'Click here or press Tab to carry on typing. The clock keeps running.';
  });

  for (const b of durBtns) {
    b.addEventListener('click', () => {
      setDuration(Number(b.dataset.typDur) as Duration);
      reset(false);
      input.focus();
    });
  }
  restartBtn.addEventListener('click', () => {
    reset(false);
    input.focus();
  });
  newTextBtn.addEventListener('click', () => {
    reset(true);
    input.focus();
  });
  againBtn.addEventListener('click', () => {
    reset(true);
    input.focus();
  });
  clearBestBtn.addEventListener('click', () => {
    if (!window.confirm('Clear your best typing scores from this browser?')) return;
    try {
      localStorage.removeItem(BEST_KEY);
    } catch {
      /* nothing to clear */
    }
    renderBest();
  });

  try {
    localStorage.getItem(BEST_KEY);
  } catch {
    storageNote.hidden = false;
  }

  measureLine();
  window.addEventListener('resize', () => {
    measureLine();
    keepCaretInView();
  });
  for (const b of durBtns) b.disabled = false;
  restartBtn.disabled = false;
  newTextBtn.disabled = false;
  input.disabled = false;
  renderBest();
  setDuration(60);
  reset(true);
}
