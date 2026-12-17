/*
 * Apache's APR1 password hash ($apr1$), as in apr_md5_encode() from
 * apr-util. It is Poul-Henning Kamp's 1994 md5crypt with "$apr1$" as the
 * magic string: 1,000 rounds of MD5 over the password and an 8-character
 * salt, written in crypt's own Base64 alphabet. Kept for compatibility only.
 */

export const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** The subset of a hash-wasm MD5 hasher this needs (init, update, digest as bytes). */
export interface Md5Hasher {
  init(): unknown;
  update(data: Uint8Array): unknown;
  digest(outputType: 'binary'): Uint8Array;
}

function cat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function md5(h: Md5Hasher, ...parts: Uint8Array[]): Uint8Array {
  h.init();
  for (const p of parts) h.update(p);
  return h.digest('binary');
}

function to64(v: number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += ITOA64[v & 0x3f];
    v >>>= 6;
  }
  return s;
}

/** md5crypt with a given magic ("$apr1$" for Apache, "$1$" for the original). */
export function md5crypt(password: Uint8Array, saltText: string, h: Md5Hasher, magic = '$apr1$'): string {
  const enc = new TextEncoder();
  // The salt stops at the first '$' and is at most 8 characters.
  const salt = enc.encode(saltText.split('$')[0]!.slice(0, 8));
  const pw = password;

  // Alternate sum: MD5(password, salt, password)
  const alt = md5(h, pw, salt, pw);

  // Main context: password, magic, salt, then the alternate sum repeated to the password's length.
  const parts: Uint8Array[] = [pw, enc.encode(magic), salt];
  for (let pl = pw.length; pl > 0; pl -= 16) parts.push(alt.subarray(0, Math.min(pl, 16)));
  // Then, for each bit of the password length, a zero byte (bit set) or the first password byte.
  for (let i = pw.length; i; i >>>= 1) parts.push(i & 1 ? new Uint8Array(1) : pw.subarray(0, 1));
  let fin = md5(h, cat(...parts));

  // 1,000 rounds that mix in the password and salt in a fixed pattern.
  for (let i = 0; i < 1000; i++) {
    const r: Uint8Array[] = [];
    r.push(i & 1 ? pw : fin);
    if (i % 3) r.push(salt);
    if (i % 7) r.push(pw);
    r.push(i & 1 ? fin : pw);
    fin = md5(h, cat(...r));
  }

  const f = fin;
  const out =
    to64((f[0]! << 16) | (f[6]! << 8) | f[12]!, 4) +
    to64((f[1]! << 16) | (f[7]! << 8) | f[13]!, 4) +
    to64((f[2]! << 16) | (f[8]! << 8) | f[14]!, 4) +
    to64((f[3]! << 16) | (f[9]! << 8) | f[15]!, 4) +
    to64((f[4]! << 16) | (f[10]! << 8) | f[5]!, 4) +
    to64(f[11]!, 2);
  return `${magic}${new TextDecoder().decode(salt)}$${out}`;
}
