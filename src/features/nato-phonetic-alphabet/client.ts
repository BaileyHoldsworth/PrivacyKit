import { $ } from '../../lib/dom';

/*
 * Spell text with the ICAO/NATO radiotelephony alphabet. Pure helpers are
 * exported so Ui.astro renders the default example at build time; the DOM
 * wiring at the bottom (including local-only speech) runs in the browser.
 */

export const MAX_INPUT = 20_000;

/** ICAO spellings: Alfa and Juliett are deliberate (see the page copy). */
export const LETTERS: Record<string, string> = {
  A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf',
  H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November',
  O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform',
  V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu',
};

export type DigitStyle = 'niner' | 'plain' | 'icao';

export const DIGITS: Record<DigitStyle, string[]> = {
  niner: ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Niner'],
  plain: ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'],
  icao: ['Zero', 'Wun', 'Too', 'Tree', 'Fower', 'Fife', 'Six', 'Seven', 'Ait', 'Niner'],
};

export const SYMBOLS: Record<string, string> = {
  '.': 'Dot', ',': 'Comma', '-': 'Dash', _: 'Underscore', '/': 'Slash', '\\': 'Backslash',
  '@': 'At sign', '#': 'Hash', '&': 'Ampersand', '!': 'Exclamation mark', '?': 'Question mark',
  ':': 'Colon', ';': 'Semicolon', "'": 'Apostrophe', '"': 'Quote', '(': 'Open bracket',
  ')': 'Close bracket', '[': 'Open square bracket', ']': 'Close square bracket',
  '{': 'Open brace', '}': 'Close brace', '<': 'Less than', '>': 'Greater than', '+': 'Plus',
  '=': 'Equals', '*': 'Asterisk', '%': 'Percent', $: 'Dollar sign', '€': 'Euro sign',
  '£': 'Pound sign', '~': 'Tilde', '^': 'Caret', '|': 'Pipe', '`': 'Backtick',
};

export type SpaceStyle = 'slash' | 'word' | 'skip';

export interface SpellOptions {
  digits: DigitStyle;
  spaces: SpaceStyle;
  /** Prefix letters with Capital / Lowercase (for passwords and codes). */
  markCase: boolean;
}

export interface Token {
  /** The source character ('' for a word break). */
  ch: string;
  /** The spoken form, or the character itself when there is none. */
  word: string;
  kind: 'letter' | 'digit' | 'symbol' | 'space' | 'other';
}

/** Turn text into a token per character, folding accents to their base letter. */
export function spell(text: string, opts: SpellOptions): { tokens: Token[]; folded: string[]; unknown: string[] } {
  const tokens: Token[] = [];
  const folded = new Set<string>();
  const unknown = new Set<string>();
  let pendingSpace = false;
  for (const ch of text) {
    if (/\s/.test(ch)) {
      pendingSpace = tokens.length > 0;
      continue;
    }
    if (pendingSpace) {
      tokens.push({ ch: '', word: '', kind: 'space' });
      pendingSpace = false;
    }
    const upper = ch.toUpperCase();
    let base = upper;
    if (!LETTERS[base] && upper.length === 1) {
      const f = upper.normalize('NFD').replace(/\p{M}/gu, '');
      if (f.length === 1 && LETTERS[f]) {
        base = f;
        folded.add(ch);
      }
    }
    if (LETTERS[base]) {
      tokens.push({ ch, word: caseWord(LETTERS[base]!, ch, opts.markCase), kind: 'letter' });
    } else if (upper.length > 1 && [...upper].every((u) => LETTERS[u])) {
      // ß and friends uppercase to two letters.
      for (const u of upper) tokens.push({ ch: u, word: LETTERS[u]!, kind: 'letter' });
      folded.add(ch);
    } else if (/^[0-9]$/.test(ch)) {
      tokens.push({ ch, word: DIGITS[opts.digits][Number(ch)]!, kind: 'digit' });
    } else if (SYMBOLS[ch]) {
      tokens.push({ ch, word: SYMBOLS[ch]!, kind: 'symbol' });
    } else {
      tokens.push({ ch, word: ch, kind: 'other' });
      unknown.add(ch);
    }
  }
  return { tokens, folded: [...folded], unknown: [...unknown] };
}

