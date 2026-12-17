import { $, onInput } from '../../lib/dom';
import { randomBytes } from '../../lib/random';
import { bytesToHex } from '../../lib/bytes';
import { downloadText } from '../../lib/download';

/*
 * ULID and NanoID generation. Every random byte comes from randomBytes() in
 * src/lib/random.ts; NanoID maps bytes to symbols with a bit mask and
 * rejection (never modulo), so each symbol is exactly uniform. Pure helpers
 * are exported for testing; the DOM wiring is at the bottom.
 */

export const MAX_COUNT = 1000;
export const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const MAX_TIME = 2 ** 48 - 1; // 10889-08-02T05:31:50.655Z

type RandomSource = (n: number) => Uint8Array;

// ------------------------------------------------------------- ULID

/** 48-bit millisecond timestamp as 10 Crockford Base32 characters. */
export function encodeTime(ms: number): string {
  if (!Number.isInteger(ms) || ms < 0 || ms > MAX_TIME) throw new RangeError('ULID time out of range');
  let out = '';
  let t = ms;
  for (let i = 0; i < 10; i++) {
    out = CROCKFORD[t % 32] + out;
    t = Math.floor(t / 32);
  }
  return out;
}

/** 80 random bits (10 bytes) as 16 Crockford Base32 characters, 5 bits each. */
export function encodeRandom(bytes: Uint8Array): string {
  let out = '';
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += CROCKFORD[(acc >> bits) & 31];
    }
    acc &= (1 << bits) - 1;
  }
  return out;
}

/** Add one to a big-endian byte array in place. Returns false if it wrapped to zero. */
export function increment(bytes: Uint8Array): boolean {
  for (let i = bytes.length - 1; i >= 0; i--) {
    if (bytes[i]! < 255) {
      bytes[i]!++;
      return true;
    }
    bytes[i] = 0;
  }
  return false;
}

export interface UlidOptions {
  count: number;
  monotonic: boolean;
  /** Fixed timestamp in ms; when absent the clock is read for every ID. */
  time?: number;
  now?: () => number;
  random?: RandomSource;
}

/**
 * Generate ULIDs. In monotonic mode an ID created in the same millisecond as
 * the previous one reuses its random part plus one (the ULID spec's
 * monotonicity rule), so the list sorts in creation order.
 */
export function makeUlids(opts: UlidOptions): string[] {
  const now = opts.now ?? Date.now;
  const random = opts.random ?? randomBytes;
  const out: string[] = [];
  let lastTime = -1;
  let lastRandom = new Uint8Array(10);
  for (let i = 0; i < opts.count; i++) {
    const t = opts.time ?? now();
    if (opts.monotonic && t <= lastTime) {
      if (!increment(lastRandom)) throw new RangeError('ULID random part overflowed within one millisecond');
      out.push(encodeTime(lastTime) + encodeRandom(lastRandom));
      continue;
    }
    lastTime = t;
    lastRandom = random(10).slice();
    out.push(encodeTime(t) + encodeRandom(lastRandom));
  }
  return out;
}

export interface DecodedUlid {
  ms: number;
  randomHex: string;
  uuid: string;
  canonical: string;
}

/** Decode a ULID string; returns its parts or an error sentence. */
export function decodeUlid(input: string): DecodedUlid | string {
  const s = input.trim().toUpperCase();
  if (!s) return 'Paste a ULID to decode it.';
  if (s.length !== 26) return `A ULID is exactly 26 characters; this is ${s.length}.`;
  const bad = [...s].find((c) => !CROCKFORD.includes(c));
  if (bad !== undefined) {
    return /[ILOU]/.test(bad)
      ? `ULIDs never contain the letter ${bad}. If this was copied by hand, I and L are probably 1, and O is probably 0.`
      : `"${bad}" is not a Crockford Base32 character (0-9 and A-Z without I, L, O and U).`;
  }
  if (CROCKFORD.indexOf(s[0]!) > 7) return 'The first character must be 0 to 7; anything higher overflows the 48-bit timestamp.';
  // 26 chars x 5 bits = 130 bits; the top 2 are zero, the rest are the 128-bit value.
  let value = 0n;
  for (const c of s) value = (value << 5n) | BigInt(CROCKFORD.indexOf(c));
  const hex = value.toString(16).padStart(32, '0');
  const ms = Number(value >> 80n);
  const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { ms, randomHex: hex.slice(12), uuid, canonical: s };
}

// ------------------------------------------------------------- NanoID

export const ALPHABETS: Record<string, string> = {
  default: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-',
  alnum: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  lower: '0123456789abcdefghijklmnopqrstuvwxyz',
  hex: '0123456789abcdef',
  numbers: '0123456789',
  nolookalikes: '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz',
};

