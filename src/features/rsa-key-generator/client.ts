import { $ } from '../../lib/dom';
import { bytesToBase64, base64ToBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';

/*
 * RSA key pairs from crypto.subtle.generateKey. The browser's own RSA
 * implementation does the prime search (on a background thread in every
 * engine), so the page only formats what it gets back. Pure helpers are
 * exported for testing; the DOM wiring is at the bottom.
 */

// ------------------------------------------------------------- Types

export type Algo = 'RSASSA-PKCS1-v1_5' | 'RSA-PSS' | 'RSA-OAEP';
export type Hash = 'SHA-256' | 'SHA-384' | 'SHA-512';

export interface RsaJwk {
  kty: 'RSA';
  n: string;
  e: string;
  d?: string;
  p?: string;
  q?: string;
  dp?: string;
  dq?: string;
  qi?: string;
}

// ------------------------------------------------------------- DER

interface Tlv {
  tag: number;
  /** Offset of the first content byte. */
  start: number;
  /** Offset one past the last content byte. */
  end: number;
}

/** Read one DER TLV at `at`. Throws on truncated or long-form lengths over 4 bytes. */
export function readTlv(der: Uint8Array, at: number): Tlv {
  if (at + 2 > der.length) throw new Error('DER: truncated');
  const tag = der[at]!;
  let len = der[at + 1]!;
  let start = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || start + n > der.length) throw new Error('DER: bad length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + der[start + i]!;
    start += n;
  }
  const end = start + len;
  if (end > der.length) throw new Error('DER: truncated');
  return { tag, start, end };
}

/** The direct children of a constructed TLV. */
function children(der: Uint8Array, parent: Tlv): Tlv[] {
  const out: Tlv[] = [];
  let at = parent.start;
  while (at < parent.end) {
    const t = readTlv(der, at);
    out.push(t);
    at = t.end;
  }
  return out;
}

/**
 * PKCS#8 PrivateKeyInfo is SEQUENCE { version, AlgorithmIdentifier,
 * OCTET STRING privateKey }. For RSA that OCTET STRING holds the PKCS#1
 * RSAPrivateKey, so unwrapping it gives the traditional "RSA PRIVATE KEY".
 */
export function pkcs8ToPkcs1(pkcs8: Uint8Array): Uint8Array {
  const outer = readTlv(pkcs8, 0);
  const parts = children(pkcs8, outer);
  const octets = parts[2];
  if (outer.tag !== 0x30 || !octets || octets.tag !== 0x04) throw new Error('Not a PKCS#8 key');
  return pkcs8.slice(octets.start, octets.end);
}

/**
 * SubjectPublicKeyInfo is SEQUENCE { AlgorithmIdentifier, BIT STRING }. The
 * BIT STRING's first byte counts unused bits (always 0 here); the rest is the
 * PKCS#1 RSAPublicKey.
 */
export function spkiToPkcs1(spki: Uint8Array): Uint8Array {
  const outer = readTlv(spki, 0);
  const parts = children(spki, outer);
  const bits = parts[1];
  if (outer.tag !== 0x30 || !bits || bits.tag !== 0x03 || spki[bits.start] !== 0) {
    throw new Error('Not an SPKI key');
  }
  return spki.slice(bits.start + 1, bits.end);
}

/** Base64 body wrapped at 64 columns between BEGIN and END lines (RFC 7468). */
export function toPem(der: Uint8Array, label: string): string {
  const b64 = bytesToBase64(der);
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

// ------------------------------------------------------------- OpenSSH

const enc = new TextEncoder();

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
}

/** SSH "string": 4-byte big-endian length, then the bytes (RFC 4251 section 5). */
function sshString(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + bytes.length);
  out.set(u32(bytes.length), 0);
  out.set(bytes, 4);
  return out;
}

/**
 * SSH "mpint" from an unsigned big-endian magnitude: leading zero bytes are
 * dropped, and a 0x00 is prepended when the top bit is set so the two's
 * complement value stays positive.
 */
