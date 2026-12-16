import { $, onInput } from '../../lib/dom';
import { randomBytes } from '../../lib/random';
import { base64ToBytes, bytesToBase64, formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import type { ZxcvbnFactory } from '@zxcvbn-ts/core';

/**
 * Output format, version 1:
 *
 *   "pk1." + base64url( version(1) | iterations(4, big-endian) | salt(16) | iv(12) | ciphertext | tag(16) )
 *
 * The first 33 bytes (the header) are also passed to AES-GCM as additional
 * authenticated data, so changing any header byte fails the tag check just
 * as changing the ciphertext does. The passphrase is NFC-normalised before
 * UTF-8 encoding, so the same visible characters typed on different systems
 * derive the same key.
 */
const PREFIX = 'pk1.';
const VERSION = 1;
const ITERATIONS = 600_000;
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = 1 + 4 + SALT_LEN + IV_LEN;
/** Refuse headers that would make the browser grind for minutes. */
const MAX_ITERATIONS = 10_000_000;

/** zxcvbn slows sharply on long input; the strength checker uses the same cap. */
const ANALYSE_CAP = 72;
/** Guess rate the strength figure assumes: about 100 high-end GPUs against 600,000 rounds. */
const GUESS_RATE = 2_000_000;
/** Three or more letter-only words joined by one separator, optionally ending in a digit. */
const WORD_PHRASE = /^[A-Za-z]+(?:[-_. ][A-Za-z]+){2,}(\d)?$/;
/** The EFF long wordlist, which the site's passphrase generator draws from. */
const WORDLIST_SIZE = 7776;

type Mode = 'encrypt' | 'decrypt';

interface Parsed {
  header: Uint8Array;
  iterations: number;
  salt: Uint8Array;
  iv: Uint8Array;
  sealed: Uint8Array; // ciphertext followed by the 16-byte tag
}

type ParseResult = { ok: true; value: Parsed } | { ok: false; message: string };

const utf8 = new TextEncoder();

function fmtInt(n: number): string {
  return n.toLocaleString('en-AU');
}

/** Parse a pk1 string. Whitespace anywhere is ignored, since mail clients wrap long lines. */
function parsePk1(raw: string): ParseResult {
  const text = raw.replace(/\s+/g, '');
  if (text === '') return { ok: false, message: 'Paste the encrypted text first. It starts with pk1.' };
  if (!text.startsWith(PREFIX)) {
    return {
      ok: false,
      message:
        "This isn't text from this tool: it should start with pk1. followed by letters, digits, hyphens and underscores.",
    };
  }
  const body = text.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body) || body.length % 4 === 1) {
    return {
      ok: false,
      message:
        'After the pk1. prefix, only letters, digits, hyphens and underscores can appear. Something extra crept in, or part of it is missing.',
    };
  }
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(body);
  } catch {
    return { ok: false, message: 'The encrypted text could not be read as base64url. Check that it was copied in full.' };
  }
  if (bytes.length < HEADER_LEN + TAG_LEN) {
    return {
      ok: false,
      message: `The encrypted text is too short to be complete (${bytes.length} bytes; even an empty message makes ${HEADER_LEN + TAG_LEN}). Check that it was copied in full.`,
    };
  }
  const version = bytes[0]!;
  if (version !== VERSION) {
    return {
      ok: false,
      message: `The header says format version ${version}, but this page reads version ${VERSION}. The text is damaged or came from somewhere else.`,
    };
  }
  const iterations = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(1, false);
  if (iterations < 1 || iterations > MAX_ITERATIONS) {
    return {
      ok: false,
      message: `The header asks for ${fmtInt(iterations)} key-derivation rounds, outside the 1 to ${fmtInt(MAX_ITERATIONS)} this page will run. The text is damaged or came from somewhere else.`,
    };
  }
  return {
    ok: true,
    value: {
      header: bytes.subarray(0, HEADER_LEN),
      iterations,
      salt: bytes.subarray(5, 5 + SALT_LEN),
      iv: bytes.subarray(5 + SALT_LEN, HEADER_LEN),
      sealed: bytes.subarray(HEADER_LEN),
    },
  };
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    utf8.encode(passphrase.normalize('NFC')) as BufferSource,
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptText(plain: string, passphrase: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const header = new Uint8Array(HEADER_LEN);
  header[0] = VERSION;
  new DataView(header.buffer).setUint32(1, ITERATIONS, false);
  header.set(salt, 5);
  header.set(iv, 5 + SALT_LEN);

  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource, additionalData: header as BufferSource, tagLength: TAG_LEN * 8 },
      key,
      utf8.encode(plain) as BufferSource
    )
  );
  const out = new Uint8Array(HEADER_LEN + sealed.length);
  out.set(header, 0);
  out.set(sealed, HEADER_LEN);
  return PREFIX + bytesToBase64(out, true);
}

