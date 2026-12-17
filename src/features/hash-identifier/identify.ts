/*
 * Hash identification rules. Pure functions, no DOM: given one line of text,
 * return ranked candidate algorithms with the reason each one fits.
 *
 * Prefixed formats ($2b$, $argon2id$, pbkdf2_sha256$ ...) identify themselves,
 * so they come back as "certain". Bare hex or Base64 digests carry no marker:
 * only their length narrows the field, and candidates of the same length are
 * ordered by how often each turns up in practice.
 */

export type Confidence = 'certain' | 'likely' | 'possible';

/** How a candidate can be confirmed against a known plaintext (see client.ts). */
export type Check =
  | { kind: 'digest'; alg: DigestAlg; encoding: 'hex' | 'base64'; value: string }
  | { kind: 'salted'; alg: 'md5' | 'sha1' | 'sha256'; order: 'pass-salt' | 'salt-pass'; salt: string; value: string; encoding: 'hex' }
  | { kind: 'mysql41'; value: string }
  | { kind: 'mysql323'; value: string }
  | { kind: 'ldap'; alg: 'sha1' | 'sha256' | 'sha512' | 'md5'; salted: boolean; value: string }
  | { kind: 'pbkdf2'; hash: 'SHA-1' | 'SHA-256' | 'SHA-512'; iterations: number; salt: Uint8Array; expected: Uint8Array }
  | { kind: 'bcrypt'; value: string };

export type DigestAlg =
  | 'md5' | 'md4' | 'ntlm' | 'sha1' | 'sha224' | 'sha256' | 'sha384' | 'sha512'
  | 'sha3-224' | 'sha3-256' | 'sha3-384' | 'sha3-512'
  | 'keccak-224' | 'keccak-256' | 'keccak-384' | 'keccak-512'
  | 'ripemd160' | 'whirlpool' | 'blake2b-512' | 'blake2s-256' | 'blake3' | 'crc32' | 'crc64';

export interface Candidate {
  name: string;
  confidence: Confidence;
  score: number;
  why: string;
  hashcat?: number;
  check?: Check;
}

export interface Analysis {
  line: number;
  input: string;
  /** The part of the line that was analysed (after stripping user: or 0x). */
  hash: string;
  note?: string;
  known?: string;
  notHash?: string;
  candidates: Candidate[];
}

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const CRYPT64 = '[./0-9A-Za-z]';
const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const fmt = (n: number) => n.toLocaleString('en-AU');