export function sshMpint(magnitude: Uint8Array): Uint8Array {
  let i = 0;
  while (i < magnitude.length && magnitude[i] === 0) i++;
  const trimmed = magnitude.subarray(i);
  const pad = trimmed.length > 0 && (trimmed[0]! & 0x80) !== 0;
  const body = new Uint8Array(trimmed.length + (pad ? 1 : 0));
  body.set(trimmed, pad ? 1 : 0);
  return sshString(body);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The binary ssh-rsa public key blob: string "ssh-rsa", mpint e, mpint n (RFC 4253 section 6.6). */
export function sshRsaBlob(jwk: Pick<RsaJwk, 'n' | 'e'>): Uint8Array {
  return concat([sshString(enc.encode('ssh-rsa')), sshMpint(base64ToBytes(jwk.e)), sshMpint(base64ToBytes(jwk.n))]);
}

/** One authorized_keys line. Whitespace inside the comment is collapsed to single spaces. */
export function sshPublicLine(blob: Uint8Array, comment: string): string {
  const c = comment.trim().replace(/\s+/g, ' ');
  return `ssh-rsa ${bytesToBase64(blob)}${c ? ` ${c}` : ''}`;
}

/** OpenSSH's SHA256 fingerprint, as printed by `ssh-keygen -l`: unpadded Base64 of SHA-256(blob). */
export async function sshFingerprint(blob: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', blob as BufferSource));
  return `SHA256:${bytesToBase64(digest).replace(/=+$/, '')}`;
}

// ------------------------------------------------------------- JWK

/** RFC 7638 thumbprint: SHA-256 over {"e","kty","n"} in that order, no whitespace, Base64url. */
export async function jwkThumbprint(jwk: Pick<RsaJwk, 'n' | 'e'>): Promise<string> {
  const canonical = `{"e":"${jwk.e}","kty":"RSA","n":"${jwk.n}"}`;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(canonical)));
  return bytesToBase64(digest, true);
}

/** The JOSE "alg" name for an algorithm and hash pair (RFC 7518 section 3.1 and 4.1). */
export function joseAlg(algo: Algo, hash: Hash): string {
  const bits = hash.slice(4);
  if (algo === 'RSASSA-PKCS1-v1_5') return `RS${bits}`;
  if (algo === 'RSA-PSS') return `PS${bits}`;
  return `RSA-OAEP-${bits}`;
}

/** Key operations a JWK advertises for each half of the pair. */
export function keyOps(algo: Algo, half: 'public' | 'private'): string[] {
  if (algo === 'RSA-OAEP') return half === 'public' ? ['encrypt', 'wrapKey'] : ['decrypt', 'unwrapKey'];
  return half === 'public' ? ['verify'] : ['sign'];
}

/**
 * A clean JWK for display: members in a readable order, with alg, use,
 * key_ops and kid filled in. The key material is never altered, so
 * relabelling the algorithm needs no new key.
 */
export function buildJwk(raw: RsaJwk, half: 'public' | 'private', algo: Algo, hash: Hash, kid: string): Record<string, unknown> {
  const out: Record<string, unknown> = {
    kty: 'RSA',
    kid,
    use: algo === 'RSA-OAEP' ? 'enc' : 'sig',
    alg: joseAlg(algo, hash),
    key_ops: keyOps(algo, half),
    n: raw.n,
    e: raw.e,
  };
  if (half === 'private') {
    for (const k of ['d', 'p', 'q', 'dp', 'dq', 'qi'] as const) out[k] = raw[k];
  }
  return out;
}

/** Bit length of the modulus, from its Base64url magnitude. */
export function modulusBits(nB64url: string): number {
  const n = base64ToBytes(nB64url);
  let i = 0;
  while (i < n.length && n[i] === 0) i++;
  if (i === n.length) return 0;
  return (n.length - i - 1) * 8 + (32 - Math.clz32(n[i]!));
}

// ------------------------------------------------------------- Generation

export interface KeyPairResult {
  bits: number;
  pkcs8: Uint8Array;
  spki: Uint8Array;
  jwk: RsaJwk;
  blob: Uint8Array;
  fingerprint: string;
  kid: string;
  ms: number;
}