/** Split an alphabet into symbols (code points) and check it; returns symbols or an error sentence. */
export function parseAlphabet(text: string): string[] | string {
  const symbols = Array.from(text);
  if (symbols.length < 2) return 'The alphabet needs at least 2 different characters.';
  if (symbols.length > 256) return 'Use an alphabet of 256 characters or fewer.';
  const seen = new Set<string>();
  for (const c of symbols) {
    if (seen.has(c)) return `"${c === ' ' ? 'space' : c}" appears twice. Each character must appear once, or it would come up more often than the rest.`;
    seen.add(c);
  }
  return symbols;
}

/**
 * NanoIDs from an alphabet of up to 256 symbols. Each random byte is masked
 * to the smallest power of two covering the alphabet and rejected if it lands
 * past the end, exactly as the nanoid library does.
 */
export function makeNanoids(symbols: string[], length: number, count: number, random: RandomSource = randomBytes): string[] {
  const a = symbols.length;
  const mask = (2 << (31 - Math.clz32((a - 1) | 1))) - 1;
  const needed = length * count;
  // Expected bytes per symbol is (mask + 1) / a; request a little extra per refill.
  const step = Math.max(64, Math.ceil((1.6 * (mask + 1) * needed) / a));
  // Symbol indices for the ID being built; turned into a string once per ID
  // (repeated string += on 256,000 symbols caused long garbage-collection pauses).
  const picks = new Uint16Array(length);
  // Fast path when every symbol is one UTF-16 unit (true unless the alphabet has emoji).
  const units = symbols.every((s) => s.length === 1) ? Uint16Array.from(symbols, (s) => s.charCodeAt(0)) : null;
  const chars = new Uint16Array(length);
  const out: string[] = [];
  let k = 0;
  let buf = random(Math.min(step, 65536));
  let at = 0;
  while (out.length < count) {
    if (at >= buf.length) {
      buf = random(Math.min(step, 65536));
      at = 0;
    }
    const v = buf[at++]! & mask;
    if (v >= a) continue;
    picks[k++] = v;
    if (k === length) {
      if (units) {
        for (let i = 0; i < length; i++) chars[i] = units[picks[i]!]!;
        out.push(String.fromCharCode.apply(null, chars as unknown as number[]));
      } else {
        let id = '';
        for (let i = 0; i < length; i++) id += symbols[picks[i]!];
        out.push(id);
      }
      k = 0;
    }
  }
  return out;
}

export interface CollisionStats {
  bits: number;
  /** log10 of the number of IDs for a 1% chance of at least one collision. */
  log10N: number;
}

/**
 * Birthday bound for a 1% collision chance among IDs drawn uniformly from
 * size^length possibilities. Exact product for small spaces, otherwise
 * n = sqrt(2 * H * ln(1 / 0.99)), the approximation Nano ID's calculator uses.
 */
export function collisionStats(size: number, length: number): CollisionStats {
  const bits = length * Math.log2(size);
  const H = Math.pow(size, length);
  if (H <= 1e7) {
    let p = 1;
    let n = 1;
    while (1 - p < 0.01 && n < H) {
      p *= 1 - n / H;
      n++;
    }
    return { bits, log10N: Math.log10(n) };
  }
  // log10 of sqrt(2 * H * 0.01005)
  const log10N = 0.5 * (Math.log10(2) + length * Math.log10(size) + Math.log10(-Math.log(0.99)));
  return { bits, log10N };
}

const BIG_WORDS: [number, string][] = [
  [33, 'decillion'],
  [30, 'nonillion'],
  [27, 'octillion'],
  [24, 'septillion'],
  [21, 'sextillion'],
  [18, 'quintillion'],
  [15, 'quadrillion'],
  [12, 'trillion'],
  [9, 'billion'],
  [6, 'million'],
];

/** "1.3 quintillion", "149 billion", "14,200" or "4.7 × 10^40" from a log10 value. */
export function formatLog10(log10: number): string {
  if (log10 < 6) return Math.round(10 ** log10).toLocaleString('en-AU');
  for (const [exp, word] of BIG_WORDS) {
    if (log10 >= exp && log10 < exp + 3) {
      const m = 10 ** (log10 - exp);
      return `${m >= 100 ? Math.round(m) : +m.toPrecision(2)} ${word}`;
    }
  }
  const e = Math.floor(log10);
  return `${(10 ** (log10 - e)).toFixed(1)} × 10^${e}`;
}

/** Human duration for a count of IDs at a rate per hour, from log10 of the count. */
export function formatDuration(log10N: number, perHour: number): string {
  const log10Hours = log10N - Math.log10(perHour);
  const hours = 10 ** log10Hours;
  if (log10Hours < Math.log10(1 / 60)) return 'under a minute';
  if (hours < 1) return `about ${Math.round(hours * 60)} minutes`;
  if (hours < 48) return `about ${Math.round(hours)} hours`;
  const days = hours / 24;
  if (days < 730) return `about ${Math.round(days)} days`;
  const log10Years = log10Hours - Math.log10(24 * 365.25);
  return `about ${formatLog10(log10Years)} years`;
}

