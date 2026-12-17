import { $ } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';

/*
 * Morse translation, timing and audio. Pure helpers are exported (Ui.astro
 * renders the default example at build time with them); the DOM wiring at the
 * bottom only runs in the browser.
 */

export const MAX_INPUT = 50_000;
/** WAV export cap. 10 minutes of 22.05 kHz mono is about 26 MB. */
const MAX_WAV_SECONDS = 600;

/** ITU-R M.1677-1 letters, figures and punctuation, plus widely used extras. */
export const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
  I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
  Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '/': '-..-.',
  '(': '-.--.', ')': '-.--.-', ':': '---...', '=': '-...-', '+': '.-.-.',
  '-': '-....-', '"': '.-..-.', '@': '.--.-.', 'É': '..-..',
  // Not in the ITU recommendation, but in common use (American and amateur radio).
  '!': '-.-.--', '&': '.-...', ';': '-.-.-.', _: '..--.-', $: '...-..-',
};

const DECODE: Record<string, string> = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

export interface Letter {
  /** What the letter stands for (decoded character, or '#' when unknown). */
  label: string;
  code: string;
}

/** Lines of words of letters. A line break is played as a word gap. */
export type Message = Letter[][][];

const DOT_LIKE = /[·•∙⋅]/g;
const DASH_LIKE = /[−‒–—_]/g;
const MORSE_ONLY = /^[\s.\-·•∙⋅−‒–—_/|]+$/;

/** True when the input consists only of Morse symbols and separators. */
export function looksLikeMorse(input: string): boolean {
  return /[.\-·•∙⋅−‒–—_]/.test(input) && MORSE_ONLY.test(input);
}

export function textToMorse(text: string): { morse: string; message: Message; skipped: string[] } {
  const skipped = new Set<string>();
  const message: Message = text.split(/\r\n|\r|\n/).map((line) =>
    line
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const letters: Letter[] = [];
        for (const ch of word) {
          const up = ch.toUpperCase();
          // 'ß' uppercases to 'SS', so walk the uppercased form.
          for (const u of up === 'É' ? ['É'] : Array.from(up)) {
            let code = MORSE[u];
            if (!code) {
              const folded = u.normalize('NFD').replace(/\p{M}/gu, '');
              if (folded.length === 1) code = MORSE[folded];
            }
            if (code) letters.push({ label: u, code });
            else skipped.add(ch);
          }
        }
        return letters;
      })
      .filter((w) => w.length > 0)
  );
  const morse = message
    .map((words) => words.map((w) => w.map((l) => l.code).join(' ')).join(' / '))
    .join('\n');
  return { morse, message, skipped: [...skipped] };
}

/**
 * Morse to text. Letters are separated by spaces; words by a slash, a pipe or
 * two or more spaces; lines by line breaks. Middle dots, bullets and the
 * various dash characters are accepted as dits and dahs.
 */
export function morseToText(input: string): { text: string; message: Message; unknown: string[] } {
  const unknown: string[] = [];
  const norm = input.replace(DOT_LIKE, '.').replace(DASH_LIKE, '-');
  const message: Message = norm.split(/\r\n|\r|\n/).map((line) =>
    line
      .split(/\s*[/|]\s*|\s{2,}/)
      .map((word) =>
        word
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .map((code) => {
            const label = /^[.-]+$/.test(code) ? DECODE[code] : undefined;
            if (!label) unknown.push(code);
            return { label: label ?? '#', code };
          })
      )
      .filter((w) => w.length > 0)
  );
  const text = message.map((words) => words.map((w) => w.map((l) => l.label).join('')).join(' ')).join('\n');
  return { text, message, unknown };
}

// ----------------------------------------------------------------- Timing

export interface Timing {
  /** Length of one dit, in seconds. */
  unit: number;
  /** Silence between letters. */
  charGap: number;
  /** Silence between words. */
  wordGap: number;
}

/**
 * Standard timing uses the word PARIS (50 units), so one unit is 1.2 / WPM
 * seconds. Farnsworth timing keeps the letters at `wpm` but stretches the gaps
 * so the overall rate is `effective` WPM (ARRL formula, Bloom 1990).
 */
export function timing(wpm: number, effective: number | null): Timing {
  const unit = 1.2 / wpm;
  if (effective === null || effective >= wpm) return { unit, charGap: 3 * unit, wordGap: 7 * unit };
  const ta = (60 * wpm - 37.2 * effective) / (wpm * effective);
  return { unit, charGap: (3 * ta) / 19, wordGap: (7 * ta) / 19 };
}

export interface Tone {
  start: number;
  end: number;
  /** Index into `letters`. */
  letter: number;
}

