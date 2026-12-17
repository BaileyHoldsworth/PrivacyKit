/**
 * Base32 (RFC 4648 and base32hex), Base58 (Bitcoin alphabet, plus
 * Base58Check) and Base85 (Adobe Ascii85 and ZeroMQ Z85) codecs.
 * Pure functions over Uint8Array; every decoder throws CodecError with a
 * message fit to show the user as-is.
 */

export class CodecError extends Error {}

export const B32_STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const B32_HEX = '0123456789ABCDEFGHIJKLMNOPQRSTUV';
export const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const Z85 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#';

/** Human position for error messages: 1-based, counted on the raw input. */
function at(raw: string, index: number): string {
  const before = raw.slice(0, index);
  const line = (before.match(/\n/g)?.length ?? 0) + 1;
  if (line === 1) return `position ${index + 1}`;
  return `line ${line}, character ${index - before.lastIndexOf('\n')}`;
}

function isWs(ch: string): boolean {
  return ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t' || ch === '\f' || ch === '\v';
}

function shown(ch: string): string {
  if (ch === ' ') return 'a space';
  const cp = ch.codePointAt(0)!;
  if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) return `control character U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
  return `“${ch}”`;
}

// ---------- Base32 ----------

export function base32Encode(bytes: Uint8Array, alphabet: string, pad: boolean): string {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += alphabet[(buffer << (5 - bits)) & 31];
  if (pad) while (out.length % 8 !== 0) out += '=';
  return out;
}

export function base32Decode(raw: string, alphabet: string, label: string): Uint8Array {
  const lookup = new Map<string, number>();
  for (let i = 0; i < alphabet.length; i++) {
    lookup.set(alphabet[i]!, i);
    lookup.set(alphabet[i]!.toLowerCase(), i);
  }
  let firstPad = -1;
  let count = 0;
  let buffer = 0;
  let bits = 0;
  const out: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (isWs(ch)) continue;
    if (ch === '=') {
      if (firstPad === -1) firstPad = i;
      continue;
    }
    const v = lookup.get(ch);
    if (v === undefined) {
      const hint =
        label === 'Base32' && /[0189]/.test(ch)
          ? ' Standard Base32 uses only A to Z and 2 to 7, so 0, 1, 8 and 9 never appear; if the value came from a base32hex system, switch the scheme.'
          : label === 'base32hex' && /[W-Zw-z]/.test(ch)
            ? ' base32hex stops at V; letters W to Z suggest standard Base32.'
            : '';
      throw new CodecError(`${shown(ch)} at ${at(raw, i)} is not in the ${label} alphabet.${hint}`);
    }
    if (firstPad !== -1) throw new CodecError(`Padding “=” at ${at(raw, firstPad)} is followed by more data; “=” may only appear at the end.`);
    count++;
    buffer = ((buffer << 5) | v) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const rem = count % 8;
  if (rem === 1 || rem === 3 || rem === 6) {
    throw new CodecError(
      `${count} ${label} characters (ignoring padding and spaces) cannot be a complete value: a final group of ${rem} leaves bits that make no whole byte. A character is probably missing or extra.`
    );
  }
  return Uint8Array.from(out);
}

// ---------- Base58 ----------

export const BASE58_MAX_BYTES = 1024;

export function base58Encode(bytes: Uint8Array): string {
  if (bytes.length > BASE58_MAX_BYTES) {
    throw new CodecError(
      `Base58 is built for short values such as addresses and keys, and its arithmetic slows down with the square of the length. This page caps it at ${BASE58_MAX_BYTES.toLocaleString()} bytes; your input is ${bytes.length.toLocaleString()}.`
    );
  }
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  // Little-endian base-58 digits of the big number the bytes spell.
  const digits: number[] = [];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i]!;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! * 256;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let out = '1'.repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]!];
  return out;
}

export function base58Decode(raw: string): Uint8Array {
  const chars: { ch: string; i: number }[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (isWs(ch)) continue;
    chars.push({ ch, i });
  }
  if (chars.length > Math.ceil(BASE58_MAX_BYTES * 1.37)) {
    throw new CodecError(`Base58 input is capped at about ${Math.ceil(BASE58_MAX_BYTES * 1.37).toLocaleString()} characters on this page; yours has ${chars.length.toLocaleString()}.`);
  }
  let zeros = 0;
  while (zeros < chars.length && chars[zeros]!.ch === '1') zeros++;
  const bytes: number[] = []; // little-endian base 256
  for (let k = zeros; k < chars.length; k++) {
    const { ch, i } = chars[k]!;
    const v = B58.indexOf(ch);
    if (v === -1) {
      const hint = /[0OIl]/.test(ch) ? ' Base58 leaves out 0, O, I and l because they are easy to confuse.' : '';
      throw new CodecError(`${shown(ch)} at ${at(raw, i)} is not in the Base58 alphabet.${hint}`);
    }
    let carry = v;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j]! * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(zeros + bytes.length);
  for (let j = 0; j < bytes.length; j++) out[zeros + bytes.length - 1 - j] = bytes[j]!;
  return out;
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
}

/** First 4 bytes of SHA-256(SHA-256(payload)). */
export async function base58Checksum(payload: Uint8Array): Promise<Uint8Array> {
  return (await sha256(await sha256(payload))).slice(0, 4);
}

export async function base58CheckEncode(payload: Uint8Array): Promise<string> {
  const sum = await base58Checksum(payload);
  const full = new Uint8Array(payload.length + 4);
  full.set(payload);
  full.set(sum, payload.length);
  return base58Encode(full);
}

export interface CheckResult {
  payload: Uint8Array;
  stored: Uint8Array;
  computed: Uint8Array;
  valid: boolean;
}

export async function base58CheckDecode(raw: string): Promise<CheckResult> {
  const all = base58Decode(raw);
  if (all.length < 5) {
    throw new CodecError(`Base58Check needs at least 5 bytes (a version byte and a 4-byte checksum); this decodes to ${all.length}.`);
  }
  const payload = all.slice(0, all.length - 4);
  const stored = all.slice(all.length - 4);
  const computed = await base58Checksum(payload);
  const valid = stored.every((b, i) => b === computed[i]);
  return { payload, stored, computed, valid };
}

/** Common Bitcoin version bytes, for the summary line. */
export const VERSION_BYTES: Record<number, string> = {
  0x00: 'Bitcoin address (P2PKH)',
  0x05: 'Bitcoin script address (P2SH)',
  0x80: 'Bitcoin private key (WIF)',
  0x6f: 'Bitcoin testnet address (P2PKH)',
  0xc4: 'Bitcoin testnet script address (P2SH)',
  0xef: 'Bitcoin testnet private key (WIF)',
  0x30: 'Litecoin address (P2PKH)',
  0x1e: 'Dogecoin address (P2PKH)',
};

// ---------- Ascii85 (Adobe) ----------

export function ascii85Encode(bytes: Uint8Array, delimiters: boolean): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    const n = Math.min(4, bytes.length - i);
    let v = 0;
    for (let k = 0; k < 4; k++) v = v * 256 + (k < n ? bytes[i + k]! : 0);
    if (n === 4 && v === 0) {
      out += 'z';
      continue;
    }
    const group = new Array<string>(5);
    for (let k = 4; k >= 0; k--) {
      group[k] = String.fromCharCode(33 + (v % 85));
      v = Math.floor(v / 85);
    }
    out += group.slice(0, n + 1).join('');
  }
  return delimiters ? `<~${out}~>` : out;
}

export function ascii85Decode(raw: string): Uint8Array {
  let text = raw;
  let offset = 0;
  const trimmed = text.trim();
  if (trimmed.startsWith('<~')) {
    offset = text.indexOf('<~') + 2;
    text = text.slice(offset);
  }
  const end = text.indexOf('~>');
  if (end !== -1) {
    const after = text.slice(end + 2);
    if (after.trim()) throw new CodecError(`Text after the closing “~>” at ${at(raw, offset + end)}; nothing may follow it.`);
    text = text.slice(0, end);
  }
  const out: number[] = [];
  let group: number[] = [];
  let groupStart = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (isWs(ch)) continue;
    const c = ch.charCodeAt(0);
    if (ch === 'z') {
      if (group.length) throw new CodecError(`“z” at ${at(raw, offset + i)} sits inside a 5-character group; it may only stand in for a whole group of four zero bytes.`);
      out.push(0, 0, 0, 0);
      continue;
    }
    if (c < 33 || c > 117) {
      throw new CodecError(`${shown(ch)} at ${at(raw, offset + i)} is outside the Ascii85 range “!” to “u” (plus “z”).`);
    }
    if (!group.length) groupStart = i;
    group.push(c - 33);
    if (group.length === 5) {
      pushGroup(group, 4, raw, offset + groupStart, out);
      group = [];
    }
  }
  if (group.length === 1) throw new CodecError('The last group has a single character, which cannot encode a byte; at least two are needed. A character is probably missing.');
  if (group.length) {
    const n = group.length - 1;
    while (group.length < 5) group.push(84); // pad with “u”
    pushGroup(group, n, raw, offset + groupStart, out);
  }
  return Uint8Array.from(out);
}

function pushGroup(group: number[], n: number, raw: string, start: number, out: number[]): void {
  let v = 0;
  for (const d of group) v = v * 85 + d;
  if (v > 0xffffffff) throw new CodecError(`The group starting at ${at(raw, start)} is larger than 4 bytes can hold (the largest valid group is “s8W-!”).`);
  const b = [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
  for (let k = 0; k < n; k++) out.push(b[k]!);
}

// ---------- Z85 (ZeroMQ RFC 32) ----------

export function z85Encode(bytes: Uint8Array): string {
  if (bytes.length % 4 !== 0) {
    const need = 4 - (bytes.length % 4);
    throw new CodecError(
      `Z85 only encodes whole 4-byte blocks, and your input is ${bytes.length} ${bytes.length === 1 ? 'byte' : 'bytes'}. Add ${need} more (or pad with zero bytes yourself), or switch to Ascii85, which handles a partial last block.`
    );
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    let v = ((bytes[i]! << 24) >>> 0) + (bytes[i + 1]! << 16) + (bytes[i + 2]! << 8) + bytes[i + 3]!;
    const group = new Array<string>(5);
    for (let k = 4; k >= 0; k--) {
      group[k] = Z85[v % 85]!;
      v = Math.floor(v / 85);
    }
    out += group.join('');
  }
  return out;
}

export function z85Decode(raw: string): Uint8Array {
  const chars: { ch: string; i: number }[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (isWs(ch)) continue;
    chars.push({ ch, i });
  }
  if (chars.length % 5 !== 0) {
    throw new CodecError(`Z85 comes in groups of 5 characters, so ${chars.length} (ignoring spaces) cannot be complete. A character is probably missing or extra.`);
  }
  const out = new Uint8Array((chars.length / 5) * 4);
  for (let g = 0; g < chars.length; g += 5) {
    let v = 0;
    for (let k = 0; k < 5; k++) {
      const { ch, i } = chars[g + k]!;
      const d = Z85.indexOf(ch);
      if (d === -1) throw new CodecError(`${shown(ch)} at ${at(raw, i)} is not in the Z85 alphabet.`);
      v = v * 85 + d;
    }
    if (v > 0xffffffff) throw new CodecError(`The group starting at ${at(raw, chars[g]!.i)} is larger than 4 bytes can hold.`);
    const o = (g / 5) * 4;
    out[o] = (v >>> 24) & 0xff;
    out[o + 1] = (v >>> 16) & 0xff;
    out[o + 2] = (v >>> 8) & 0xff;
    out[o + 3] = v & 0xff;
  }
  return out;
}

// ---------- Hex input ----------

/** Lenient hex: spaces, colons, commas and 0x prefixes are ignored. */
export function parseHex(raw: string): Uint8Array {
  const cleaned = raw.replace(/0x/gi, '').replace(/[\s:,]/g, '');
  const bad = cleaned.match(/[^0-9a-fA-F]/);
  if (bad) {
    const idx = raw.indexOf(bad[0]);
    throw new CodecError(`${shown(bad[0])} at ${at(raw, idx)} is not a hex digit. Hex input takes 0 to 9 and A to F, two digits per byte.`);
  }
  if (cleaned.length % 2 !== 0) {
    throw new CodecError(`Hex input has ${cleaned.length} digits, an odd number; every byte needs exactly two. Add a leading 0 to the first byte if it was dropped.`);
  }
  const out = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function toHex(bytes: Uint8Array, spaced = true): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    if (spaced && i) out += ' ';
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}
