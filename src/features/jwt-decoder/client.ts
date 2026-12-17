import { $, onInput } from '../../lib/dom';
import { base64ToBytes, bytesToBase64, formatBytes, textToBase64 } from '../../lib/bytes';

const root = document.querySelector<HTMLElement>('[data-tool="jwt-decoder"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#jwt-input', root)!;
  const sampleNote = $('#jwt-sample-note', root)!;
  const error = $('#jwt-error', root)!;
  const algEl = $('#jwt-alg', root)!;
  const statusEl = $('#jwt-status', root)!;
  const sigInfoEl = $('#jwt-sig-info', root)!;
  const sigBadge = $('#jwt-sig-badge', root)!;
  const claimsList = $<HTMLUListElement>('#jwt-claims', root)!;
  const claimsEmpty = $('#jwt-claims-empty', root)!;
  const headerOut = $<HTMLTextAreaElement>('#jwt-header', root)!;
  const payloadOut = $<HTMLTextAreaElement>('#jwt-payload', root)!;
  const signatureOut = $<HTMLInputElement>('#jwt-signature', root)!;
  const sampleBtn = $<HTMLButtonElement>('#jwt-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#jwt-clear', root)!;
  const keyInput = $<HTMLTextAreaElement>('#jwt-key', root)!;
  const keyLabel = $('#jwt-key-label', root)!;
  const keyClearBtn = $<HTMLButtonElement>('#jwt-key-clear', root)!;
  const b64Row = $('#jwt-b64-row', root)!;
  const b64Box = $<HTMLInputElement>('#jwt-b64', root)!;
  const verifyStatus = $('#jwt-verify-status', root)!;
  const verifyNotes = $<HTMLUListElement>('#jwt-verify-notes', root)!;

  const SEGMENT_NAMES = ['header (segment 1)', 'payload (segment 2)', 'signature (segment 3)'] as const;
  const NOT_B64URL = /[^A-Za-z0-9_\-+/=]/;
  // No real-world JWT approaches this; larger pastes are almost certainly not tokens.
  const MAX_INPUT = 262_144;
  // NumericDate is seconds; values this large are almost certainly milliseconds.
  const LIKELY_MILLISECONDS = 1e12;
  // Public demo secret for the sample token (33 bytes, so it clears the HS256 minimum).
  const SAMPLE_SECRET = 'privacykit-sample-secret-2026-dec';

  type Claims = Record<string, unknown>;
  type SegmentResult = { ok: true; value: Claims } | { ok: false; error: string };
  type BadgeKind = '' | 'ok' | 'warn' | 'danger';

  /** exp/nbf/iat currently on display; the 1s ticker re-renders these. */
  interface LiveClaim {
    claim: 'exp' | 'nbf' | 'iat';
    seconds: number;
    badge: HTMLSpanElement;
  }

  /** What the verifier needs from the last successful decode. */
  interface Decoded {
    signingInput: Uint8Array<ArrayBuffer>;
    sig: Uint8Array<ArrayBuffer> | null;
    alg: string;
    kid: string | undefined;
  }

  let liveClaims: LiveClaim[] = [];
  let ticker: ReturnType<typeof setInterval> | undefined;
  let statusText = '';
  let current: Decoded | null = null;
  let isSample = false;
  let keyIsSample = false;
  let verifySeq = 0;

  // ---------------------------------------------------------------- decoding

  function normaliseToken(raw: string): string {
    let t = raw.trim();
    // Tolerate a pasted Authorization header and surrounding quotes from JSON/logs.
    t = t.replace(/^(?:Authorization:\s*)?Bearer\s+/i, '');
    if (/^["'][^]*["']$/.test(t)) t = t.slice(1, -1);
    // JWTs contain no whitespace; drop line breaks added by mail/chat clients.
    return t.replace(/\s+/g, '');
  }

  function decodeJsonSegment(seg: string, which: 0 | 1): SegmentResult {
    const name = SEGMENT_NAMES[which];
    if (seg.length === 0) return { ok: false, error: `The ${name} is empty.` };
    const bad = seg.match(NOT_B64URL);
    if (bad) {
      return { ok: false, error: `The ${name} contains “${bad[0]}”, which is not a Base64URL character.` };
    }
    let bytes: Uint8Array;
    try {
      bytes = base64ToBytes(seg);
    } catch {
      return { ok: false, error: `The ${name} is not valid Base64URL, so the token may be truncated.` };
    }
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return { ok: false, error: `The ${name} decodes, but not to UTF-8 text, so this is not a standard JWS segment.` };
    }
    try {
      const value: unknown = JSON.parse(text);
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return { ok: false, error: `The ${name} decodes to JSON, but not to an object as RFC 7519 requires.` };
      }
      return { ok: true, value: value as Claims };
    } catch {
      return { ok: false, error: `The ${name} decodes to text, but the text is not valid JSON.` };
    }
  }

  // ------------------------------------------------------------- time claims

  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'always' });

  /** "3 days ago", "in 14 minutes": the largest unit that reads naturally, rounded. */
  function relative(deltaSeconds: number): string {
    const abs = Math.abs(deltaSeconds);
    const sign = deltaSeconds < 0 ? -1 : 1;
    // Each unit takes over once at least this many of it have passed (36 hours, then 2 days).
    const steps: [number, number, Intl.RelativeTimeFormatUnit][] = [
      [31_557_600, 1, 'year'],
      [2_629_800, 2, 'month'],
      [86_400, 1.5, 'day'],
      [3_600, 1, 'hour'],
      [60, 1, 'minute'],
    ];
    for (const [size, min, unit] of steps) {
      if (abs / size >= min) return rtf.format(sign * Math.round(abs / size), unit);
    }
    return rtf.format(sign * Math.round(abs), 'second');
  }

  function setBadge(el: HTMLElement, kind: BadgeKind, text: string): void {
    el.className = kind ? `badge badge-${kind}` : 'badge';
    if (el.textContent !== text) el.textContent = text;
  }

  function renderClaimBadge(entry: LiveClaim, nowSec: number): void {
    const delta = entry.seconds - nowSec;
    const rel = relative(delta);
    switch (entry.claim) {
      case 'exp':
        if (delta <= 0) setBadge(entry.badge, 'danger', `Expired ${rel}`);
        else setBadge(entry.badge, 'ok', `Expires ${rel}`);
        break;
      case 'nbf':
        if (delta > 0) setBadge(entry.badge, 'danger', `Not valid yet, starts ${rel}`);
        else setBadge(entry.badge, 'ok', `Valid since ${rel}`);
        break;
      case 'iat':
        if (delta > 60) setBadge(entry.badge, 'warn', `Issue time is in the future (${rel})`);
        else setBadge(entry.badge, '', `Issued ${rel}`);
        break;
    }
  }

  /** Overall stat badge; textContent only rewritten on change so aria-live stays quiet. */
  function renderStatus(nowSec: number): void {
    const exp = liveClaims.find((c) => c.claim === 'exp');
    const nbf = liveClaims.find((c) => c.claim === 'nbf');
    let kind: BadgeKind = '';
    let text = 'No expiry (exp) claim';
    if (nbf && nowSec < nbf.seconds) {
      kind = 'danger';
      text = 'Not yet valid';
    } else if (exp && nowSec >= exp.seconds) {
      kind = 'danger';
      text = 'Expired';
    } else if (exp) {
      kind = 'ok';
      text = 'Not expired';
    }
    if (text !== statusText) {
      statusText = text;
      const badge = document.createElement('span');
      setBadge(badge, kind, text);
      statusEl.replaceChildren(badge);
    }
  }

  function tick(): void {
    const nowSec = Date.now() / 1000;
    for (const entry of liveClaims) renderClaimBadge(entry, nowSec);
    renderStatus(nowSec);
  }

  function stopTicker(): void {
    if (ticker !== undefined) {
      clearInterval(ticker);
      ticker = undefined;
    }
  }

  const CLAIM_NAMES = { exp: 'Expires', nbf: 'Not before', iat: 'Issued at' } as const;

  function buildClaimsList(payload: Claims): void {
    liveClaims = [];
    const items: HTMLLIElement[] = [];
    const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' });

    for (const claim of ['exp', 'nbf', 'iat'] as const) {
      if (!(claim in payload)) continue;
      const value = payload[claim];
      const li = document.createElement('li');
      const label = document.createElement('span');
      const name = document.createElement('span');
      name.className = 'jwt-claim-name';
      name.textContent = claim;
      name.title = CLAIM_NAMES[claim];
      const when = document.createElement('span');
      label.append(name, when);
      const badge = document.createElement('span');
      li.append(label, badge);
      items.push(li);

      if (typeof value !== 'number' || !Number.isFinite(value)) {
        when.textContent = JSON.stringify(value);
        setBadge(badge, 'warn', 'Not a NumericDate (should be seconds since the Unix epoch)');
        continue;
      }
      const date = new Date(value * 1000);
      if (Number.isNaN(date.getTime()) || value >= LIKELY_MILLISECONDS) {
        when.textContent = String(value);
        setBadge(badge, 'warn', 'Looks like milliseconds (NumericDate is seconds)');
        continue;
      }
      when.textContent = dateFmt.format(date);
      label.title = `${CLAIM_NAMES[claim]}: ${value} = ${date.toISOString()}`;
      liveClaims.push({ claim, seconds: value, badge });
    }

    if (items.length === 0) {
      claimsEmpty.textContent = 'This token carries no exp, nbf or iat claims.';
      claimsList.replaceChildren(claimsEmpty);
    } else {
      claimsList.replaceChildren(...items);
    }

    tick();
    stopTicker();
    if (liveClaims.length > 0) ticker = setInterval(tick, 1000);
  }

  function reset(message = ''): void {
    stopTicker();
    liveClaims = [];
    statusText = '';
    current = null;
    error.textContent = message;
    headerOut.value = '';
    payloadOut.value = '';
    signatureOut.value = '';
    algEl.textContent = '–';
    sigInfoEl.textContent = '–';
    const badge = document.createElement('span');
    setBadge(badge, '', message ? 'Invalid token' : 'No token');
    statusEl.replaceChildren(badge);
    claimsEmpty.textContent = 'Registered time claims appear here as readable dates with live expiry badges.';
    claimsList.replaceChildren(claimsEmpty);
    updateKeyField();
    void verify();
  }

  function decode(): void {
    const raw = input.value;
    if (raw.trim() === '') {
      reset();
      return;
    }
    if (raw.length > MAX_INPUT) {
      reset(
        `That is ${raw.length.toLocaleString()} characters, and no JWT is anywhere near this large. Paste a single token (three dot-separated Base64URL segments).`
      );
      return;
    }

    const token = normaliseToken(raw);
    const parts = token.split('.');
    if (parts.length === 5) {
      reset(
        'This token has five segments, which makes it a JWE (encrypted token). Its payload cannot be read without the decryption key, and this tool decodes signed JWS tokens only.'
      );
      return;
    }
    if (parts.length !== 3) {
      const found = parts.length === 1 ? 'no dots' : `${parts.length} segments`;
      reset(
        `A JWT has exactly three dot-separated segments (header.payload.signature); this input has ${found}. Check that the whole token was copied.`
      );
      return;
    }

    const header = decodeJsonSegment(parts[0]!, 0);
    if (!header.ok) {
      reset(header.error);
      return;
    }
    const payload = decodeJsonSegment(parts[1]!, 1);
    if (!payload.ok) {
      reset(payload.error);
      return;
    }

    const sig = parts[2]!;
    let sigBytes: Uint8Array<ArrayBuffer> | null = null;
    if (sig.length > 0) {
      if (NOT_B64URL.test(sig)) {
        reset('The signature (segment 3) contains characters outside the Base64URL alphabet.');
        return;
      }
      try {
        sigBytes = base64ToBytes(sig) as Uint8Array<ArrayBuffer>;
      } catch {
        reset('The signature (segment 3) is not valid Base64URL, so the token may be truncated.');
        return;
      }
    }

    error.textContent = '';
    headerOut.value = JSON.stringify(header.value, null, 2);
    payloadOut.value = JSON.stringify(payload.value, null, 2);
    signatureOut.value = sig;

    const algRaw = header.value['alg'];
    const alg = typeof algRaw === 'string' ? algRaw : '';
    const kidRaw = header.value['kid'];
    algEl.textContent = alg || '(missing)';
    current = {
      signingInput: new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
      sig: sigBytes,
      alg,
      kid: typeof kidRaw === 'string' ? kidRaw : undefined,
    };

    buildClaimsList(payload.value);
    updateKeyField();
    void verify();
  }

  // ------------------------------------------------------------ verification

  type Spec =
    | { kind: 'hmac'; hash: string; bits: number }
    | { kind: 'rsa'; import: RsaHashedImportParams; verify: Algorithm | RsaPssParams }
    | { kind: 'ec'; import: EcKeyImportParams; verify: EcdsaParams; sigLen: number }
    | { kind: 'okp'; import: Algorithm; verify: Algorithm };

  const SPECS: Record<string, Spec> = {
    HS256: { kind: 'hmac', hash: 'SHA-256', bits: 256 },
    HS384: { kind: 'hmac', hash: 'SHA-384', bits: 384 },
    HS512: { kind: 'hmac', hash: 'SHA-512', bits: 512 },
    RS256: { kind: 'rsa', import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verify: { name: 'RSASSA-PKCS1-v1_5' } },
    RS384: { kind: 'rsa', import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' }, verify: { name: 'RSASSA-PKCS1-v1_5' } },
    RS512: { kind: 'rsa', import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, verify: { name: 'RSASSA-PKCS1-v1_5' } },
    PS256: { kind: 'rsa', import: { name: 'RSA-PSS', hash: 'SHA-256' }, verify: { name: 'RSA-PSS', saltLength: 32 } as RsaPssParams },
    PS384: { kind: 'rsa', import: { name: 'RSA-PSS', hash: 'SHA-384' }, verify: { name: 'RSA-PSS', saltLength: 48 } as RsaPssParams },
    PS512: { kind: 'rsa', import: { name: 'RSA-PSS', hash: 'SHA-512' }, verify: { name: 'RSA-PSS', saltLength: 64 } as RsaPssParams },
    ES256: { kind: 'ec', import: { name: 'ECDSA', namedCurve: 'P-256' }, verify: { name: 'ECDSA', hash: 'SHA-256' }, sigLen: 64 },
    ES384: { kind: 'ec', import: { name: 'ECDSA', namedCurve: 'P-384' }, verify: { name: 'ECDSA', hash: 'SHA-384' }, sigLen: 96 },
    ES512: { kind: 'ec', import: { name: 'ECDSA', namedCurve: 'P-521' }, verify: { name: 'ECDSA', hash: 'SHA-512' }, sigLen: 132 },
    EdDSA: { kind: 'okp', import: { name: 'Ed25519' }, verify: { name: 'Ed25519' } },
    Ed25519: { kind: 'okp', import: { name: 'Ed25519' }, verify: { name: 'Ed25519' } },
  };

  type KeyResult = { ok: true; key: CryptoKey; notes: string[] } | { ok: false; error: string };

  function updateKeyField(): void {
    const spec = current ? SPECS[current.alg] : undefined;
    b64Row.hidden = spec?.kind !== 'hmac';
    if (!current || !spec) {
      keyLabel.textContent = 'Verify with secret or public key';
    } else if (spec.kind === 'hmac') {
      keyLabel.textContent = `Verify with ${current.alg} secret`;
    } else {
      keyLabel.textContent = `Verify with ${current.alg} public key`;
    }
  }

  function renderVerify(kind: BadgeKind, badgeText: string, text: string, notes: string[] = []): void {
    const badge = document.createElement('span');
    setBadge(badge, kind, badgeText);
    const span = document.createElement('span');
    span.textContent = text;
    verifyStatus.replaceChildren(badge, span);
    verifyNotes.replaceChildren(
      ...notes.map((n) => {
        const li = document.createElement('li');
        li.textContent = n;
        return li;
      })
    );
    setBadge(sigBadge, kind, badgeText);
  }

  function sigSize(): string {
    return current?.sig ? formatBytes(current.sig.length) : 'empty';
  }

  /** Strips a single trailing newline that textareas pick up from copy-paste. */
  function keyText(): string {
    return keyInput.value.replace(/\r?\n$/, '');
  }

  function hmacSecret(text: string, bits: number, alg: string): { bytes: Uint8Array<ArrayBuffer>; notes: string[] } | { error: string } {
    const notes: string[] = [];
    let bytes: Uint8Array<ArrayBuffer>;
    const trimmed = text.trim();
    if (b64Box.checked) {
      if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(trimmed.replace(/\s+/g, ''))) {
        return { error: 'The secret contains characters outside Base64 and Base64URL. Untick the Base64 box if it is plain text.' };
      }
      try {
        bytes = base64ToBytes(trimmed) as Uint8Array<ArrayBuffer>;
      } catch {
        return { error: 'The secret is not valid Base64, so it cannot be decoded to key bytes.' };
      }
    } else if (trimmed.startsWith('{')) {
      let jwk: Record<string, unknown> | null = null;
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) jwk = parsed as Record<string, unknown>;
      } catch {
        /* not JSON: treat as a literal secret below */
      }
      if (jwk && jwk['kty'] === 'oct' && typeof jwk['k'] === 'string') {
        try {
          bytes = base64ToBytes(jwk['k']) as Uint8Array<ArrayBuffer>;
        } catch {
          return { error: 'The JWK’s k value is not valid Base64URL.' };
        }
        notes.push('Used the k value of the pasted oct JWK as the secret.');
      } else {
        bytes = new TextEncoder().encode(text);
      }
    } else {
      bytes = new TextEncoder().encode(text);
    }
    if (bytes.length === 0) return { error: 'The secret decodes to zero bytes.' };
    if (bytes.length * 8 < bits) {
      notes.push(
        `The secret is ${bytes.length} bytes; RFC 7518 asks for at least ${bits / 8} bytes with ${alg}, and short secrets can be brute-forced offline from any token they signed.`
      );
    }
    return { bytes, notes };
  }

  // ---- minimal DER reading, enough to pull a key out of a certificate

  interface Tlv {
    tag: number;
    offset: number;
    start: number;
    end: number;
  }

  function readTlv(buf: Uint8Array, offset: number): Tlv {
    if (offset + 2 > buf.length) throw new Error('truncated');
    const tag = buf[offset]!;
    let len = buf[offset + 1]!;
    let hdr = 2;
    if (len & 0x80) {
      const n = len & 0x7f;
      if (n < 1 || n > 4 || offset + 2 + n > buf.length) throw new Error('bad length');
      len = 0;
      for (let i = 0; i < n; i++) len = len * 256 + buf[offset + 2 + i]!;
      hdr = 2 + n;
    }
    const end = offset + hdr + len;
    if (end > buf.length) throw new Error('truncated');
    return { tag, offset, start: offset + hdr, end };
  }

  function children(buf: Uint8Array, parent: Tlv): Tlv[] {
    const out: Tlv[] = [];
    let at = parent.start;
    while (at < parent.end) {
      const t = readTlv(buf, at);
      out.push(t);
      at = t.end;
    }
    return out;
  }

  /** X.509: Certificate > tbsCertificate > subjectPublicKeyInfo (7th field, 6th without version). */
  function spkiFromCertificate(der: Uint8Array): Uint8Array<ArrayBuffer> {
    const cert = readTlv(der, 0);
    const tbs = children(der, cert)[0];
    if (cert.tag !== 0x30 || !tbs || tbs.tag !== 0x30) throw new Error('not a certificate');
    const fields = children(der, tbs);
    const first = fields[0]?.tag === 0xa0 ? 1 : 0;
    const spki = fields[first + 5];
    if (!spki || spki.tag !== 0x30) throw new Error('no key');
    return der.slice(spki.offset, spki.end) as Uint8Array<ArrayBuffer>;
  }

  function derLength(n: number): number[] {
    if (n < 0x80) return [n];
    const out: number[] = [];
    while (n > 0) {
      out.unshift(n & 0xff);
      n = Math.floor(n / 256);
    }
    return [0x80 | out.length, ...out];
  }

  /** PKCS#1 RSAPublicKey wrapped as SubjectPublicKeyInfo (rsaEncryption, NULL params). */
  function spkiFromPkcs1(pkcs1: Uint8Array): Uint8Array<ArrayBuffer> {
    const algId = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
    const bitHead = [0x03, ...derLength(pkcs1.length + 1), 0x00];
    const bodyLen = algId.length + bitHead.length + pkcs1.length;
    const head = [0x30, ...derLength(bodyLen)];
    const out = new Uint8Array(head.length + bodyLen);
    out.set(head, 0);
    out.set(algId, head.length);
    out.set(bitHead, head.length + algId.length);
    out.set(pkcs1, head.length + algId.length + bitHead.length);
    return out;
  }

  function hasBytes(hay: Uint8Array, needle: number[]): boolean {
    outer: for (let i = 0; i + needle.length <= Math.min(hay.length, 40); i++) {
      for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
      return true;
    }
    return false;
  }

  /** Reads the key type from the SPKI's algorithm OIDs so mismatch errors can name it. */
  function describeSpki(der: Uint8Array): string {
    if (hasBytes(der, [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01])) return 'an RSA key';
    if (hasBytes(der, [0x2b, 0x65, 0x70])) return 'an Ed25519 key';
    if (hasBytes(der, [0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01])) {
      if (hasBytes(der, [0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07])) return 'an EC P-256 key';
      if (hasBytes(der, [0x2b, 0x81, 0x04, 0x00, 0x22])) return 'an EC P-384 key';
      if (hasBytes(der, [0x2b, 0x81, 0x04, 0x00, 0x23])) return 'an EC P-521 key';
      return 'an EC key on another curve';
    }
    return 'a key of an unrecognised type';
  }

  function needs(spec: Spec): string {
    switch (spec.kind) {
      case 'rsa':
        return 'an RSA public key';
      case 'ec':
        return `an EC public key on curve ${spec.import.namedCurve}`;
      case 'okp':
        return 'an Ed25519 public key';
      default:
        return 'a shared secret';
    }
  }

  function jwkFits(jwk: Record<string, unknown>, spec: Spec): boolean {
    if (spec.kind === 'rsa') return jwk['kty'] === 'RSA';
    if (spec.kind === 'ec') return jwk['kty'] === 'EC' && jwk['crv'] === spec.import.namedCurve;
    if (spec.kind === 'okp') return jwk['kty'] === 'OKP' && jwk['crv'] === 'Ed25519';
    return false;
  }

  function publicJwk(jwk: Record<string, unknown>): JsonWebKey {
    const pick = (names: string[]): JsonWebKey => {
      const out: Record<string, unknown> = {};
      for (const n of names) if (jwk[n] !== undefined) out[n] = jwk[n];
      return out as JsonWebKey;
    };
    if (jwk['kty'] === 'RSA') return pick(['kty', 'n', 'e']);
    if (jwk['kty'] === 'EC') return pick(['kty', 'crv', 'x', 'y']);
    return pick(['kty', 'crv', 'x']);
  }

  async function importAsymmetric(text: string, spec: Exclude<Spec, { kind: 'hmac' }>, alg: string, kid: string | undefined): Promise<KeyResult> {
    const trimmed = text.trim();
    const notes: string[] = [];

    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        return { ok: false, error: 'The key looks like JSON but does not parse. Paste a complete JWK object or a JWKS with a keys array.' };
      }
      let candidates: Record<string, unknown>[] = [];
      if (Array.isArray(parsed)) candidates = parsed as Record<string, unknown>[];
      else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        candidates = Array.isArray(obj['keys']) ? (obj['keys'] as Record<string, unknown>[]) : [obj];
      }
      candidates = candidates.filter((k) => k && typeof k === 'object');
      if (candidates.length === 0) return { ok: false, error: 'The JSON holds no keys.' };

      let jwk: Record<string, unknown> | undefined;
      if (kid !== undefined) {
        jwk = candidates.find((k) => k['kid'] === kid);
        if (jwk && candidates.length > 1) notes.push(`Picked the key with kid “${kid}” from ${candidates.length} keys.`);
      }
      if (!jwk) {
        const fitting = candidates.filter((k) => jwkFits(k, spec));
        jwk = fitting[0];
        if (jwk && kid !== undefined && candidates.length > 1) {
          notes.push(`No key has kid “${kid}”, so the first key that fits ${alg} was used.`);
        }
      }
      if (!jwk) {
        const kinds = [...new Set(candidates.map((k) => [k['kty'], k['crv']].filter(Boolean).join(' ')))].join(', ');
        return { ok: false, error: `${alg} needs ${needs(spec)}, but the pasted JWK is ${kinds || 'of an unknown type'}.` };
      }
      if (!jwkFits(jwk, spec)) {
        const kind = [jwk['kty'], jwk['crv']].filter(Boolean).join(' ');
        return { ok: false, error: `${alg} needs ${needs(spec)}, but this JWK is ${kind || 'of an unknown type'}.` };
      }
      if (typeof jwk['alg'] === 'string' && jwk['alg'] !== alg) {
        notes.push(`The JWK says its alg is ${jwk['alg']}, but the token header says ${alg}. A strict verifier would reject this pairing.`);
      }
      if ('d' in jwk) {
        notes.push('This JWK includes private key material (d). Only the public part was used; a private key should not be pasted into any website.');
      }
      try {
        const key = await crypto.subtle.importKey('jwk', publicJwk(jwk), spec.import, false, ['verify']);
        return { ok: true, key, notes };
      } catch (e) {
        if (spec.kind === 'okp' && (e as Error).name === 'NotSupportedError') {
          return { ok: false, error: 'This browser’s Web Crypto does not support Ed25519 yet, so EdDSA tokens cannot be checked here.' };
        }
        return { ok: false, error: 'The JWK could not be imported. Check that n and e (RSA) or x and y (EC) are complete Base64URL values.' };
      }
    }

    let der: Uint8Array<ArrayBuffer>;
    const pem = trimmed.match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
    if (pem) {
      const type = pem[1]!;
      if (type.includes('PRIVATE KEY')) {
        return { ok: false, error: 'That is a private key. Verification needs only the public key, and a private key should never be pasted into a website.' };
      }
      let body: Uint8Array<ArrayBuffer>;
      try {
        body = base64ToBytes(pem[2]!.replace(/\s+/g, '')) as Uint8Array<ArrayBuffer>;
      } catch {
        return { ok: false, error: 'The PEM body is not valid Base64. Copy the key again, including both BEGIN and END lines.' };
      }
      try {
        if (type === 'PUBLIC KEY') der = body;
        else if (type === 'RSA PUBLIC KEY') der = spkiFromPkcs1(body);
        else if (type === 'CERTIFICATE') {
          der = spkiFromCertificate(body);
          notes.push('Used the public key inside the certificate. Its validity dates and issuer were not checked.');
        } else return { ok: false, error: `A PEM block of type “${type}” is not a public key. Paste BEGIN PUBLIC KEY, BEGIN RSA PUBLIC KEY or BEGIN CERTIFICATE.` };
      } catch {
        return { ok: false, error: 'The certificate could not be parsed. Copy it again, including both BEGIN and END lines.' };
      }
    } else if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed) && trimmed.length > 60) {
      try {
        der = base64ToBytes(trimmed) as Uint8Array<ArrayBuffer>;
      } catch {
        return { ok: false, error: 'The key is not valid Base64.' };
      }
      notes.push('No PEM header was found, so the text was read as a Base64 SubjectPublicKeyInfo.');
    } else {
      return { ok: false, error: `${alg} needs ${needs(spec)} as PEM (starting with -----BEGIN PUBLIC KEY-----) or as a JWK. A plain text secret only works with HS256, HS384 and HS512.` };
    }

    try {
      const key = await crypto.subtle.importKey('spki', der, spec.import, false, ['verify']);
      const modulus = (key.algorithm as RsaHashedKeyAlgorithm).modulusLength;
      if (spec.kind === 'rsa' && modulus && modulus < 2048) {
        notes.push(`This RSA key is ${modulus} bits; RFC 7518 requires at least 2048.`);
      }
      return { ok: true, key, notes };
    } catch (e) {
      if (spec.kind === 'okp' && (e as Error).name === 'NotSupportedError') {
        return { ok: false, error: 'This browser’s Web Crypto does not support Ed25519 yet, so EdDSA tokens cannot be checked here.' };
      }
      return { ok: false, error: `${alg} needs ${needs(spec)}, but this is ${describeSpki(der)}.` };
    }
  }

  async function verify(): Promise<void> {
    const seq = ++verifySeq;
    const stale = () => seq !== verifySeq;
    const text = keyText();

    if (!current) {
      renderVerify('', 'Not checked', 'Paste a token, then add its key here to check the signature.');
      return;
    }
    const { alg, sig, signingInput, kid } = current;
    const spec = SPECS[alg];

    if (alg === 'none') {
      renderVerify('warn', 'Unsecured', 'alg is “none”, so there is no signature to check. Servers should reject such tokens unless they expect them.');
      sigInfoEl.textContent = sig ? `${sigSize()}, but alg is none` : 'none (unsecured JWT)';
      return;
    }
    if (!spec) {
      renderVerify('', 'Not checked', `Checking ${alg || 'a token without an alg'} is not supported here. Supported: HS256/384/512, RS256/384/512, PS256/384/512, ES256/384/512 and EdDSA (Ed25519).`);
      sigInfoEl.textContent = `${sigSize()}, not checked`;
      return;
    }
    if (!sig) {
      renderVerify('danger', 'Missing', `The signature segment is empty, but alg is ${alg}. A server should reject this token.`);
      sigInfoEl.textContent = 'empty';
      return;
    }
    if (text.trim() === '') {
      const what = spec.kind === 'hmac' ? 'the shared secret' : 'the issuer’s public key';
      renderVerify('', 'Not checked', `Add ${what} to check this ${alg} signature.`);
      sigInfoEl.textContent = `${sigSize()}, not checked`;
      return;
    }

    let key: CryptoKey;
    let notes: string[];
    if (spec.kind === 'hmac') {
      const secret = hmacSecret(text, spec.bits, alg);
      if ('error' in secret) {
        renderVerify('warn', 'Key problem', secret.error);
        sigInfoEl.textContent = `${sigSize()}, not checked`;
        return;
      }
      notes = secret.notes;
      try {
        key = await crypto.subtle.importKey('raw', secret.bytes, { name: 'HMAC', hash: spec.hash }, false, ['verify']);
      } catch {
        if (stale()) return;
        renderVerify('warn', 'Key problem', 'The browser refused this secret as an HMAC key.');
        return;
      }
    } else {
      const res = await importAsymmetric(text, spec, alg, kid);
      if (stale()) return;
      if (!res.ok) {
        renderVerify('warn', 'Key problem', res.error);
        sigInfoEl.textContent = `${sigSize()}, not checked`;
        return;
      }
      key = res.key;
      notes = res.notes;
    }

    if (spec.kind === 'ec' && sig.length !== spec.sigLen) {
      if (stale()) return;
      const der = sig[0] === 0x30 ? ', which looks like DER encoding; JWS uses the raw r and s values joined together' : '';
      renderVerify('danger', 'Invalid signature', `${alg} signatures are ${spec.sigLen} bytes, but this one is ${sig.length}${der}.`, notes);
      sigInfoEl.textContent = `${sigSize()}, invalid`;
      return;
    }

    let valid = false;
    try {
      const algo = spec.kind === 'hmac' ? { name: 'HMAC' } : spec.verify;
      valid = await crypto.subtle.verify(algo, key, sig, signingInput);
    } catch {
      valid = false;
    }
    if (stale()) return;
    if (valid) {
      const what = spec.kind === 'hmac' ? 'secret' : 'public key';
      renderVerify('ok', 'Signature verified', `The ${alg} signature matches this ${what}, so the header and payload have not been altered since signing.`, notes);
      sigInfoEl.textContent = `${sigSize()}, verified`;
    } else {
      renderVerify('danger', 'Invalid signature', 'The signature does not match this key. Either the key is not the one that signed the token, or the token was changed after signing.', notes);
      sigInfoEl.textContent = `${sigSize()}, invalid`;
    }
  }

  // ------------------------------------------------------------------ sample

  function showSampleNote(on: boolean): void {
    isSample = on;
    sampleNote.hidden = !on;
  }

  /** Leaving the sample: the demo secret goes too, unless the user has edited it. */
  function leaveSample(): void {
    if (!isSample) return;
    showSampleNote(false);
    if (keyIsSample) {
      keyInput.value = '';
      keyIsSample = false;
    }
  }

  /** A real HS256 token signed with the public demo secret, times relative to now. */
  async function sampleToken(): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload = {
      iss: 'https://auth.sample.invalid',
      sub: 'user_4821',
      aud: 'privacykit-demo',
      name: 'Sample Person',
      scope: 'reports:read invoices:write',
      iat: nowSec - 7_200,
      nbf: nowSec - 7_200,
      exp: nowSec + 22 * 3_600,
    };
    const signingInput = `${textToBase64(JSON.stringify(header), true)}.${textToBase64(JSON.stringify(payload), true)}`;
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(SAMPLE_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput)));
    return `${signingInput}.${bytesToBase64(sig, true)}`;
  }

  async function loadSample(): Promise<void> {
    let token: string;
    try {
      token = await sampleToken();
    } catch {
      return; // No Web Crypto (insecure context): leave the empty state.
    }
    input.value = token;
    b64Box.checked = false;
    keyInput.value = SAMPLE_SECRET;
    keyIsSample = true;
    showSampleNote(true);
    decode();
  }

  // ------------------------------------------------------------------ wiring

  onInput(input, () => {
    leaveSample();
    decode();
  }, 150);

  // While the sample shows, a paste or keystroke replaces it outright.
  input.addEventListener('paste', (e) => {
    if (!isSample) return;
    const text = e.clipboardData?.getData('text/plain');
    if (text === undefined) return;
    e.preventDefault();
    input.value = text;
    leaveSample();
    decode();
  });

  input.addEventListener('beforeinput', (e) => {
    if (!isSample || e.inputType === 'insertFromPaste') return;
    if (!e.inputType.startsWith('insert') && !e.inputType.startsWith('delete')) return;
    e.preventDefault();
    let next = '';
    if (e.inputType === 'insertText' || e.inputType === 'insertReplacementText') next = e.data ?? '';
    else if (e.inputType === 'insertFromDrop') next = e.dataTransfer?.getData('text/plain') ?? '';
    input.value = next;
    leaveSample();
    decode();
  });

  onInput(keyInput, () => {
    keyIsSample = false;
    void verify();
  }, 150);

  b64Box.addEventListener('change', () => void verify());

  keyClearBtn.addEventListener('click', () => {
    keyInput.value = '';
    keyIsSample = false;
    void verify();
    keyInput.focus();
  });

  sampleBtn.addEventListener('click', () => {
    void loadSample().then(() => input.focus());
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    leaveSample();
    reset();
    input.focus();
  });

  if (input.value.trim() === '') void loadSample();
  else decode();
}