function b64decode(s: string): Uint8Array | null {
  try {
    const clean = s.replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    const bin = atob(padded);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** passlib's "adapted Base64": '.' instead of '+', no padding. */
function ab64decode(s: string): Uint8Array | null {
  return b64decode(s.replace(/\./g, '+'));
}

// ------------------------------------------------------------- Known values

/** Digests of the empty string, which turn up whenever a form submits nothing. */
export const KNOWN: Record<string, string> = {
  d41d8cd98f00b204e9800998ecf8427e: 'MD5 of an empty string',
  da39a3ee5e6b4b0d3255bfef95601890afd80709: 'SHA-1 of an empty string',
  d14a028c2a3a2bc9476102bb288234c415a2b01f828ea62ac5b3e42f: 'SHA-224 of an empty string',
  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855: 'SHA-256 of an empty string',
  '38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b': 'SHA-384 of an empty string',
  cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e: 'SHA-512 of an empty string',
  a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a: 'SHA3-256 of an empty string',
  '31d6cfe0d16ae931b73c59d7e0c089c0': 'NTLM (and MD4) of an empty password',
  aad3b435b51404eeaad3b435b51404ee: 'the LM hash of an empty password; Windows stores it when LM hashing is turned off',
};

// ------------------------------------------------------------- Bare digests

interface DigestSpec {
  name: string;
  score: number;
  hashcat?: number;
  alg?: DigestAlg;
  note?: string;
}

/** Candidates per hex length, most common first. */
const HEX: Record<number, DigestSpec[]> = {
  8: [
    { name: 'CRC32', score: 60, alg: 'crc32', note: 'the checksum in ZIP, PNG and Ethernet frames' },
    { name: 'Adler-32', score: 30, note: 'the checksum inside zlib streams' },
    { name: 'FNV-1a (32-bit)', score: 20 },
  ],
  16: [
    { name: 'MySQL 3.x OLD_PASSWORD()', score: 55, hashcat: 200 },
    { name: 'CRC64', score: 40, alg: 'crc64' },
    { name: 'Half of an MD5 digest', score: 30, hashcat: 5100 },
    { name: 'xxHash64 or FNV-1a (64-bit)', score: 20 },
  ],
  32: [
    { name: 'MD5', score: 80, hashcat: 0, alg: 'md5', note: 'by far the most common 128-bit digest' },
    { name: 'NTLM', score: 60, hashcat: 1000, alg: 'ntlm', note: 'the Windows password hash: MD4 of the UTF-16LE password' },
    { name: 'MD4', score: 35, hashcat: 900, alg: 'md4' },
    { name: 'LM', score: 25, hashcat: 3000, note: 'the obsolete Windows LanMan hash, two 8-byte halves' },
    { name: 'RIPEMD-128, Tiger-128 or MD2', score: 10 },
  ],
  40: [
    { name: 'SHA-1', score: 80, hashcat: 100, alg: 'sha1', note: 'the most common 160-bit digest, also what Git uses' },
    { name: 'RIPEMD-160', score: 45, hashcat: 6000, alg: 'ripemd160', note: 'used inside Bitcoin addresses' },
    { name: 'MySQL 4.1+ PASSWORD() without its leading *', score: 35, hashcat: 300 },
    { name: 'HAS-160 or Tiger-160', score: 10 },
  ],
  48: [{ name: 'Tiger-192 or HAVAL-192', score: 40 }],
  56: [
    { name: 'SHA-224', score: 70, hashcat: 1300, alg: 'sha224' },
    { name: 'SHA3-224', score: 45, hashcat: 17300, alg: 'sha3-224' },
    { name: 'Keccak-224', score: 30, hashcat: 17700, alg: 'keccak-224' },
    { name: 'SHA-512/224', score: 15 },
  ],
  64: [
    { name: 'SHA-256', score: 85, hashcat: 1400, alg: 'sha256', note: 'the default modern digest' },
    { name: 'SHA3-256', score: 50, hashcat: 17400, alg: 'sha3-256' },
    { name: 'Keccak-256', score: 45, hashcat: 17800, alg: 'keccak-256', note: 'the hash Ethereum uses' },
    { name: 'BLAKE2s-256', score: 30, alg: 'blake2s-256' },
    { name: 'BLAKE3', score: 30, alg: 'blake3' },
    { name: 'SHA-512/256, RIPEMD-256 or GOST R 34.11', score: 15 },
  ],
  80: [{ name: 'RIPEMD-320', score: 40 }],
  96: [
    { name: 'SHA-384', score: 80, hashcat: 10800, alg: 'sha384' },
    { name: 'SHA3-384', score: 45, hashcat: 17500, alg: 'sha3-384' },
    { name: 'Keccak-384', score: 30, hashcat: 17900, alg: 'keccak-384' },
  ],
  128: [
    { name: 'SHA-512', score: 85, hashcat: 1700, alg: 'sha512' },
    { name: 'SHA3-512', score: 50, hashcat: 17600, alg: 'sha3-512' },
    { name: 'BLAKE2b-512', score: 40, alg: 'blake2b-512' },
    { name: 'Whirlpool', score: 35, hashcat: 6100, alg: 'whirlpool' },
    { name: 'Keccak-512', score: 30, hashcat: 18000, alg: 'keccak-512' },
    { name: 'Streebog-512', score: 10, hashcat: 11800 },
  ],
};

/** Base64 digests, keyed by decoded byte length. */
const B64LEN: Record<number, DigestSpec[]> = {
  16: [{ name: 'MD5', score: 50, alg: 'md5' }, { name: 'NTLM', score: 25, alg: 'ntlm' }],
  20: [{ name: 'SHA-1', score: 55, alg: 'sha1' }, { name: 'RIPEMD-160', score: 20, alg: 'ripemd160' }],
  28: [{ name: 'SHA-224', score: 45, alg: 'sha224' }],
  32: [{ name: 'SHA-256', score: 60, alg: 'sha256' }, { name: 'SHA3-256', score: 30, alg: 'sha3-256' }, { name: 'BLAKE2s-256 or BLAKE3', score: 15 }],
  48: [{ name: 'SHA-384', score: 50, alg: 'sha384' }, { name: 'SHA3-384', score: 20, alg: 'sha3-384' }],
  64: [{ name: 'SHA-512', score: 55, alg: 'sha512' }, { name: 'SHA3-512', score: 25, alg: 'sha3-512' }, { name: 'BLAKE2b-512', score: 20, alg: 'blake2b-512' }],
};

function hexCandidates(hex: string): Candidate[] {
  const specs = HEX[hex.length];
  if (!specs) return [];
  const bits = hex.length * 4;
  const top = specs[0]!.score;
  const upper = hex.length === 32 && /[A-F]/.test(hex) && !/[a-f]/.test(hex);
  return specs.map((s) => ({
    name: s.name,
    confidence: s.score === top ? 'likely' : 'possible',
    score: s.score,
    why: `${hex.length} hex characters is ${bits / 8} bytes (${bits} bits)${s.note ? `; ${s.note}` : ''}.${
      upper && s.name === 'NTLM' ? ' Uppercase hex like this is how Windows dumping tools usually print NTLM hashes.' : ''
    }`,
    hashcat: s.hashcat,
    check: s.alg ? { kind: 'digest', alg: s.alg, encoding: 'hex', value: hex.toLowerCase() } : undefined,
  }));
}

function base64Candidates(s: string, containsNonHex: boolean): Candidate[] {
  if (!B64.test(s) || s.length < 22) return [];
  const bytes = b64decode(s);
  if (!bytes) return [];
  const specs = B64LEN[bytes.length];
  if (!specs) return [];
  const penalty = containsNonHex ? 0 : 40; // an all-hex string is far more likely to be hex
  return specs.map((sp) => ({
    name: `${sp.name} (Base64-encoded)`,
    confidence: containsNonHex && sp === specs[0] ? 'likely' : 'possible',
    score: sp.score - penalty,
    why: `${s.length} Base64 characters decode to ${bytes.length} bytes, the size of a${/^[AEIOU]/.test(sp.name) ? 'n' : ''} ${sp.name} digest.`,
    check: sp.alg ? { kind: 'digest', alg: sp.alg, encoding: 'base64', value: s } : undefined,
  }));
}

// ------------------------------------------------------------- Prefixed formats

type Rule = (s: string) => Candidate[] | null;

const certain = (name: string, why: string, extra: Partial<Candidate> = {}): Candidate[] => [
  { name, confidence: 'certain', score: 100, why, ...extra },
];

const RULES: Rule[] = [
  // bcrypt and its variants
  (s) => {
    const m = /^\$(2[abxy]?)\$(\d{2})\$(.*)$/.exec(s);
    if (!m) return null;
    const cost = Number(m[2]);
    const variant: Record<string, string> = {
      '2': 'the original 1999 version',
      '2a': 'the long-standing default',
      '2b': 'the current OpenBSD version (2014)',
      '2y': "PHP's tag for a hash made after its 2011 bug fix",
      '2x': "PHP's tag for hashes made by the buggy pre-2011 code",
    };
    if (!new RegExp(`^${CRYPT64}{53}$`).test(m[3]!)) {
      return [{ name: 'bcrypt (damaged)', confidence: 'possible', score: 70, why: `It starts like bcrypt, but a bcrypt hash is exactly 60 characters and this one is ${s.length}. It may have been truncated, for example by a database column that is too short.` }];
    }
    return certain('bcrypt', `The $${m[1]}$ prefix marks bcrypt (${variant[m[1]!]}). Cost ${cost} means 2^${cost} = ${fmt(2 ** cost)} rounds of the Blowfish key schedule; the next 22 characters are the salt and the last 31 the hash.`, {
      hashcat: 3200,
      check: { kind: 'bcrypt', value: s },
    });
  },
  // Argon2 PHC strings, plus Django's argon2$ wrapper
  (s) => {
    const m = /^(argon2)?\$argon2(id|i|d)\$(?:v=(\d+)\$)?m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(s);
    if (!m) return null;
    const salt = b64decode(m[7]!);
    const tag = b64decode(m[8]!);
    const mem = Number(m[4]);
    return certain(`Argon2${m[2]}${m[1] ? ' (Django argon2$ format)' : ''}`, `A PHC-format Argon2${m[2]} string: version ${m[3] === '19' ? '1.3' : m[3] ? m[3] : '1.0'}, ${fmt(mem)} KiB of memory (${(mem / 1024).toFixed(mem % 1024 ? 1 : 0)} MiB), ${m[5]} iteration${m[5] === '1' ? '' : 's'}, ${m[6]} lane${m[6] === '1' ? '' : 's'}, a ${salt?.length ?? '?'}-byte salt and a ${tag?.length ?? '?'}-byte hash.`);
  },
  // SHA-crypt ($5$, $6$) with optional rounds
  (s) => {
    const m = /^\$([56])\$(?:rounds=(\d+)\$)?([^$]{0,16})\$([./0-9A-Za-z]+)$/.exec(s);
    if (!m) return null;
    const is512 = m[1] === '6';
    const want = is512 ? 86 : 43;
    if (m[4]!.length !== want) return null;
    const rounds = m[2] ? Number(m[2]) : 5000;
    return certain(is512 ? 'SHA-512 crypt (sha512crypt)' : 'SHA-256 crypt (sha256crypt)', `The $${m[1]}$ prefix marks Ulrich Drepper's SHA-${is512 ? 512 : 256}-based crypt, common in /etc/shadow. ${m[2] ? `It runs ${fmt(rounds)} rounds` : 'No rounds= field, so it uses the default 5,000 rounds'}, with the salt "${m[3]}".`, { hashcat: is512 ? 1800 : 7400 });
  },
  // MD5-crypt and Apache APR1
  (s) => {
    const m = /^\$(1|apr1)\$([^$]{0,8})\$([./0-9A-Za-z]{22})$/.exec(s);
    if (!m) return null;
    return m[1] === '1'
      ? certain('MD5 crypt (md5crypt)', `The $1$ prefix marks Poul-Henning Kamp's 1994 MD5-based crypt, with salt "${m[2]}" and 1,000 fixed rounds. Cisco IOS "type 5" passwords use the same format. It is fast to crack by modern standards.`, { hashcat: 500 })
      : certain('Apache APR1 (MD5)', `The $apr1$ prefix marks Apache's MD5 variant used in .htpasswd files: the same 1,000-round algorithm as md5crypt with a different magic string. Salt "${m[2]}".`, { hashcat: 1600 });
  },
  // yescrypt and gost-yescrypt
  (s) => {
    const m = /^\$(y|gy)\$([./0-9A-Za-z]+)\$([./0-9A-Za-z]*)\$([./0-9A-Za-z]{43})$/.exec(s);
    if (!m) return null;
    return m[1] === 'y'
      ? certain('yescrypt', 'The $y$ prefix marks yescrypt, the default /etc/shadow hash on Debian 11, Ubuntu 22.04, Fedora 35 and later. The field after the prefix encodes its cost parameters.')
      : certain('gost-yescrypt', 'The $gy$ prefix marks yescrypt combined with the Russian GOST R 34.11-2012 hash, offered by libxcrypt.');
  },
  // scrypt in crypt, PHC and hashcat forms
  (s) => {
    if (/^\$7\$[./0-9A-Za-z]{11,}\$[./0-9A-Za-z]{43}$/.test(s)) {
      return certain('scrypt (crypt $7$ format)', 'The $7$ prefix marks scrypt as stored by libxcrypt and libsodium; the characters after it encode N, r and p.');
    }
    let m = /^\$scrypt\$ln=(\d+),r=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(s);
    if (m) return certain('scrypt (PHC format)', `A PHC-format scrypt string as written by passlib: N = 2^${m[1]} = ${fmt(2 ** Number(m[1]))}, r = ${m[2]}, p = ${m[3]}.`);
    m = /^SCRYPT:(\d+):(\d+):(\d+):([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)$/.exec(s);
    if (m) return certain('scrypt (hashcat format)', `hashcat's scrypt line: N = ${fmt(Number(m[1]))}, r = ${m[2]}, p = ${m[3]}, then the Base64 salt and hash.`, { hashcat: 8900 });
    m = /^scrypt:(\d+):(\d+):(\d+)\$([^$]+)\$([0-9a-f]+)$/.exec(s);
    if (m) return certain('scrypt (Werkzeug format)', `Werkzeug's generate_password_hash output, its default since version 3.0: N = ${fmt(Number(m[1]))}, r = ${m[2]}, p = ${m[3]}, salt "${m[4]}".`);
    return null;
  },
  // Django formats
  (s) => {
    let m = /^pbkdf2_(sha256|sha1)\$(\d+)\$([^$]+)\$([A-Za-z0-9+/]+=*)$/.exec(s);
    if (m) {
      const expected = b64decode(m[4]!);
      const iterations = Number(m[2]);
      return certain(`Django PBKDF2-${m[1] === 'sha256' ? 'SHA256' : 'SHA1'}`, `Django's default password format: PBKDF2-HMAC-${m[1]!.toUpperCase()} with ${fmt(iterations)} iterations, salt "${m[3]}" and a Base64 key.`, {
        hashcat: m[1] === 'sha256' ? 10000 : undefined,
        check: expected ? { kind: 'pbkdf2', hash: m[1] === 'sha256' ? 'SHA-256' : 'SHA-1', iterations, salt: new TextEncoder().encode(m[3]!), expected } : undefined,
      });
    }
    m = /^bcrypt(_sha256)?\$(\$2[aby]\$\d{2}\$.{53})$/.exec(s);
    if (m) {
      return certain(`Django bcrypt${m[1] ? '_sha256' : ''}`, m[1] ? "Django's BCryptSHA256PasswordHasher: the password is hashed with SHA-256 first, then bcrypt, which avoids bcrypt's 72-byte limit." : "Django's BCryptPasswordHasher wrapping a standard bcrypt hash.");
    }
    m = /^(sha1|md5)\$([^$]*)\$([0-9a-f]+)$/.exec(s);
    if (m && m[3]!.length === (m[1] === 'sha1' ? 40 : 32)) {
      return certain(`Django salted ${m[1] === 'sha1' ? 'SHA-1' : 'MD5'} (legacy)`, `An old Django format: ${m[1]!.toUpperCase()} of the salt "${m[2]}" followed by the password. Django dropped it as a default long ago because it is fast to crack.`, {
        hashcat: m[1] === 'sha1' ? 124 : undefined,
        check: { kind: 'salted', alg: m[1] as 'sha1' | 'md5', order: 'salt-pass', salt: m[2]!, value: m[3]!, encoding: 'hex' },
      });
    }
    return null;
  },
  // Werkzeug PBKDF2
  (s) => {
    const m = /^pbkdf2:(sha1|sha256|sha512)(?::(\d+))?\$([^$]+)\$([0-9a-f]+)$/.exec(s);
    if (!m) return null;
    const iterations = m[2] ? Number(m[2]) : 0;
    const hex = m[4]!;
    const expected = hex.length % 2 === 0 ? Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16)) : null;
    return certain('Werkzeug PBKDF2', `Werkzeug's generate_password_hash format (Flask uses it): PBKDF2-HMAC-${m[1]!.toUpperCase()}${iterations ? ` with ${fmt(iterations)} iterations` : ' with no iteration count, so the default of the Werkzeug version that made it applies'}, salt "${m[3]}".`, {
      check: expected && iterations ? { kind: 'pbkdf2', hash: m[1] === 'sha1' ? 'SHA-1' : m[1] === 'sha256' ? 'SHA-256' : 'SHA-512', iterations, salt: new TextEncoder().encode(m[3]!), expected } : undefined,
    });
  },
  // Passlib PBKDF2 and the hashcat-style sha256:iterations:salt:hash
  (s) => {
    let m = /^\$pbkdf2(?:-(sha256|sha512))?\$(\d+)\$([./A-Za-z0-9]+)\$([./A-Za-z0-9]+)$/.exec(s);
    if (m) {
      const salt = ab64decode(m[3]!);
      const expected = ab64decode(m[4]!);
      const h = m[1] === 'sha512' ? 'SHA-512' : m[1] === 'sha256' ? 'SHA-256' : 'SHA-1';
      return certain(`PBKDF2-HMAC-${h.replace('-', '')} (passlib format)`, `Passlib's PBKDF2 string: ${fmt(Number(m[2]))} iterations, with salt and key in passlib's Base64 variant.`, {
        check: salt && expected ? { kind: 'pbkdf2', hash: h, iterations: Number(m[2]), salt, expected } : undefined,
      });
    }
    m = /^(md5|sha1|sha256|sha512):(\d+):([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)$/.exec(s);
    if (m) {
      const modes: Record<string, number> = { md5: 11900, sha1: 12000, sha256: 10900, sha512: 12100 };
      const salt = b64decode(m[3]!);
      const expected = b64decode(m[4]!);
      const h = m[1] === 'sha1' ? 'SHA-1' : m[1] === 'sha256' ? 'SHA-256' : m[1] === 'sha512' ? 'SHA-512' : null;
      return certain(`PBKDF2-HMAC-${m[1]!.toUpperCase()}`, `The colon-separated PBKDF2 layout hashcat and several frameworks use: ${fmt(Number(m[2]))} iterations, then the Base64 salt and derived key.`, {
        hashcat: modes[m[1]!],
        check: h && salt && expected ? { kind: 'pbkdf2', hash: h, iterations: Number(m[2]), salt, expected } : undefined,
      });
    }
    return null;
  },
  // phpass (WordPress, phpBB) and Drupal 7
  (s) => {
    let m = new RegExp(`^\\$([PH])\\$(${CRYPT64})(${CRYPT64}{8})(${CRYPT64}{22})$`).exec(s);
    if (m) {
      const log2 = ITOA64.indexOf(m[2]!);
      return certain('phpass (WordPress, phpBB)', `The $${m[1]}$ prefix marks the portable PHP password hash used by WordPress (before 6.8) and phpBB 3: iterated MD5, here 2^${log2} = ${fmt(2 ** log2)} rounds, with salt "${m[3]}".`, { hashcat: 400 });
    }
    m = new RegExp(`^\\$S\\$(${CRYPT64})(${CRYPT64}{8})(${CRYPT64}{43})$`).exec(s);
    if (m) {
      const log2 = ITOA64.indexOf(m[1]!);
      return certain('Drupal 7 (iterated SHA-512)', `The $S$ prefix marks Drupal 7's password hash: SHA-512 iterated 2^${log2} = ${fmt(2 ** log2)} times, salt "${m[2]}".`, { hashcat: 7900 });
    }
    return null;
  },
  // Cisco type 8 and 9
  (s) => {
    const m = new RegExp(`^\\$([89])\\$${CRYPT64}{14}\\$${CRYPT64}{43}$`).exec(s);
    if (!m) return null;
    return m[1] === '8'
      ? certain('Cisco IOS type 8 (PBKDF2-SHA256)', 'The $8$ prefix with a 14-character salt marks a Cisco IOS type 8 secret: PBKDF2-HMAC-SHA256 with 20,000 iterations.', { hashcat: 9200 })
      : certain('Cisco IOS type 9 (scrypt)', 'The $9$ prefix with a 14-character salt marks a Cisco IOS type 9 secret, which uses scrypt.', { hashcat: 9300 });
  },
  // LDAP {SCHEME} values
  (s) => {
    const m = /^\{([A-Za-z0-9-]+)\}(.+)$/.exec(s);
    if (!m) return null;
    const scheme = m[1]!.toUpperCase();
    const body = m[2]!;
    const table: Record<string, { name: string; alg: 'sha1' | 'sha256' | 'sha512' | 'md5'; salted: boolean; size: number; hashcat?: number }> = {
      SHA: { name: 'SHA-1', alg: 'sha1', salted: false, size: 20, hashcat: 101 },
      SSHA: { name: 'salted SHA-1', alg: 'sha1', salted: true, size: 20, hashcat: 111 },
      SHA256: { name: 'SHA-256', alg: 'sha256', salted: false, size: 32 },
      SSHA256: { name: 'salted SHA-256', alg: 'sha256', salted: true, size: 32, hashcat: 1411 },
      SHA512: { name: 'SHA-512', alg: 'sha512', salted: false, size: 64 },
      SSHA512: { name: 'salted SHA-512', alg: 'sha512', salted: true, size: 64, hashcat: 1711 },
      MD5: { name: 'MD5', alg: 'md5', salted: false, size: 16 },
      SMD5: { name: 'salted MD5', alg: 'md5', salted: true, size: 16 },
    };
    const t = table[scheme];
    if (t) {
      const bytes = b64decode(body);
      const ok = bytes && (t.salted ? bytes.length > t.size : bytes.length === t.size);
      if (!ok) return [{ name: `LDAP {${scheme}} (damaged)`, confidence: 'possible', score: 60, why: `The {${scheme}} prefix marks an LDAP ${t.name} value, but the Base64 after it does not decode to the expected ${t.size}${t.salted ? '+' : ''} bytes.` }];
      return certain(`LDAP {${scheme}} (${t.name})`, `The {${scheme}} prefix is the LDAP and OpenLDAP userPassword scheme for ${t.name}: Base64 of the ${t.size}-byte digest${t.salted ? ` followed by a ${bytes!.length - t.size}-byte salt` : ''}. Apache .htpasswd files use {SHA} too.`, {
        hashcat: t.hashcat,
        check: { kind: 'ldap', alg: t.alg, salted: t.salted, value: body },
      });
    }
    if (scheme === 'CRYPT') return [{ name: 'LDAP {CRYPT}', confidence: 'certain', score: 100, why: 'The {CRYPT} prefix means the rest is a crypt(3) string; its own prefix tells you the algorithm (analysed below if recognised).' }];
    return certain(`LDAP {${scheme}}`, `The {${scheme}} prefix names the LDAP password scheme directly.`);
  },
  // MySQL 4.1+
  (s) => {
    if (!/^\*[0-9A-Fa-f]{40}$/.test(s)) return null;
    return certain('MySQL 4.1+ PASSWORD() / mysql_native_password', 'A * followed by 40 hex characters is MySQL\'s native password hash: SHA-1 applied twice, printed in uppercase.', {
      hashcat: 300,
      check: { kind: 'mysql41', value: s.slice(1).toLowerCase() },
    });
  },
  // BSDi extended DES and traditional DES crypt
  (s) => {
    if (new RegExp(`^_${CRYPT64}{19}$`).test(s)) return certain('BSDi extended DES crypt', 'An underscore followed by 19 crypt characters is the BSDi extended DES format.', { hashcat: 12400 });
    if (new RegExp(`^${CRYPT64}{13}$`).test(s)) {
      return [{ name: 'Traditional DES crypt', confidence: 'possible', score: 45, why: `13 characters from the crypt alphabet (./0-9A-Za-z) is the shape of 1970s Unix DES crypt: a 2-character salt ("${s.slice(0, 2)}") and an 11-character hash. Only the first 8 characters of a password count.`, hashcat: 1500 }];
    }
    return null;
  },
];

// ------------------------------------------------------------- Not hashes

function notAHash(s: string): string | null {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    return `This is a UUID (version ${s[14]}), an identifier rather than a hash. Name-based UUIDs (versions 3 and 5) do contain an MD5 or SHA-1 hash, but in a fixed layout.`;
  }
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(s)) {
    return 'This is a JSON Web Token (three Base64url parts joined by dots), not a hash. Decode it to read its header and claims.';
  }
  if (/^-----BEGIN /.test(s)) return 'This is the first line of a PEM block (a key or certificate), not a hash.';
  return null;
}