function caseWord(word: string, ch: string, mark: boolean): string {
  if (!mark) return word;
  const isUpper = ch !== ch.toLowerCase();
  const isLower = ch !== ch.toUpperCase();
  if (isUpper) return `Capital ${word}`;
  if (isLower) return `lowercase ${word.toLowerCase()}`;
  return word;
}

/** Everything on one line: code words separated by spaces. */
export function toLine(tokens: Token[], spaces: SpaceStyle): string {
  const parts: string[] = [];
  for (const t of tokens) {
    if (t.kind === 'space') {
      if (spaces === 'slash') parts.push('/');
      else if (spaces === 'word') parts.push('Space');
      continue;
    }
    parts.push(t.word);
  }
  return parts.join(' ');
}

/** One character per line, with the source character in a left column. */
export function toLines(tokens: Token[], spaces: SpaceStyle): string {
  const lines: string[] = [];
  for (const t of tokens) {
    if (t.kind === 'space') {
      if (spaces === 'word') lines.push('    Space');
      else if (spaces === 'slash') lines.push('');
      continue;
    }
    lines.push(`${t.ch.padEnd(3, ' ')} ${t.word}`);
  }
  return lines.join('\n');
}

/** What the speech engine reads: commas pause between letters, full stops between words. */
export function toSpeech(tokens: Token[]): string {
  const groups: string[][] = [[]];
  for (const t of tokens) {
    if (t.kind === 'space') {
      if (groups[groups.length - 1]!.length) groups.push([]);
      continue;
    }
    groups[groups.length - 1]!.push(t.word);
  }
  return groups
    .filter((g) => g.length)
    .map((g) => g.join(', '))
    .join('. ');
}

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="nato-phonetic-alphabet"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#nato-input', root)!;
  const digitsEl = $<HTMLSelectElement>('#nato-digits', root)!;
  const spacesEl = $<HTMLSelectElement>('#nato-spaces', root)!;
  const caseEl = $<HTMLInputElement>('#nato-case', root)!;
  const lineOut = $('#nato-line', root)!;
  const linesOut = $('#nato-lines', root)!;
  const note = $('#nato-note', root)!;
  const err = $('#nato-error', root)!;
  const clearBtn = $<HTMLButtonElement>('#nato-clear', root)!;
  const voiceEl = $<HTMLSelectElement>('#nato-voice', root)!;
  const rateEl = $<HTMLInputElement>('#nato-rate', root)!;
  const rateVal = $('#nato-rate-value', root)!;
  const speakBtn = $<HTMLButtonElement>('#nato-speak', root)!;
  const stopBtn = $<HTMLButtonElement>('#nato-stop', root)!;
  const speechStatus = $('#nato-speech-status', root)!;

  let tokens: Token[] = [];

  function opts(): SpellOptions {
    return {
      digits: digitsEl.value as DigitStyle,
      spaces: spacesEl.value as SpaceStyle,
      markCase: caseEl.checked,
    };
  }

  function update(): void {
    err.textContent = '';
    const text = input.value;
    if (text.length > MAX_INPUT) {
      err.textContent = `That is ${text.length.toLocaleString()} characters. Spelling is limited to ${MAX_INPUT.toLocaleString()}.`;
      return;
    }
    const o = opts();
    const r = spell(text, o);
    tokens = r.tokens;
    lineOut.textContent = toLine(tokens, o.spaces);
    linesOut.textContent = toLines(tokens, o.spaces);
    const notes: string[] = [];
    if (r.folded.length) notes.push(`Accents dropped from ${r.folded.slice(0, 10).join(' ')}.`);
    if (r.unknown.length) notes.push(`No code word for ${r.unknown.slice(0, 10).join(' ')}, so ${r.unknown.length === 1 ? 'it is' : 'they are'} shown as typed.`);
    note.textContent = notes.join(' ');
    refreshSpeakable();
  }

  let t: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(t);
    if (input.value.length < 5_000) update();
    else t = setTimeout(update, 180);
  });
  for (const el of [digitsEl, spacesEl, caseEl]) el.addEventListener('change', update);
  clearBtn.addEventListener('click', () => {
    input.value = '';
    update();
    input.focus();
  });

  // -------------------------------------------------------- read aloud

  const synth: SpeechSynthesis | undefined = 'speechSynthesis' in window ? window.speechSynthesis : undefined;
  let voices: SpeechSynthesisVoice[] = [];
  let speaking = false;

  function refreshSpeakable(): void {
    speakBtn.disabled = !synth || voices.length === 0 || tokens.length === 0 || speaking;
  }

  function loadVoices(final: boolean): void {
    if (!synth) return;
    const all = synth.getVoices();
    // Only voices that run on this device. Network voices (localService false)
    // would send the text to a speech service, so they are never offered.
    const local = all.filter((v) => v.localService);
    local.sort((a, b) => {
      const ae = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
      const be = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
      return ae - be || Number(b.default) - Number(a.default) || a.name.localeCompare(b.name);
    });
    const prevLabel = voiceEl.selectedOptions[0]?.textContent ?? '';
    voices = local;
    voiceEl.replaceChildren(
      ...local.map((v, i) => {
        const o = document.createElement('option');
        o.value = String(i);
        o.textContent = `${v.name} (${v.lang})`;
        return o;
      })
    );
    const keep = local.findIndex((v) => `${v.name} (${v.lang})` === prevLabel);
    if (keep >= 0) voiceEl.value = String(keep);
    voiceEl.disabled = local.length === 0;
    rateEl.disabled = local.length === 0;
    if (local.length) {
      const skipped = all.length - local.length;
      speechStatus.textContent =
        `${local.length} on-device ${local.length === 1 ? 'voice' : 'voices'} available.` +
        (skipped ? ` ${skipped} network ${skipped === 1 ? 'voice is' : 'voices are'} hidden because they would send the text off this device.` : '');
    } else if (final) {
      speechStatus.textContent = all.length
        ? 'This browser only offers network voices, which would send the text to a speech service, so read-aloud is off.'
        : 'No on-device voices were found, so read-aloud is off. Installing a voice in your system settings makes it appear here.';
    }
    refreshSpeakable();
  }

  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
    speechStatus.textContent = 'This browser has no speech synthesis, so read-aloud is unavailable. The spelling above still works.';
    voiceEl.disabled = true;
    rateEl.disabled = true;
  } else {
    loadVoices(false);
    synth.addEventListener('voiceschanged', () => loadVoices(true));
    // Some browsers never fire voiceschanged when the list is empty.
    window.setTimeout(() => loadVoices(true), 1500);
  }

  rateEl.addEventListener('input', () => {
    rateVal.textContent = `${Number(rateEl.value).toFixed(2)}×`;
  });

  function finishSpeech(msg: string): void {
    speaking = false;
    stopBtn.disabled = true;
    speechStatus.textContent = msg;
    refreshSpeakable();
  }

  speakBtn.addEventListener('click', () => {
    if (!synth || !tokens.length) return;
    const voice = voices[Number(voiceEl.value)];
    if (!voice || !voice.localService) {
      finishSpeech('Choose an on-device voice first.');
      return;
    }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(toSpeech(tokens));
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = Number(rateEl.value);
    u.onend = () => finishSpeech('Finished reading.');
    u.onerror = (e) => {
      if (e.error === 'canceled' || e.error === 'interrupted') return;
      finishSpeech(`The voice stopped with an error (${e.error}).`);
    };
    speaking = true;
    stopBtn.disabled = false;
    speakBtn.disabled = true;
    speechStatus.textContent = `Reading with ${voice.name}…`;
    synth.speak(u);
  });

  stopBtn.addEventListener('click', () => {
    synth?.cancel();
    finishSpeech('Stopped.');
  });

  update();
  clearBtn.disabled = false;
}