/** Throws on authentication failure (wrong passphrase or altered text). */
async function decryptParsed(p: Parsed, passphrase: string): Promise<string> {
  const key = await deriveKey(passphrase, p.salt, p.iterations);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: p.iv as BufferSource, additionalData: p.header as BufferSource, tagLength: TAG_LEN * 8 },
    key,
    p.sealed as BufferSource
  );
  return new TextDecoder('utf-8', { fatal: true }).decode(plain);
}

// ---------- strength guidance ----------

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function sup(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUPERSCRIPT[Number(d)] ?? d)
    .join('');
}

/** "about 3.2 × 10¹⁴" from a log10 value. */
function fmtGuesses(log10: number): string {
  if (log10 < 6) return fmtInt(Math.round(10 ** log10));
  const exp = Math.floor(log10);
  const mant = 10 ** (log10 - exp);
  return `${mant.toFixed(1)} × 10${sup(exp)}`;
}

function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds > 3.15e16) return 'more than a billion years';
  if (seconds < 1) return 'under a second';
  const plural = (n: number, unit: string) => `${fmtInt(n)} ${unit}${n === 1 ? '' : 's'}`;
  if (seconds < 60) return plural(Math.round(seconds), 'second');
  const minutes = seconds / 60;
  if (minutes < 60) return plural(Math.round(minutes), 'minute');
  const hours = minutes / 60;
  if (hours < 24) return plural(Math.round(hours), 'hour');
  const days = hours / 24;
  if (days < 365.25) return plural(Math.round(days), 'day');
  const years = days / 365.25;
  if (years < 1000) return plural(Math.round(years), 'year');
  if (years < 1e6) return `${fmtInt(Math.round(years / 1000))} thousand years`;
  return `${fmtInt(Math.round(years / 1e6))} million years`;
}

function band(log10: number): { label: string; cls: string } {
  if (log10 < 10) return { label: 'Weak', cls: 'badge-danger' };
  if (log10 < 14) return { label: 'Fair', cls: 'badge-warn' };
  if (log10 < 18) return { label: 'Good', cls: 'badge-ok' };
  return { label: 'Strong', cls: 'badge-ok' };
}

// ---------- UI ----------

const root = document.querySelector<HTMLElement>('[data-tool="text-encryption"]');

