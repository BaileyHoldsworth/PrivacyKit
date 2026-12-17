import { $, $$ } from '../../lib/dom';

/*
 * Caesar shift and chi-squared brute force. Pure helpers are exported so
 * Ui.astro can render the default example at build time; DOM wiring at the
 * bottom runs only in the browser.
 */

export const MAX_INPUT = 500_000;
const PREVIEW_CHARS = 90;
/** Below this many letters the frequency ranking is unreliable. */
export const MIN_LETTERS = 20;

/** English letter frequencies in percent, a to z (Lewand, Cryptological Mathematics). */
export const ENGLISH = [
  8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772, 4.025, 2.406,
  6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074,
];

/** Shift A–Z and a–z forward by `k` (negative to go back); everything else passes through. */
export function caesar(text: string, k: number): string {
  const s = ((k % 26) + 26) % 26;
  if (s === 0) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 65 && c <= 90) out += String.fromCharCode(((c - 65 + s) % 26) + 65);
    else if (c >= 97 && c <= 122) out += String.fromCharCode(((c - 97 + s) % 26) + 97);
    else out += text[i];
  }
  return out;
}

export function letterCounts(text: string): { counts: number[]; total: number } {
  const counts = new Array<number>(26).fill(0);
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i) | 0x20; // fold ASCII case
    if (c >= 97 && c <= 122) {
      counts[c - 97]!++;
      total++;
    }
  }
  return { counts, total };
}

export interface Candidate {
  /** Decoding shift: each letter moved back by this many places. */
  shift: number;
  chi: number;
  preview: string;
}

/**
 * Score all 25 decoding shifts. Decoding with shift k turns ciphertext letter
 * (i + k) into plaintext letter i, so the plaintext counts are the cipher
 * counts rotated by k; one counting pass serves every shift. Lower
 * chi-squared means closer to English.
 */
export function bruteForce(cipher: string): { ranked: Candidate[]; letters: number } {
  const { counts, total } = letterCounts(cipher);
  const head = cipher.slice(0, PREVIEW_CHARS * 2);
  const ranked: Candidate[] = [];
  for (let k = 1; k < 26; k++) {
    let chi = 0;
    for (let i = 0; i < 26; i++) {
      const observed = counts[(i + k) % 26]!;
      const expected = (total * ENGLISH[i]!) / 100;
      chi += ((observed - expected) * (observed - expected)) / expected;
    }
    ranked.push({ shift: k, chi: total ? chi : 0, preview: previewOf(caesar(head, -k)) });
  }
  if (total) ranked.sort((a, b) => a.chi - b.chi || a.shift - b.shift);
  return { ranked, letters: total };
}

function previewOf(s: string): string {
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW_CHARS ? `${flat.slice(0, PREVIEW_CHARS)}…` : flat;
}