// ------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="ulid-generator"]');

if (root) {
  const tabUlid = $<HTMLButtonElement>('#nid-tab-ulid', root)!;
  const tabNano = $<HTMLButtonElement>('#nid-tab-nano', root)!;
  const panelUlid = $('#nid-panel-ulid', root)!;
  const panelNano = $('#nid-panel-nano', root)!;

  const uCount = $<HTMLInputElement>('#nid-u-count', root)!;
  const uMono = $<HTMLInputElement>('#nid-u-mono', root)!;
  const uLower = $<HTMLInputElement>('#nid-u-lower', root)!;
  const uTimeMode = $<HTMLSelectElement>('#nid-u-timemode', root)!;
  const uTime = $<HTMLInputElement>('#nid-u-time', root)!;
  const uTimeField = $('#nid-u-time-field', root)!;
  const uError = $('#nid-u-error', root)!;
  const uGen = $<HTMLButtonElement>('#nid-u-generate', root)!;
  const uOut = $<HTMLTextAreaElement>('#nid-u-out', root)!;
  const uDl = $<HTMLButtonElement>('#nid-u-download', root)!;
  const uStatus = $('#nid-u-status', root)!;

  const dIn = $<HTMLInputElement>('#nid-d-in', root)!;
  const dError = $('#nid-d-error', root)!;
  const dIso = $('#nid-d-iso', root)!;
  const dLocal = $('#nid-d-local', root)!;
  const dMs = $('#nid-d-ms', root)!;
  const dRand = $('#nid-d-rand', root)!;
  const dUuid = $('#nid-d-uuid', root)!;

  const nPreset = $<HTMLSelectElement>('#nid-n-preset', root)!;
  const nAlpha = $<HTMLInputElement>('#nid-n-alphabet', root)!;
  const nLen = $<HTMLInputElement>('#nid-n-length', root)!;
  const nCount = $<HTMLInputElement>('#nid-n-count', root)!;
  const nError = $('#nid-n-error', root)!;
  const nGen = $<HTMLButtonElement>('#nid-n-generate', root)!;
  const nOut = $<HTMLTextAreaElement>('#nid-n-out', root)!;
  const nDl = $<HTMLButtonElement>('#nid-n-download', root)!;
  const nStatus = $('#nid-n-status', root)!;
  const nBits = $('#nid-n-bits', root)!;
  const nN = $('#nid-n-n', root)!;
  const nRate = $<HTMLInputElement>('#nid-n-rate', root)!;
  const nTime = $('#nid-n-time', root)!;

  const DASH = '–';

  function readCount(el: HTMLInputElement): number | null {
    const n = Number(el.value);
    return Number.isInteger(n) && n >= 1 && n <= MAX_COUNT ? n : null;
  }

  // ---------- Tabs ----------

  function setMode(next: 'ulid' | 'nano'): void {
    const u = next === 'ulid';
    tabUlid.classList.toggle('btn-primary', u);
    tabUlid.setAttribute('aria-pressed', String(u));
    tabNano.classList.toggle('btn-primary', !u);
    tabNano.setAttribute('aria-pressed', String(!u));
    panelUlid.hidden = !u;
    panelNano.hidden = u;
  }
  tabUlid.addEventListener('click', () => setMode('ulid'));
  tabNano.addEventListener('click', () => setMode('nano'));

  // ---------- ULID ----------

  let decodeFollows = true; // the decoder shows the first generated ULID until the user types

  function localInputValue(ms: number): string {
    const d = new Date(ms);
    const pad = (n: number, w = 2) => String(n).padStart(w, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
  }

  function generateUlids(): void {
    uError.textContent = '';
    const count = readCount(uCount);
    if (count === null) {
      uError.textContent = `Choose how many from 1 to ${MAX_COUNT.toLocaleString('en-AU')}.`;
      return;
    }
    let time: number | undefined;
    if (uTimeMode.value === 'custom') {
      time = uTime.value ? new Date(uTime.value).getTime() : NaN;
      if (!Number.isFinite(time) || time < 0 || time > MAX_TIME) {
        uError.textContent = 'Enter a valid date and time after 1 January 1970.';
        return;
      }
    }
    const ids = makeUlids({ count, monotonic: uMono.checked, time });
    const shown = uLower.checked ? ids.map((x) => x.toLowerCase()) : ids;
    uOut.value = shown.join('\n');
    uOut.rows = Math.min(10, Math.max(3, count));
    uDl.disabled = false;
    uStatus.textContent = `${count.toLocaleString('en-AU')} ULID${count === 1 ? '' : 's'}${uMono.checked && count > 1 ? ', monotonic, so they sort in the order they were made' : ''}.`;
    if (decodeFollows) {
      dIn.value = shown[0]!;
      decode();
    }
  }

  function decode(): void {
    const r = decodeUlid(dIn.value);
    const cells = [dIso, dLocal, dMs, dRand, dUuid];
    if (typeof r === 'string') {
      dError.textContent = dIn.value.trim() ? r : '';
      for (const c of cells) c.textContent = DASH;
      return;
    }
    dError.textContent = '';
    const date = new Date(r.ms);
    dIso.textContent = date.toISOString();
    dLocal.textContent = date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
    dMs.textContent = String(r.ms);
    dRand.textContent = r.randomHex;
    dUuid.textContent = r.uuid;
  }

  uTimeMode.addEventListener('change', () => {
    const custom = uTimeMode.value === 'custom';
    uTimeField.hidden = !custom;
    if (custom && !uTime.value) uTime.value = localInputValue(Date.now());
    generateUlids();
  });
  onInput(uTime, generateUlids, 200);
  onInput(uCount, generateUlids, 150);
  uMono.addEventListener('change', generateUlids);
  uLower.addEventListener('change', generateUlids);
  uGen.addEventListener('click', generateUlids);
  uDl.addEventListener('click', () => {
    if (uOut.value) downloadText(`${uOut.value}\n`, 'ulids.txt');
  });
  dIn.addEventListener('input', () => {
    decodeFollows = dIn.value.trim() === '';
    decode();
  });

  // ---------- NanoID ----------

  function syncAlphabetField(): void {
    const preset = ALPHABETS[nPreset.value];
    if (preset) nAlpha.value = preset;
    nAlpha.readOnly = nPreset.value !== 'custom';
  }

  let nanoRun = 0;
  const CHUNK_SYMBOLS = 40_000; // per task, so a 1,000 x 256 batch never blocks input for long

  async function generateNano(): Promise<void> {
    const run = ++nanoRun;
    nError.textContent = '';
    const symbols = parseAlphabet(nAlpha.value);
    const length = Number(nLen.value);
    const count = readCount(nCount);
    let problem: string | null = null;
    if (typeof symbols === 'string') problem = symbols;
    else if (!Number.isInteger(length) || length < 2 || length > 256) problem = 'Length must be a whole number from 2 to 256.';
    else if (count === null) problem = `Choose how many from 1 to ${MAX_COUNT.toLocaleString('en-AU')}.`;
    if (problem || typeof symbols === 'string') {
      nError.textContent = problem ?? '';
      nBits.textContent = DASH;
      nN.textContent = DASH;
      nTime.textContent = DASH;
      return;
    }
    const perChunk = Math.max(1, Math.floor(CHUNK_SYMBOLS / length));
    const ids: string[] = [];
    while (ids.length < count!) {
      ids.push(...makeNanoids(symbols, length, Math.min(perChunk, count! - ids.length)));
      if (ids.length < count!) {
        await new Promise((r) => setTimeout(r, 0));
        if (run !== nanoRun) return; // superseded by newer input
      }
    }
    nOut.value = ids.join('\n');
    nOut.rows = Math.min(10, Math.max(3, count!));
    nDl.disabled = false;
    nStatus.textContent = `${count!.toLocaleString('en-AU')} ID${count === 1 ? '' : 's'} of ${length} characters from a ${symbols.length}-character alphabet.`;
    updateCollision(symbols.length, length);
  }

  function updateCollision(size: number, length: number): void {
    const s = collisionStats(size, length);
    nBits.textContent = s.bits.toFixed(s.bits < 100 ? 1 : 0);
    nN.textContent = formatLog10(s.log10N);
    const rate = Number(nRate.value);
    nTime.textContent = Number.isFinite(rate) && rate > 0 ? formatDuration(s.log10N, rate) : DASH;
  }

  nPreset.addEventListener('change', () => {
    syncAlphabetField();
    if (nPreset.value === 'custom') nAlpha.focus();
    void generateNano();
  });
  onInput(nAlpha, () => void generateNano(), 150);
  onInput(nLen, () => void generateNano(), 150);
  onInput(nCount, () => void generateNano(), 150);
  onInput(nRate, () => {
    const symbols = parseAlphabet(nAlpha.value);
    const length = Number(nLen.value);
    if (typeof symbols !== 'string' && Number.isInteger(length) && length >= 2 && length <= 256) updateCollision(symbols.length, length);
  }, 100);
  nGen.addEventListener('click', () => void generateNano());
  nDl.addEventListener('click', () => {
    if (nOut.value) downloadText(`${nOut.value}\n`, 'nanoids.txt');
  });

  // ---------- Init ----------

  syncAlphabetField();
  uGen.disabled = false;
  nGen.disabled = false;
  generateUlids();
  void generateNano();
}