if (root) {
  const modeEncrypt = $<HTMLInputElement>('#enc-mode-encrypt', root)!;
  const modeDecrypt = $<HTMLInputElement>('#enc-mode-decrypt', root)!;
  const input = $<HTMLTextAreaElement>('#enc-input', root)!;
  const inputLabel = $('#enc-input-label', root)!;
  const detect = $('#enc-detect', root)!;
  const clearBtn = $<HTMLButtonElement>('#enc-clear', root)!;
  const pass = $<HTMLInputElement>('#enc-pass', root)!;
  const confirmField = $('#enc-confirm-field', root)!;
  const confirmInput = $<HTMLInputElement>('#enc-confirm', root)!;
  const showBtn = $<HTMLButtonElement>('#enc-show', root)!;
  const strength = $('#enc-strength', root)!;
  const score = $('#enc-score', root)!;
  const strengthDetail = $('#enc-strength-detail', root)!;
  const error = $('#enc-error', root)!;
  const runBtn = $<HTMLButtonElement>('#enc-run', root)!;
  const status = $('#enc-status', root)!;
  const output = $<HTMLTextAreaElement>('#enc-output', root)!;
  const outputLabel = $('#enc-output-label', root)!;
  const downloadBtn = $<HTMLButtonElement>('#enc-download', root)!;
  const iterStat = $('#enc-iter', root)!;
  const sizeLabel = $('#enc-size-label', root)!;
  const sizeStat = $('#enc-size', root)!;

  const DEFAULT_STRENGTH_DETAIL = strengthDetail.textContent?.trim() ?? '';

  let mode: Mode = 'encrypt';
  let busy = false;
  let strengthSeq = 0;
  let checker: ZxcvbnFactory | null = null;
  let loading: Promise<ZxcvbnFactory> | null = null;

  function loadChecker(): Promise<ZxcvbnFactory> {
    if (!loading) {
      loading = Promise.all([
        import('@zxcvbn-ts/core'),
        import('@zxcvbn-ts/language-common'),
        import('@zxcvbn-ts/language-en'),
      ])
        .then(([core, common, en]) => {
          checker = new core.ZxcvbnFactory({
            translations: en.translations,
            graphs: common.adjacencyGraphs,
            dictionary: { ...common.dictionary, ...en.dictionary },
          });
          return checker;
        })
        .catch((err: unknown) => {
          loading = null;
          throw err;
        });
    }
    return loading;
  }

  function resetStrength(): void {
    score.textContent = 'Not rated';
    score.className = 'badge';
    strengthDetail.textContent = DEFAULT_STRENGTH_DETAIL;
  }

  async function rateStrength(): Promise<void> {
    const run = ++strengthSeq;
    const value = pass.value;
    if (mode !== 'encrypt' || value === '') {
      resetStrength();
      return;
    }
    let engine = checker;
    if (!engine) {
      score.textContent = 'Rating…';
      try {
        engine = await loadChecker();
      } catch {
        if (run !== strengthSeq) return;
        score.textContent = 'Not rated';
        score.className = 'badge';
        strengthDetail.textContent =
          'The strength checker did not load (are you offline?). Encryption still works; aim for five or more random words.';
        return;
      }
    }
    if (run !== strengthSeq || pass.value !== value) return;

    const result = engine.check(value.slice(0, ANALYSE_CAP));
    let log10 = result.guessesLog10;
    // zxcvbn can't know a phrase was drawn from a published wordlist, and
    // over-rates random-word passphrases. An attacker who guesses the method
    // searches wordlist^n, so cap the estimate at half that keyspace.
    let basis = '';
    const phrase = WORD_PHRASE.exec(value);
    if (phrase) {
      const words = value.split(/[-_. ]/).length;
      const cap = words * Math.log10(WORDLIST_SIZE) + (phrase[1] ? 1 : 0) - Math.log10(2);
      if (cap < log10) {
        log10 = cap;
        basis = ` on average, counting it as ${words} words drawn from a ${fmtInt(WORDLIST_SIZE)}-word list such as the EFF one`;
      }
    }
    const b = band(log10);
    score.textContent = b.label;
    score.className = `badge ${b.cls}`;
    const seconds = 10 ** log10 / GUESS_RATE;
    let detail = `About ${fmtGuesses(log10)} guesses to find${basis}. At 2 million guesses a second, roughly 100 high-end GPUs against 600,000 rounds, that takes ${fmtDuration(seconds)}.`;
    if (log10 < 14 && result.feedback.warning) detail += ` ${result.feedback.warning}`;
    if (value.length > ANALYSE_CAP) detail += ` Only the first ${ANALYSE_CAP} characters were rated.`;
    if (value !== value.trim()) detail += ' Note: it starts or ends with a space, and that space is part of the passphrase.';
    strengthDetail.textContent = detail;
  }

  function setBusy(on: boolean): void {
    busy = on;
    runBtn.disabled = on;
  }

  function clearResult(): void {
    output.value = '';
    error.textContent = '';
    status.textContent = '';
  }

  function updateDecryptPreview(): void {
    if (mode !== 'decrypt') return;
    const parsed = parsePk1(input.value);
    if (parsed.ok) {
      iterStat.textContent = fmtInt(parsed.value.iterations);
      sizeStat.textContent = formatBytes(parsed.value.sealed.length - TAG_LEN);
    } else {
      iterStat.textContent = fmtInt(ITERATIONS);
      sizeStat.textContent = '–';
    }
  }

  function setMode(next: Mode): void {
    mode = next;
    modeEncrypt.checked = next === 'encrypt';
    modeDecrypt.checked = next === 'decrypt';
    const enc = next === 'encrypt';
    inputLabel.textContent = enc ? 'Text to encrypt' : 'Encrypted text';
    input.placeholder = enc
      ? 'Type or paste the message you want to lock, e.g. the alarm code for the back door is 4071'
      : 'Paste the whole line, starting with pk1.';
    outputLabel.textContent = enc ? 'Encrypted text' : 'Decrypted text';
    output.placeholder = enc
      ? 'A single line starting with pk1. appears here. It is safe to paste into email or chat; only the passphrase opens it.'
      : 'The original message appears here once the passphrase checks out.';
    runBtn.textContent = enc ? 'Encrypt' : 'Decrypt';
    confirmField.hidden = !enc;
    strength.hidden = !enc;
    pass.autocomplete = enc ? 'new-password' : 'current-password';
    pass.placeholder = enc ? 'Five or more random words' : 'The passphrase it was encrypted with';
    sizeLabel.textContent = enc ? 'Message size' : 'Message inside';
    iterStat.textContent = fmtInt(ITERATIONS);
    sizeStat.textContent = '–';
    clearResult();
    if (enc) void rateStrength();
    else {
      resetStrength();
      updateDecryptPreview();
    }
  }

  async function run(): Promise<void> {
    if (busy) return;
    clearResult();
    if (!globalThis.crypto?.subtle) {
      error.textContent = 'WebCrypto is unavailable here. This tool needs a secure (HTTPS) page to encrypt or decrypt.';
      return;
    }
    const passphrase = pass.value;

    if (mode === 'encrypt') {
      if (input.value === '') {
        error.textContent = 'Type or paste the text you want to encrypt.';
        input.focus();
        return;
      }
      if (passphrase === '') {
        error.textContent = 'Enter a passphrase. It is the only key to the text, so make it a long one.';
        pass.focus();
        return;
      }
      if (passphrase !== confirmInput.value) {
        error.textContent =
          "The two passphrases don't match. Retype them: a typo here would lock the text away for good.";
        confirmInput.focus();
        return;
      }
      setBusy(true);
      status.textContent = `Deriving the key (${fmtInt(ITERATIONS)} PBKDF2 rounds)…`;
      const started = performance.now();
      try {
        const out = await encryptText(input.value, passphrase);
        output.value = out;
        sizeStat.textContent = formatBytes(utf8.encode(input.value).length);
        const secs = ((performance.now() - started) / 1000).toFixed(1);
        status.textContent = `Encrypted in ${secs} s. Copy the whole line, including pk1.`;
      } catch {
        status.textContent = '';
        error.textContent = 'Your browser refused to encrypt this text. Try again, or try another browser.';
      } finally {
        setBusy(false);
      }
      return;
    }

    const parsed = parsePk1(input.value);
    if (!parsed.ok) {
      error.textContent = parsed.message;
      input.focus();
      return;
    }
    if (passphrase === '') {
      error.textContent = 'Enter the passphrase the text was encrypted with.';
      pass.focus();
      return;
    }
    setBusy(true);
    status.textContent = `Deriving the key (${fmtInt(parsed.value.iterations)} PBKDF2 rounds)…`;
    const started = performance.now();
    try {
      output.value = await decryptParsed(parsed.value, passphrase);
      const secs = ((performance.now() - started) / 1000).toFixed(1);
      status.textContent = `Decrypted and verified in ${secs} s.`;
    } catch {
      status.textContent = '';
      error.textContent =
        "Couldn't decrypt. Either the passphrase is wrong or the encrypted text was changed or cut short. AES-GCM's integrity check fails the same way in both cases, so it can't say which.";
    } finally {
      setBusy(false);
    }
  }

  // ---------- events ----------

  modeEncrypt.addEventListener('change', () => modeEncrypt.checked && setMode('encrypt'));
  modeDecrypt.addEventListener('change', () => modeDecrypt.checked && setMode('decrypt'));

  input.addEventListener('input', () => {
    detect.textContent = '';
    if (mode === 'encrypt' && input.value.trimStart().startsWith(PREFIX)) {
      setMode('decrypt');
      detect.textContent = 'That looks like text this tool encrypted, so it switched to Decrypt.';
    }
    if (output.value !== '' || error.textContent !== '') clearResult();
    updateDecryptPreview();
  });

  onInput(pass, () => void rateStrength(), 150);
  pass.addEventListener('input', () => {
    if (error.textContent) error.textContent = '';
  });
  confirmInput.addEventListener('input', () => {
    if (error.textContent) error.textContent = '';
  });

  for (const el of [pass, confirmInput]) {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void run();
      }
    });
  }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void run();
    }
  });

  showBtn.addEventListener('click', () => {
    const reveal = pass.type === 'password';
    for (const el of [pass, confirmInput]) {
      el.type = reveal ? 'text' : 'password';
      // autocapitalize is only valid on text inputs; it stops phone keyboards
      // capitalising the first letter of a revealed passphrase.
      if (reveal) el.setAttribute('autocapitalize', 'off');
      else el.removeAttribute('autocapitalize');
    }
    showBtn.textContent = reveal ? 'Hide' : 'Show';
    showBtn.setAttribute('aria-pressed', String(reveal));
    showBtn.setAttribute('aria-label', reveal ? 'Hide passphrase' : 'Show passphrase');
  });

  runBtn.addEventListener('click', () => void run());

  clearBtn.addEventListener('click', () => {
    input.value = '';
    detect.textContent = '';
    clearResult();
    updateDecryptPreview();
    if (mode === 'encrypt') sizeStat.textContent = '–';
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (output.value === '') {
      showToast(mode === 'encrypt' ? 'Encrypt something first.' : 'Decrypt something first.', 'error');
      return;
    }
    downloadText(output.value, mode === 'encrypt' ? 'encrypted.txt' : 'decrypted.txt');
  });

  // Respect state the browser restored (e.g. back navigation).
  if (modeDecrypt.checked) setMode('decrypt');
  else if (input.value.trimStart().startsWith(PREFIX)) setMode('decrypt');
}