export const formatChi = (x: number): string =>
  x >= 1000 ? Math.round(x).toLocaleString('en-AU') : x.toFixed(1);

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="caesar-cipher"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#cae-input', root)!;
  const output = $<HTMLTextAreaElement>('#cae-output', root)!;
  const outLabel = $('#cae-output-label', root)!;
  const modeBtns = $$<HTMLButtonElement>('[data-cae-mode]', root);
  const shiftEl = $<HTMLInputElement>('#cae-shift', root)!;
  const shiftVal = $('#cae-shift-value', root)!;
  const rotBtn = $<HTMLButtonElement>('#cae-rot13', root)!;
  const swapBtn = $<HTMLButtonElement>('#cae-swap', root)!;
  const clearBtn = $<HTMLButtonElement>('#cae-clear', root)!;
  const err = $('#cae-error', root)!;
  const mapping = $('#cae-map', root)!;
  const summary = $('#cae-summary', root)!;
  const rows = $$<HTMLLIElement>('[data-cae-rank]', root);

  let mode: 'encode' | 'decode' = 'decode';

  function setMode(m: 'encode' | 'decode'): void {
    mode = m;
    for (const b of modeBtns) {
      const on = b.dataset.caeMode === m;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    outLabel.textContent = m === 'encode' ? 'Encoded text' : 'Decoded text';
  }

  function shift(): number {
    return Number(shiftEl.value);
  }

  function renderMapping(): void {
    const k = mode === 'encode' ? shift() : -shift();
    const plain = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const shifted = caesar(plain, k);
    mapping.textContent = `In   ${plain}\nOut  ${shifted}`;
  }

  function transform(): void {
    err.textContent = '';
    const text = input.value;
    shiftVal.textContent = String(shift());
    renderMapping();
    if (text.length > MAX_INPUT) {
      err.textContent = `That is ${text.length.toLocaleString()} characters. Keep it under ${MAX_INPUT.toLocaleString()}.`;
      return;
    }
    output.value = caesar(text, mode === 'encode' ? shift() : -shift());
  }

  function rankAll(): void {
    const text = input.value.slice(0, MAX_INPUT);
    const { ranked, letters } = bruteForce(text);
    rows.forEach((li, i) => {
      const c = ranked[i]!;
      const best = i === 0 && letters > 0;
      li.classList.toggle('cae-best', best);
      li.classList.toggle('cae-current', mode === 'decode' && c.shift === shift());
      $('.cae-shift', li)!.textContent = `Shift ${c.shift}`;
      $('.cae-tag', li)!.textContent = best ? 'Best guess' : '';
      $('.cae-chi', li)!.textContent = letters ? `χ² ${formatChi(c.chi)}` : '';
      $('.cae-preview', li)!.textContent = c.preview || ' ';
      const btn = $<HTMLButtonElement>('button', li)!;
      btn.dataset.shift = String(c.shift);
      btn.setAttribute('aria-label', `Decode with shift ${c.shift}`);
    });
    if (!letters) {
      summary.textContent = 'Type or paste ciphertext to rank every shift.';
      return;
    }
    const [a, b] = ranked as [Candidate, Candidate];
    const ratio = a.chi > 0 ? b.chi / a.chi : Infinity;
    let verdict = `Best guess: shift ${a.shift} (χ² ${formatChi(a.chi)}), next shift ${b.shift} (χ² ${formatChi(b.chi)}).`;
    if (letters < MIN_LETTERS) verdict += ` Only ${letters} letters, so treat the ranking as a hint.`;
    else if (ratio < 1.5) verdict += ' The top two are close, so read both.';
    summary.textContent = verdict;
  }

  let rankTimer: ReturnType<typeof setTimeout> | undefined;
  function update(): void {
    transform();
    clearTimeout(rankTimer);
    if (input.value.length < 20_000) rankAll();
    else rankTimer = setTimeout(rankAll, 200);
  }

  function markCurrent(): void {
    for (const li of rows) {
      const s = Number($<HTMLButtonElement>('button', li)!.dataset.shift);
      li.classList.toggle('cae-current', mode === 'decode' && s === shift());
    }
  }

  let t: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(t);
    if (input.value.length < 20_000) update();
    else t = setTimeout(update, 180);
  });
  shiftEl.addEventListener('input', () => {
    transform();
    markCurrent();
  });
  for (const b of modeBtns) {
    b.addEventListener('click', () => {
      setMode(b.dataset.caeMode as 'encode' | 'decode');
      transform();
      markCurrent();
    });
  }
  rotBtn.addEventListener('click', () => {
    shiftEl.value = '13';
    transform();
    markCurrent();
  });
  swapBtn.addEventListener('click', () => {
    input.value = output.value;
    setMode(mode === 'encode' ? 'decode' : 'encode');
    update();
    input.focus();
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    update();
    input.focus();
  });
  for (const li of rows) {
    $<HTMLButtonElement>('button', li)!.addEventListener('click', (e) => {
      const s = Number((e.currentTarget as HTMLButtonElement).dataset.shift);
      setMode('decode');
      shiftEl.value = String(s);
      transform();
      markCurrent();
      output.focus();
    });
  }

  setMode('decode');
  update();
  for (const b of root.querySelectorAll<HTMLButtonElement>('button[disabled]')) b.disabled = false;
}