export async function generateRsa(bits: number, algo: Algo, hash: Hash): Promise<KeyPairResult> {
  const started = performance.now();
  const usages: KeyUsage[] = algo === 'RSA-OAEP' ? ['encrypt', 'decrypt'] : ['sign', 'verify'];
  const pair = (await crypto.subtle.generateKey(
    { name: algo, modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash },
    true,
    usages
  )) as CryptoKeyPair;
  const [pkcs8, spki, jwk] = await Promise.all([
    crypto.subtle.exportKey('pkcs8', pair.privateKey),
    crypto.subtle.exportKey('spki', pair.publicKey),
    crypto.subtle.exportKey('jwk', pair.privateKey),
  ]);
  const ms = performance.now() - started;
  const raw = jwk as RsaJwk;
  const blob = sshRsaBlob(raw);
  const [fingerprint, kid] = await Promise.all([sshFingerprint(blob), jwkThumbprint(raw)]);
  return { bits: modulusBits(raw.n), pkcs8: new Uint8Array(pkcs8), spki: new Uint8Array(spki), jwk: raw, blob, fingerprint, kid, ms };
}

// ------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="rsa-key-generator"]');

if (root) {
  const sizeSel = $<HTMLSelectElement>('#rsa-size', root)!;
  const algoSel = $<HTMLSelectElement>('#rsa-algo', root)!;
  const hashSel = $<HTMLSelectElement>('#rsa-hash', root)!;
  const formatSel = $<HTMLSelectElement>('#rsa-format', root)!;
  const genBtn = $<HTMLButtonElement>('#rsa-generate', root)!;
  const status = $('#rsa-status', root)!;
  const error = $('#rsa-error', root)!;
  const outputs = $('#rsa-outputs', root)!;

  const statBits = $('#rsa-stat-bits', root)!;
  const statExp = $('#rsa-stat-exp', root)!;
  const statTime = $('#rsa-stat-time', root)!;
  const statFp = $('#rsa-stat-fp', root)!;

  const privOut = $<HTMLTextAreaElement>('#rsa-private', root)!;
  const privLabel = $('#rsa-private-label', root)!;
  const pubOut = $<HTMLTextAreaElement>('#rsa-public', root)!;
  const pubLabel = $('#rsa-public-label', root)!;
  const sshOut = $<HTMLTextAreaElement>('#rsa-ssh', root)!;
  const commentIn = $<HTMLInputElement>('#rsa-comment', root)!;
  const jwkOut = $<HTMLTextAreaElement>('#rsa-jwk', root)!;
  const jwkHalf = $<HTMLSelectElement>('#rsa-jwk-half', root)!;

  const dlButtons = [
    $<HTMLButtonElement>('#rsa-dl-private', root)!,
    $<HTMLButtonElement>('#rsa-dl-public', root)!,
    $<HTMLButtonElement>('#rsa-dl-ssh', root)!,
    $<HTMLButtonElement>('#rsa-dl-jwk', root)!,
  ];
  const copyButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-copy-target]'));

  const HASH_NOTE: Record<Algo, string> = {
    'RSASSA-PKCS1-v1_5': 'signing',
    'RSA-PSS': 'signing',
    'RSA-OAEP': 'encryption',
  };

  let current: KeyPairResult | null = null;
  let busy = false;

  const algo = (): Algo => algoSel.value as Algo;
  const hash = (): Hash => hashSel.value as Hash;
  const pkcs1 = (): boolean => formatSel.value === 'pkcs1';

  function setOutputsEnabled(on: boolean): void {
    for (const b of [...dlButtons, ...copyButtons]) b.disabled = !on;
  }

  function renderPem(): void {
    if (!current) return;
    if (pkcs1()) {
      privOut.value = toPem(pkcs8ToPkcs1(current.pkcs8), 'RSA PRIVATE KEY');
      pubOut.value = toPem(spkiToPkcs1(current.spki), 'RSA PUBLIC KEY');
      privLabel.textContent = 'Private key (PKCS#1 PEM)';
      pubLabel.textContent = 'Public key (PKCS#1 PEM)';
    } else {
      privOut.value = toPem(current.pkcs8, 'PRIVATE KEY');
      pubOut.value = toPem(current.spki, 'PUBLIC KEY');
      privLabel.textContent = 'Private key (PKCS#8 PEM)';
      pubLabel.textContent = 'Public key (SPKI PEM)';
    }
  }

  function renderSsh(): void {
    if (!current) return;
    sshOut.value = sshPublicLine(current.blob, commentIn.value);
  }

  function renderJwk(): void {
    if (!current) return;
    const half = jwkHalf.value === 'private' ? 'private' : 'public';
    jwkOut.value = JSON.stringify(buildJwk(current.jwk, half, algo(), hash(), current.kid), null, 2);
  }

  function renderAll(): void {
    if (!current) return;
    statBits.textContent = current.bits.toLocaleString('en-AU');
    statExp.textContent = '65537';
    statTime.textContent = current.ms >= 1000 ? `${(current.ms / 1000).toFixed(2)} s` : `${Math.round(current.ms)} ms`;
    statFp.textContent = current.fingerprint;
    renderPem();
    renderSsh();
    renderJwk();
  }

  async function generate(): Promise<void> {
    if (busy) return;
    if (!globalThis.crypto?.subtle) {
      error.textContent =
        'This browser does not expose the Web Crypto API here. It needs a secure (https) page and a current browser.';
      return;
    }
    busy = true;
    error.textContent = '';
    const bits = parseInt(sizeSel.value, 10);
    const a = algo();
    const h = hash();
    genBtn.disabled = true;
    sizeSel.disabled = true;
    outputs.setAttribute('aria-busy', 'true');
    status.textContent = `Generating a ${bits}-bit key pair. ${
      bits >= 4096 ? 'At 4096 bits the prime search can take several seconds.' : 'This usually takes under a second.'
    }`;
    const t0 = performance.now();
    const label = genBtn.textContent;
    const tick = window.setInterval(() => {
      genBtn.textContent = `Generating… ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    }, 100);
    genBtn.textContent = 'Generating… 0.0 s';
    try {
      current = await generateRsa(bits, a, h);
      renderAll();
      setOutputsEnabled(true);
      status.textContent = `New ${current.bits}-bit RSA key pair ready (${HASH_NOTE[a]}, ${joseAlg(a, h)}).`;
    } catch {
      error.textContent =
        'The browser refused to generate this key. Try a smaller size, or a current version of Chrome, Firefox, Safari or Edge.';
      status.textContent = '';
    } finally {
      window.clearInterval(tick);
      genBtn.textContent = label;
      genBtn.disabled = false;
      sizeSel.disabled = false;
      outputs.removeAttribute('aria-busy');
      busy = false;
    }
  }

  const fileBase = (): string => `rsa-${current?.bits ?? sizeSel.value}`;

  dlButtons[0]!.addEventListener('click', () => {
    if (current) downloadText(privOut.value, `${fileBase()}-private${pkcs1() ? '-pkcs1' : ''}.pem`, 'application/x-pem-file');
  });
  dlButtons[1]!.addEventListener('click', () => {
    if (current) downloadText(pubOut.value, `${fileBase()}-public${pkcs1() ? '-pkcs1' : ''}.pem`, 'application/x-pem-file');
  });
  dlButtons[2]!.addEventListener('click', () => {
    if (current) downloadText(`${sshOut.value}\n`, 'id_rsa.pub');
  });
  dlButtons[3]!.addEventListener('click', () => {
    if (current) downloadText(`${jwkOut.value}\n`, `${fileBase()}-${jwkHalf.value}.jwk.json`, 'application/json');
  });

  genBtn.addEventListener('click', () => void generate());
  sizeSel.addEventListener('change', () => void generate());
  // The key material does not depend on the algorithm: only the JWK labels do.
  const relabel = () => {
    renderJwk();
    if (current) status.textContent = `JWK relabelled as ${joseAlg(algo(), hash())}. The key itself is unchanged.`;
  };
  algoSel.addEventListener('change', relabel);
  hashSel.addEventListener('change', relabel);
  formatSel.addEventListener('change', renderPem);
  jwkHalf.addEventListener('change', renderJwk);
  commentIn.addEventListener('input', renderSsh);

  // PuTTYgen-style default comment that records the creation date.
  if (!commentIn.value) {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    commentIn.value = `rsa-key-${ymd}`;
  }

  setOutputsEnabled(false);
  genBtn.disabled = false;
  void generate();
}