export interface Schedule {
  tones: Tone[];
  letters: Letter[];
  duration: number;
}

export function buildSchedule(message: Message, t: Timing): Schedule {
  const tones: Tone[] = [];
  const letters: Letter[] = [];
  let clock = 0;
  let firstWord = true;
  for (const line of message) {
    for (const word of line) {
      if (!firstWord) clock += t.wordGap;
      firstWord = false;
      word.forEach((letter, li) => {
        if (li > 0) clock += t.charGap;
        const idx = letters.push(letter) - 1;
        [...letter.code].forEach((el, ei) => {
          if (ei > 0) clock += t.unit;
          if (el !== '.' && el !== '-') return;
          const len = el === '.' ? t.unit : 3 * t.unit;
          tones.push({ start: clock, end: clock + len, letter: idx });
          clock += len;
        });
      });
    }
  }
  return { tones, letters, duration: clock };
}

export function formatSeconds(s: number): string {
  if (s < 60) return `${s.toFixed(1)} seconds`;
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return `${m} min ${r} s`;
}

/** Schedule a tone's on/off envelope on a gain param (5 ms ramps stop clicks). */
function envelope(g: AudioParam, a: number, b: number, vol: number): void {
  const ramp = Math.min(0.005, (b - a) / 4);
  g.setValueAtTime(0, a);
  g.linearRampToValueAtTime(vol, a + ramp);
  g.setValueAtTime(vol, b - ramp);
  g.linearRampToValueAtTime(0, b);
}