// ------------------------------------------------------------- Entry point

function analyseValue(s: string): Candidate[] {
  for (const rule of RULES) {
    const r = rule(s);
    if (r) return r;
  }
  const out: Candidate[] = [];
  const isHex = /^[0-9a-fA-F]+$/.test(s);
  if (isHex) out.push(...hexCandidates(s));
  // An all-hex string is also valid Base64, but only worth offering that reading when no hex length fits.
  if (out.length === 0) out.push(...base64Candidates(s, !isHex));
  return out;
}

export function analyseLine(raw: string, line: number): Analysis {
  const input = raw.trim();
  const result: Analysis = { line, input, hash: input, candidates: [] };
  const nh = notAHash(input);
  if (nh) {
    result.notHash = nh;
    return result;
  }
  let s = input;

  // Windows pwdump: user:RID:LM:NT:::
  const pw = /^([^:]*):(\d+):([0-9a-f]{32}):([0-9a-f]{32}):::?$/i.exec(s);
  if (pw) {
    const lmEmpty = pw[3]!.toLowerCase() === 'aad3b435b51404eeaad3b435b51404ee';
    result.hash = pw[4]!;
    result.note = `Read as a Windows pwdump line for user "${pw[1]}" (RID ${pw[2]}). The fourth field is the NTLM hash${lmEmpty ? '; the LM field holds the placeholder for "no LM hash stored"' : '; the third is an LM hash, which is trivial to crack'}.`;
    result.candidates = certain('NTLM', 'The NT field of a pwdump line is always an NTLM hash: MD4 of the UTF-16LE password.', {
      hashcat: 1000,
      check: { kind: 'digest', alg: 'ntlm', encoding: 'hex', value: pw[4]!.toLowerCase() },
    });
    result.known = KNOWN[pw[4]!.toLowerCase()];
    return result;
  }

  // 0x-prefixed hex (Ethereum, Solidity, SQL Server dumps)
  if (/^0x[0-9a-fA-F]+$/.test(s)) {
    s = s.slice(2);
    result.hash = s;
    if (s.length === 40) {
      result.note = '0x followed by 40 hex characters is usually an Ethereum address: the last 20 bytes of the Keccak-256 hash of a public key.';
    } else {
      result.note = 'The 0x prefix was removed before analysis.';
    }
  }

  let candidates = analyseValue(s);

  // user:hash (htpasswd) or /etc/shadow (user:hash:lastchg:...) lines
  if (candidates.length === 0 && s.includes(':')) {
    const parts = s.split(':');
    const field = parts[1] ?? '';
    const fromField = field ? analyseValue(field) : [];
    if (fromField.some((c) => c.confidence === 'certain')) {
      candidates = fromField;
      result.hash = field;
      result.note = parts.length >= 8
        ? `Read as an /etc/shadow line for user "${parts[0]}"; the hash is the second field.`
        : `Read as a user:hash line (as in .htpasswd) for user "${parts[0]}".`;
    } else if (parts.length >= 8 && /^[!*]/.test(field)) {
      result.note = `An /etc/shadow line for user "${parts[0]}" whose password field is "${field.slice(0, 2)}", meaning the account is locked or has no password.`;
      result.hash = field;
      return result;
    } else {
      // hexdigest:salt
      const m = /^([0-9a-fA-F]{32}|[0-9a-fA-F]{40}|[0-9a-fA-F]{64}):(.+)$/.exec(s);
      if (m) {
        const hex = m[1]!.toLowerCase();
        const salt = m[2]!;
        const alg = hex.length === 32 ? 'md5' : hex.length === 40 ? 'sha1' : 'sha256';
        const label = alg === 'md5' ? 'MD5' : alg === 'sha1' ? 'SHA-1' : 'SHA-256';
        const modes = { md5: [10, 20], sha1: [110, 120], sha256: [1410, 1420] }[alg];
        result.hash = hex;
        result.note = `Read as a ${label}-sized hex digest followed by a salt ("${salt}").`;
        candidates = [
          { name: `${label}(password + salt)`, confidence: 'likely', score: 70, why: `A ${hex.length}-character hex digest and a salt after a colon is how salted ${label} hashes are usually exported; the salt is appended to the password.`, hashcat: modes[0], check: { kind: 'salted', alg, order: 'pass-salt', salt, value: hex, encoding: 'hex' } },
          { name: `${label}(salt + password)`, confidence: 'likely', score: 65, why: 'The same layout with the salt placed before the password; nothing in the string says which order was used.', hashcat: modes[1], check: { kind: 'salted', alg, order: 'salt-pass', salt, value: hex, encoding: 'hex' } },
        ];
      } else if (fromField.length) {
        candidates = fromField;
        result.hash = field;
        result.note = `Read as a user:hash line for user "${parts[0]}".`;
      }
    }
  }

  // LDAP {CRYPT}: analyse the crypt string inside
  if (candidates[0]?.name === 'LDAP {CRYPT}') {
    const inner = analyseValue(s.replace(/^\{crypt\}/i, ''));
    candidates = [...inner, ...candidates.map((c) => ({ ...c, score: 50 }))];
  }

  result.candidates = candidates.sort((a, b) => b.score - a.score);
  const key = result.hash.toLowerCase();
  if (KNOWN[key]) result.known = KNOWN[key];
  return result;
}

/** Split input into non-empty lines (max `limit`) and analyse each. */
export function analyseText(text: string, limit = 500): { results: Analysis[]; truncated: number } {
  const lines = text.split(/\r?\n/).map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim() !== '');
  const results = lines.slice(0, limit).map(([l, i]) => analyseLine(l, i));
  return { results, truncated: Math.max(0, lines.length - limit) };
}

/** MySQL 3.x OLD_PASSWORD(): the pre-4.1 scramble, kept for identifying legacy dumps. */
export function mysql323(password: string): string {
  let nr = 1345345333;
  let add = 7;
  let nr2 = 0x12345671;
  for (const ch of new TextEncoder().encode(password)) {
    if (ch === 32 || ch === 9) continue;
    nr = (nr ^ ((((nr & 63) + add) * ch + ((nr << 8) >>> 0)) >>> 0)) >>> 0;
    nr2 = (nr2 + (((nr2 << 8) >>> 0) ^ nr)) >>> 0;
    add += ch;
  }
  return ((nr & 0x7fffffff) >>> 0).toString(16).padStart(8, '0') + ((nr2 & 0x7fffffff) >>> 0).toString(16).padStart(8, '0');
}