function encodeWav(buf: AudioBuffer): Blob {
  const data = buf.getChannelData(0);
  const rate = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  out.setUint32(4, 36 + data.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, 'data');
  out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]!));
    out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([out.buffer], { type: 'audio/wav' });
}

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="morse-code-translator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#mor-input', root)!;
  const output = $('#mor-output', root)!;
  const outLabel = $('#mor-output-label', root)!;
  const direction = $<HTMLSelectElement>('#mor-direction', root)!;
  const detected = $('#mor-detected', root)!;
  const msg = $('#mor-msg', root)!;
  const swapBtn = $<HTMLButtonElement>('#mor-swap', root)!;
  const clearBtn = $<HTMLButtonElement>('#mor-clear', root)!;
  const wpmEl = $<HTMLInputElement>('#mor-wpm', root)!;
  const wpmVal = $('#mor-wpm-value', root)!;
  const toneEl = $<HTMLInputElement>('#mor-tone', root)!;
  const toneVal = $('#mor-tone-value', root)!;
  const volEl = $<HTMLInputElement>('#mor-volume', root)!;
  const volVal = $('#mor-volume-value', root)!;
  const farnsEl = $<HTMLInputElement>('#mor-farns', root)!;
  const effEl = $<HTMLInputElement>('#mor-eff', root)!;
  const effVal = $('#mor-eff-value', root)!;
  const flashEl = $<HTMLInputElement>('#mor-flash', root)!;
  const playBtn = $<HTMLButtonElement>('#mor-play', root)!;
  const stopBtn = $<HTMLButtonElement>('#mor-stop', root)!;
  const wavBtn = $<HTMLButtonElement>('#mor-wav', root)!;
  const lamp = $('#mor-lamp', root)!;
  const nowEl = $('#mor-now', root)!;
  const status = $('#mor-status', root)!;
  const audioErr = $('#mor-audio-error', root)!;

  const AC: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const hasOffline = typeof OfflineAudioContext !== 'undefined';

  let message: Message = [];
  let mode: 'text' | 'morse' = 'text';

  // ------------------------------------------------------------ translate

  /**
   * Morse is shown with each letter's code in a no-wrap span, so a line never
   * breaks inside a code (browsers allow a break after any hyphen, which would
   * turn --... into two letters). textContent still equals the plain string,
   * so Copy gets exactly what textToMorse produced. Huge outputs skip the
   * spans to keep the update fast.
   */
  function renderMorse(msgLines: Message, plain: string): void {
    const letterCount = msgLines.reduce((n, l) => n + l.reduce((m, w) => m + w.length, 0), 0);
    if (letterCount > 6_000) {
      output.textContent = plain;
      return;
    }
    const frag = document.createDocumentFragment();
    msgLines.forEach((words, li) => {
      if (li > 0) frag.append('\n');
      words.forEach((w, wi) => {
        if (wi > 0) frag.append(' / ');
        w.forEach((l, k) => {
          if (k > 0) frag.append(' ');
          const span = document.createElement('span');
          span.textContent = l.code;
          frag.append(span);
        });
      });
    });
    output.replaceChildren(frag);
  }

  function translate(): void {
    msg.textContent = '';
    const raw = input.value;
    if (raw.length > MAX_INPUT) {
      output.textContent = '';
      message = [];
      msg.textContent = `That is ${raw.length.toLocaleString()} characters. Keep it under ${MAX_INPUT.toLocaleString()}.`;
      refreshLength();
      return;
    }
    const choice = direction.value;
    mode = choice === 'auto' ? (looksLikeMorse(raw) ? 'morse' : 'text') : (choice as 'text' | 'morse');

    if (choice === 'auto') {
      detected.textContent = raw.trim()
        ? mode === 'morse'
          ? 'Detected Morse code, so it is decoded to text.'
          : 'Detected plain text, so it is encoded as Morse.'
        : 'Type text to encode, or dots and dashes to decode.';
    } else {
      detected.textContent = '';
    }

    if (mode === 'text') {
      const r = textToMorse(raw);
      renderMorse(r.message, r.morse);
      message = r.message;
      outLabel.textContent = 'Morse code';
      if (r.skipped.length) {
        const list = r.skipped.slice(0, 12).join(' ');
        msg.textContent = `No Morse code exists for ${r.skipped.length === 1 ? 'this character' : 'these characters'}, so ${r.skipped.length === 1 ? 'it was' : 'they were'} left out: ${list}${r.skipped.length > 12 ? ' …' : ''}`;
      }
    } else {
      const r = morseToText(raw);
      output.textContent = r.text;
      message = r.message;
      outLabel.textContent = 'Text';
      if (r.unknown.length) {
        const list = [...new Set(r.unknown)].slice(0, 8).join('  ');
        msg.textContent = `${r.unknown.length === 1 ? 'One code is' : `${r.unknown.length} codes are`} not in the Morse table and ${r.unknown.length === 1 ? 'shows' : 'show'} as #: ${list}`;
      }
    }
    refreshLength();
  }

  // ---------------------------------------------------------------- sound

  function currentTiming(): Timing {
    const wpm = Number(wpmEl.value);
    return timing(wpm, farnsEl.checked ? Number(effEl.value) : null);
  }

  function refreshLength(): void {
    if (player) return; // keep "Playing" status while sound runs
    const sch = buildSchedule(message, currentTiming());
    const hasSound = sch.tones.length > 0;
    playBtn.disabled = !AC || !hasSound;
    wavBtn.disabled = !hasOffline || !hasSound;
    if (!hasSound) {
      status.textContent = 'Nothing to play yet.';
      return;
    }
    const eff = farnsEl.checked && Number(effEl.value) < Number(wpmEl.value) ? `, gaps stretched to ${effEl.value} WPM` : '';
    status.textContent = `Length: ${formatSeconds(sch.duration)} at ${wpmEl.value} WPM${eff}.`;
  }

  function syncControls(): void {
    wpmVal.textContent = wpmEl.value;
    toneVal.textContent = toneEl.value;
    volVal.textContent = volEl.value;
    // Farnsworth effective speed can't exceed the character speed.
    effEl.max = wpmEl.value;
    if (Number(effEl.value) > Number(wpmEl.value)) effEl.value = wpmEl.value;
    effVal.textContent = effEl.value;
    effEl.disabled = !farnsEl.checked;
  }

  interface Player {
    ctx: AudioContext;
    osc: OscillatorNode;
    gain: GainNode;
    startAt: number;
    sch: Schedule;
    next: number;
    cur: number;
    shownLetter: number;
    timer: number;
    raf: number;
  }
  let player: Player | null = null;

  function volume(): number {
    // Perceived loudness is roughly logarithmic; square the slider for a gentler curve.
    const v = Number(volEl.value) / 100;
    return 0.6 * v * v;
  }

  function pump(p: Player): void {
    const horizon = p.ctx.currentTime + 1.5;
    const vol = volume();
    while (p.next < p.sch.tones.length && p.startAt + p.sch.tones[p.next]!.start < horizon) {
      const t = p.sch.tones[p.next]!;
      envelope(p.gain.gain, p.startAt + t.start, p.startAt + t.end, vol);
      p.next++;
    }
  }

  function frame(p: Player): void {
    const now = p.ctx.currentTime - p.startAt;
    const tones = p.sch.tones;
    while (p.cur < tones.length && tones[p.cur]!.end < now) p.cur++;
    const tone = tones[p.cur];
    const on = !!tone && now >= tone.start;
    lamp.classList.toggle('mor-lamp-on', on && flashEl.checked);
    const li = tone ? tone.letter : -1;
    if (li !== p.shownLetter && tone && now >= tone.start - 0.02) {
      p.shownLetter = li;
      const l = p.sch.letters[li]!;
      nowEl.textContent = `${l.label}  ${l.code}`;
    }
    if (now > p.sch.duration + 0.15) {
      stop(true);
      return;
    }
    p.raf = requestAnimationFrame(() => frame(p));
  }

  async function play(): Promise<void> {
    stop(false);
    audioErr.textContent = '';
    if (!AC) return;
    const sch = buildSchedule(message, currentTiming());
    if (!sch.tones.length) return;
    let ctx: AudioContext;
    try {
      ctx = new AC();
      if (ctx.state === 'suspended') await ctx.resume();
    } catch {
      audioErr.textContent = 'The browser refused to start audio. Check that this tab is allowed to play sound.';
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = Number(toneEl.value);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain).connect(ctx.destination);
    const startAt = ctx.currentTime + 0.12;
    osc.start();
    const p: Player = { ctx, osc, gain, startAt, sch, next: 0, cur: 0, shownLetter: -1, timer: 0, raf: 0 };
    player = p;
    pump(p);
    p.timer = window.setInterval(() => pump(p), 100);
    p.raf = requestAnimationFrame(() => frame(p));
    playBtn.disabled = true;
    stopBtn.disabled = false;
    status.textContent = `Playing ${formatSeconds(sch.duration)} at ${wpmEl.value} WPM.`;
  }

  function stop(finished: boolean): void {
    const p = player;
    if (!p) return;
    player = null;
    clearInterval(p.timer);
    cancelAnimationFrame(p.raf);
    try {
      p.gain.gain.cancelScheduledValues(0);
      p.gain.gain.setValueAtTime(0, p.ctx.currentTime);
      p.osc.stop(p.ctx.currentTime + 0.02);
    } catch {
      /* already stopped */
    }
    window.setTimeout(() => void p.ctx.close().catch(() => undefined), 80);
    lamp.classList.remove('mor-lamp-on');
    nowEl.textContent = '';
    stopBtn.disabled = true;
    refreshLength();
    if (finished) status.textContent = `Finished. ${status.textContent}`;
  }

  async function downloadWav(): Promise<void> {
    const sch = buildSchedule(message, currentTiming());
    if (!sch.tones.length) return;
    if (sch.duration > MAX_WAV_SECONDS) {
      audioErr.textContent = `That message lasts ${formatSeconds(sch.duration)}. WAV export is limited to 10 minutes; raise the speed or shorten the text.`;
      return;
    }
    audioErr.textContent = '';
    wavBtn.disabled = true;
    try {
      const rate = 22050;
      const off = new OfflineAudioContext(1, Math.ceil((sch.duration + 0.3) * rate), rate);
      const osc = off.createOscillator();
      osc.frequency.value = Number(toneEl.value);
      const gain = off.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(off.destination);
      const vol = Math.max(volume(), 0.05);
      for (const t of sch.tones) envelope(gain.gain, 0.15 + t.start, 0.15 + t.end, vol);
      osc.start(0);
      const buf = await off.startRendering();
      downloadBlob(encodeWav(buf), `morse-${wpmEl.value}wpm.wav`);
    } catch {
      audioErr.textContent = 'This browser could not render the audio file.';
    } finally {
      wavBtn.disabled = false;
    }
  }

  // --------------------------------------------------------------- wiring

  let t: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(t);
    if (input.value.length < 5_000) translate();
    else t = setTimeout(translate, 180);
  });
  direction.addEventListener('change', translate);

  swapBtn.addEventListener('click', () => {
    const result = output.textContent ?? '';
    if (result) input.value = result;
    if (direction.value !== 'auto') direction.value = direction.value === 'text' ? 'morse' : 'text';
    translate();
    input.focus();
  });

  clearBtn.addEventListener('click', () => {
    stop(false);
    input.value = '';
    translate();
    input.focus();
  });

  for (const el of [wpmEl, effEl, farnsEl, volEl]) {
    el.addEventListener('input', () => {
      syncControls();
      refreshLength();
    });
  }
  farnsEl.addEventListener('change', () => {
    syncControls();
    refreshLength();
  });
  toneEl.addEventListener('input', () => {
    syncControls();
    if (player) player.osc.frequency.setValueAtTime(Number(toneEl.value), player.ctx.currentTime);
  });

  playBtn.addEventListener('click', () => void play());
  stopBtn.addEventListener('click', () => stop(false));
  wavBtn.addEventListener('click', () => void downloadWav());
  // Document-level, because the Play button loses focus when it disables itself.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && player) stop(false);
  });

  if (!AC) {
    audioErr.textContent = 'This browser has no Web Audio support, so Morse code can be translated here but not played.';
  }
  if (!hasOffline) wavBtn.title = 'This browser cannot render audio files';

  syncControls();
  translate();
  clearBtn.disabled = false;
  swapBtn.disabled = false;
}
