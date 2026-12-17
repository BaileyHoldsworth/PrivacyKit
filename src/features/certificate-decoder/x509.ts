/*
 * A small DER parser and X.509 v1-v3 certificate decoder (RFC 5280). Pure
 * functions with no DOM, so the same code runs in tests. It reads, it never
 * trusts: every length is bounds-checked and malformed input throws a
 * DerError with a readable message.
 */

export class DerError extends Error {}

export interface Node {
  /** Identifier octet (class, constructed bit and low tag number). */
  tag: number;
  cls: number;
  constructed: boolean;
  /** Tag number (handles high-tag-number form). */
  num: number;
  /** Offset of the identifier octet. */
  start: number;
  /** Offset of the first content byte. */
  cs: number;
  /** Offset one past the last content byte. */
  end: number;
  children: Node[];
}

const MAX_DEPTH = 40;

function readNode(buf: Uint8Array, at: number, limit: number, depth: number): Node {
  if (depth > MAX_DEPTH) throw new DerError('The structure is nested too deeply to be a certificate.');
  if (at >= limit) throw new DerError('The data ends in the middle of a field.');
  const tag = buf[at]!;
  let p = at + 1;
  let num = tag & 0x1f;
  if (num === 0x1f) {
    num = 0;
    let b: number;
    do {
      if (p >= limit) throw new DerError('The data ends inside a tag.');
      b = buf[p++]!;
      num = num * 128 + (b & 0x7f);
    } while (b & 0x80);
  }
  if (p >= limit) throw new DerError('The data ends before a length.');
  let len = buf[p++]!;
  if (len === 0x80) throw new DerError('Indefinite lengths are BER, not DER; this is not a DER certificate.');
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n > 4 || p + n > limit) throw new DerError('A length field is malformed.');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[p++]!;
  }
  const end = p + len;
  if (end > limit) throw new DerError('A field claims to be longer than the data that contains it (the file may be truncated).');
  const constructed = (tag & 0x20) !== 0;
  const node: Node = { tag, cls: tag >> 6, constructed, num, start: at, cs: p, end, children: [] };
  if (constructed) {
    let q = p;
    while (q < end) {
      const child = readNode(buf, q, end, depth + 1);
      node.children.push(child);
      q = child.end;
    }
  }
  return node;
}

/** Parse one DER element starting at `at` (children of constructed elements included). */
export function parseDer(buf: Uint8Array, at = 0, limit = buf.length): Node {
  return readNode(buf, at, limit, 0);
}

/** Parse primitive content (an OCTET STRING or BIT STRING body) as nested DER. */
function parseInner(buf: Uint8Array, n: Node, skip = 0): Node {
  return readNode(buf, n.cs + skip, n.end, 1);
}

const content = (buf: Uint8Array, n: Node) => buf.subarray(n.cs, n.end);

// ------------------------------------------------------------- Primitive values

export function oidToString(bytes: Uint8Array): string {
  if (bytes.length === 0) throw new DerError('Empty object identifier.');
  const parts: bigint[] = [];
  let v = 0n;
  for (const b of bytes) {
    v = (v << 7n) | BigInt(b & 0x7f);
    if (!(b & 0x80)) {
      parts.push(v);
      v = 0n;
    }
  }
  const first = parts.shift()!;
  const a = first < 40n ? 0n : first < 80n ? 1n : 2n;
  return [a, first - a * 40n, ...parts].join('.');
}

function readOid(buf: Uint8Array, n: Node): string {
  if (n.tag !== 0x06) throw new DerError('Expected an object identifier.');
  return oidToString(content(buf, n));
}

const latin1 = (b: Uint8Array) => String.fromCharCode(...b);

/** Decode the directory string types that appear in names and extensions. */
export function readString(buf: Uint8Array, n: Node): string {
  const b = content(buf, n);
  switch (n.tag) {
    case 0x0c: // UTF8String
      return new TextDecoder().decode(b);
    case 0x1e: {
      // BMPString, UTF-16BE
      let s = '';
      for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i]! << 8) | b[i + 1]!);
      return s;
    }
    case 0x1c: {
      // UniversalString, UTF-32BE
      let s = '';
      for (let i = 0; i + 3 < b.length; i += 4) s += String.fromCodePoint(((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0);
      return s;
    }
    default: // PrintableString, IA5String, T61String, VisibleString, NumericString
      return latin1(b);
  }
}

export function readTime(buf: Uint8Array, n: Node): Date {
  const s = latin1(content(buf, n));
  let m: RegExpExecArray | null;
  if (n.tag === 0x17 && (m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s))) {
    const yy = Number(m[1]);
    return new Date(Date.UTC(yy >= 50 ? 1900 + yy : 2000 + yy, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
  }
  if (n.tag === 0x18 && (m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.\d+)?Z$/.exec(s))) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  }
  throw new DerError(`Unreadable date "${s}".`);
}

export const hexColon = (b: Uint8Array, upper = false) => {
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(':');
  return upper ? h.toUpperCase() : h;
};

/** Unsigned magnitude of an INTEGER (drops the sign-padding zero byte). */
function intMagnitude(b: Uint8Array): Uint8Array {
  return b.length > 1 && b[0] === 0 ? b.subarray(1) : b;
}

function bitLength(b: Uint8Array): number {
  let i = 0;
  while (i < b.length && b[i] === 0) i++;
  if (i === b.length) return 0;
  return (b.length - i - 1) * 8 + (32 - Math.clz32(b[i]!));
}

// ------------------------------------------------------------- OID names

export const OID: Record<string, string> = {
  // Signature and key algorithms
  '1.2.840.113549.1.1.1': 'RSA',
  '1.2.840.113549.1.1.4': 'MD5 with RSA',
  '1.2.840.113549.1.1.5': 'SHA-1 with RSA',
  '1.2.840.113549.1.1.10': 'RSASSA-PSS',
  '1.2.840.113549.1.1.11': 'SHA-256 with RSA',
  '1.2.840.113549.1.1.12': 'SHA-384 with RSA',
  '1.2.840.113549.1.1.13': 'SHA-512 with RSA',
  '1.2.840.113549.1.1.14': 'SHA-224 with RSA',
  '1.2.840.10045.2.1': 'EC',
  '1.2.840.10045.4.1': 'ECDSA with SHA-1',
  '1.2.840.10045.4.3.1': 'ECDSA with SHA-224',
  '1.2.840.10045.4.3.2': 'ECDSA with SHA-256',
  '1.2.840.10045.4.3.3': 'ECDSA with SHA-384',
  '1.2.840.10045.4.3.4': 'ECDSA with SHA-512',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448',
  '1.2.840.10040.4.1': 'DSA',
  '1.2.840.10040.4.3': 'DSA with SHA-1',
  '2.16.840.1.101.3.4.3.2': 'DSA with SHA-256',
  '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384',
  '2.16.840.1.101.3.4.2.3': 'SHA-512',
  '1.3.14.3.2.26': 'SHA-1',
  // Name attributes
  '2.5.4.3': 'CN',
  '2.5.4.4': 'SN',
  '2.5.4.5': 'serialNumber',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.9': 'street',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '2.5.4.12': 'title',
  '2.5.4.15': 'businessCategory',
  '2.5.4.17': 'postalCode',
  '2.5.4.42': 'GN',
  '2.5.4.97': 'organizationIdentifier',
  '1.2.840.113549.1.9.1': 'emailAddress',
  '0.9.2342.19200300.100.1.25': 'DC',
  '0.9.2342.19200300.100.1.1': 'UID',
  '1.3.6.1.4.1.311.60.2.1.1': 'jurisdictionL',
  '1.3.6.1.4.1.311.60.2.1.2': 'jurisdictionST',
  '1.3.6.1.4.1.311.60.2.1.3': 'jurisdictionC',
  // Extensions
  '2.5.29.14': 'Subject Key Identifier',
  '2.5.29.15': 'Key Usage',
  '2.5.29.17': 'Subject Alternative Name',
  '2.5.29.18': 'Issuer Alternative Name',
  '2.5.29.19': 'Basic Constraints',
  '2.5.29.30': 'Name Constraints',
  '2.5.29.31': 'CRL Distribution Points',
  '2.5.29.32': 'Certificate Policies',
  '2.5.29.35': 'Authority Key Identifier',
  '2.5.29.36': 'Policy Constraints',
  '2.5.29.37': 'Extended Key Usage',
  '2.5.29.54': 'Inhibit anyPolicy',
  '1.3.6.1.5.5.7.1.1': 'Authority Information Access',
  '1.3.6.1.5.5.7.1.3': 'Qualified Certificate Statements',
  '1.3.6.1.5.5.7.1.24': 'TLS Feature (OCSP Must-Staple)',
  '1.3.6.1.4.1.11129.2.4.2': 'Embedded SCT list',
  '1.3.6.1.4.1.11129.2.4.3': 'CT precertificate poison',
  '1.3.6.1.4.1.311.21.7': 'Microsoft certificate template',
  '1.3.6.1.4.1.311.21.10': 'Microsoft application policies',
  // Extended key usages
  '1.3.6.1.5.5.7.3.1': 'TLS server authentication',
  '1.3.6.1.5.5.7.3.2': 'TLS client authentication',
  '1.3.6.1.5.5.7.3.3': 'Code signing',
  '1.3.6.1.5.5.7.3.4': 'Email protection (S/MIME)',
  '1.3.6.1.5.5.7.3.8': 'Time stamping',
  '1.3.6.1.5.5.7.3.9': 'OCSP signing',
  '2.5.29.37.0': 'Any extended key usage',
  '1.3.6.1.4.1.311.10.3.12': 'Microsoft document signing',
  // Certificate policies
  '2.23.140.1.1': 'Extended Validation (EV)',
  '2.23.140.1.2.1': 'Domain Validated (DV)',
  '2.23.140.1.2.2': 'Organization Validated (OV)',
  '2.23.140.1.2.3': 'Individual Validated (IV)',
  '2.23.140.1.4.1': 'Code signing (CA/Browser Forum)',
  '2.5.29.32.0': 'Any policy',
  // Access methods
  '1.3.6.1.5.5.7.48.1': 'OCSP',
  '1.3.6.1.5.5.7.48.2': 'CA Issuers',
};

export const CURVES: Record<string, { name: string; bits: number; webcrypto?: 'P-256' | 'P-384' | 'P-521' }> = {
  '1.2.840.10045.3.1.7': { name: 'P-256 (prime256v1)', bits: 256, webcrypto: 'P-256' },
  '1.3.132.0.34': { name: 'P-384 (secp384r1)', bits: 384, webcrypto: 'P-384' },
  '1.3.132.0.35': { name: 'P-521 (secp521r1)', bits: 521, webcrypto: 'P-521' },
  '1.3.132.0.10': { name: 'secp256k1', bits: 256 },
  '1.2.840.10045.3.1.1': { name: 'P-192 (prime192v1)', bits: 192 },
  '1.3.132.0.33': { name: 'P-224 (secp224r1)', bits: 224 },
  '1.3.36.3.3.2.8.1.1.7': { name: 'brainpoolP256r1', bits: 256 },
  '1.3.36.3.3.2.8.1.1.11': { name: 'brainpoolP384r1', bits: 384 },
};

export const oidName = (oid: string) => OID[oid] ?? oid;

// ------------------------------------------------------------- Certificate model

export interface NameAttr {
  oid: string;
  short: string;
  value: string;
}

export interface GeneralName {
  type: 'DNS' | 'IP' | 'email' | 'URI' | 'DirName' | 'RID' | 'otherName' | 'other';
  value: string;
}

export interface Extension {
  oid: string;
  name: string;
  critical: boolean;
  /** Offset range of the extnValue OCTET STRING content. */
  value: [number, number];
}

export interface SignatureAlg {
  oid: string;
  name: string;
  /** For RSASSA-PSS: hash name and salt length. */
  pss?: { hash: string; saltLength: number };
}

export interface PublicKey {
  algorithm: string;
  oid: string;
  bits: number;
  description: string;
  curveOid?: string;
  /** Offsets of the whole SubjectPublicKeyInfo element. */
  spki: [number, number];
  rsaExponent?: number;
}

export interface Certificate {
  der: Uint8Array;
  version: number;
  serialHex: string;
  serialDecimal?: string;
  signature: SignatureAlg;
  issuer: NameAttr[];
  issuerDer: Uint8Array;
  subject: NameAttr[];
  subjectDer: Uint8Array;
  notBefore: Date;
  notAfter: Date;
  publicKey: PublicKey;
  extensions: Extension[];
  san: GeneralName[];
  keyUsage: string[];
  extKeyUsage: string[];
  basicConstraints?: { ca: boolean; pathLen?: number };
  ski?: string;
  aki?: string;
  crl: string[];
  ocsp: string[];
  caIssuers: string[];
  policies: { oid: string; name: string }[];
  scts: { logId: string; timestamp: Date }[] | null;
  mustStaple: boolean;
  /** TBSCertificate bytes (what the issuer signed) and the raw signature. */
  tbs: [number, number];
  signatureValue: Uint8Array;
  selfIssued: boolean;
}

const KEY_USAGE = [
  'Digital signature',
  'Non-repudiation',
  'Key encipherment',
  'Data encipherment',
  'Key agreement',
  'Certificate signing',
  'CRL signing',
  'Encipher only',
  'Decipher only',
];

function readName(buf: Uint8Array, n: Node): NameAttr[] {
  if (n.tag !== 0x30) throw new DerError('Expected a distinguished name.');
  const out: NameAttr[] = [];
  for (const rdn of n.children) {
    for (const atv of rdn.children) {
      const [t, v] = atv.children;
      if (!t || !v) throw new DerError('A name attribute is incomplete.');
      const oid = readOid(buf, t);
      out.push({ oid, short: OID[oid] ?? oid, value: readString(buf, v) });
    }
  }
  return out;
}

/** "C=US, O=Example, CN=host" in encoded order, as `openssl x509 -text` prints it. */
export function formatName(attrs: NameAttr[]): string {
  return attrs.map((a) => `${a.short}=${a.value}`).join(', ');
}

export function commonName(attrs: NameAttr[]): string | undefined {
  const cn = attrs.filter((a) => a.short === 'CN').pop();
  return cn?.value ?? attrs.find((a) => a.short === 'O')?.value;
}

function formatIp(b: Uint8Array): string {
  if (b.length === 4) return Array.from(b).join('.');
  if (b.length === 16) {
    const groups: string[] = [];
    for (let i = 0; i < 16; i += 2) groups.push(((b[i]! << 8) | b[i + 1]!).toString(16));
    // Compress the longest run of zero groups, as RFC 5952 asks.
    let best = -1;
    let bestLen = 0;
    for (let i = 0; i < 8; ) {
      if (groups[i] !== '0') {
        i++;
        continue;
      }
      let j = i;
      while (j < 8 && groups[j] === '0') j++;
      if (j - i > bestLen && j - i > 1) {
        best = i;
        bestLen = j - i;
      }
      i = j;
    }
    if (best < 0) return groups.join(':');
    return `${groups.slice(0, best).join(':')}::${groups.slice(best + bestLen).join(':')}`;
  }
  return hexColon(b);
}

function readGeneralName(buf: Uint8Array, n: Node): GeneralName {
  if (n.cls !== 2) return { type: 'other', value: hexColon(content(buf, n)) };
  const b = content(buf, n);
  switch (n.num) {
    case 1:
      return { type: 'email', value: latin1(b) };
    case 2:
      return { type: 'DNS', value: latin1(b) };
    case 6:
      return { type: 'URI', value: latin1(b) };
    case 7:
      return { type: 'IP', value: formatIp(b) };
    case 4:
      return { type: 'DirName', value: n.children[0] ? formatName(readName(buf, n.children[0])) : '' };
    case 8:
      return { type: 'RID', value: oidToString(b) };
    case 0: {
      const oid = n.children[0] ? readOid(buf, n.children[0]) : '';
      return { type: 'otherName', value: oid };
    }
    default:
      return { type: 'other', value: hexColon(b) };
  }
}

function readAlgorithm(buf: Uint8Array, n: Node): SignatureAlg {
  const oidNode = n.children[0];
  if (!oidNode) throw new DerError('An algorithm identifier is empty.');
  const oid = readOid(buf, oidNode);
  const alg: SignatureAlg = { oid, name: oidName(oid) };
  if (oid === '1.2.840.113549.1.1.10') {
    // RSASSA-PSS-params: [0] hashAlgorithm, [1] maskGen, [2] saltLength; defaults SHA-1 and 20.
    let hash = 'SHA-1';
    let saltLength = 20;
    const params = n.children[1];
    for (const p of params?.children ?? []) {
      if (p.tag === 0xa0 && p.children[0]?.children[0]) hash = oidName(readOid(buf, p.children[0].children[0]));
      if (p.tag === 0xa2 && p.children[0]) saltLength = Number(BigInt('0x' + (Array.from(content(buf, p.children[0]), (x) => x.toString(16).padStart(2, '0')).join('') || '0')));
    }
    alg.pss = { hash, saltLength };
    alg.name = `RSASSA-PSS with ${hash}`;
  }
  return alg;
}

function readPublicKey(buf: Uint8Array, n: Node): PublicKey {
  const [algNode, keyNode] = n.children;
  if (!algNode || !keyNode || keyNode.tag !== 0x03) throw new DerError('The public key block is malformed.');
  const oid = readOid(buf, algNode.children[0]!);
  const base: PublicKey = { algorithm: oidName(oid), oid, bits: 0, description: oidName(oid), spki: [n.start, n.end] };
  if (oid === '1.2.840.113549.1.1.1' || oid === '1.2.840.113549.1.1.10') {
    const rsa = parseInner(buf, keyNode, 1);
    const [mod, exp] = rsa.children;
    if (!mod || !exp) throw new DerError('The RSA public key is malformed.');
    base.algorithm = 'RSA';
    base.bits = bitLength(intMagnitude(content(buf, mod)));
    const e = intMagnitude(content(buf, exp));
    base.rsaExponent = e.length <= 6 ? e.reduce((a, x) => a * 256 + x, 0) : undefined;
    base.description = `RSA ${base.bits}-bit${base.rsaExponent ? `, exponent ${base.rsaExponent}` : ''}`;
  } else if (oid === '1.2.840.10045.2.1') {
    const curveNode = algNode.children[1];
    const curveOid = curveNode?.tag === 0x06 ? readOid(buf, curveNode) : '';
    const curve = CURVES[curveOid];
    base.algorithm = 'EC';
    base.curveOid = curveOid;
    base.bits = curve?.bits ?? (content(buf, keyNode).length - 2) * 4;
    base.description = `ECDSA ${curve?.name ?? curveOid}`;
  } else if (oid === '1.3.101.112') {
    base.bits = 256;
    base.description = 'Ed25519 (256-bit)';
  } else if (oid === '1.3.101.113') {
    base.bits = 456;
    base.description = 'Ed448 (456-bit)';
  } else if (oid === '1.2.840.10040.4.1') {
    const p = algNode.children[1]?.children[0];
    base.bits = p ? bitLength(intMagnitude(content(buf, p))) : 0;
    base.description = `DSA ${base.bits}-bit`;
  }
  return base;
}

function decodeExtensions(buf: Uint8Array, cert: Certificate): void {
  for (const ext of cert.extensions) {
    const octet: Node = { tag: 0x04, cls: 0, constructed: false, num: 4, start: ext.value[0], cs: ext.value[0], end: ext.value[1], children: [] };
    let v: Node;
    try {
      v = parseInner(buf, octet);
    } catch {
      continue; // an undecodable extension is listed by name only
    }
    switch (ext.oid) {
      case '2.5.29.17':
        cert.san = v.children.map((g) => readGeneralName(buf, g));
        break;
      case '2.5.29.15': {
        const b = content(buf, v);
        const bits = b.subarray(1);
        cert.keyUsage = KEY_USAGE.filter((_, i) => i >> 3 < bits.length && bits[i >> 3]! & (0x80 >> (i & 7)));
        break;
      }
      case '2.5.29.37':
        cert.extKeyUsage = v.children.map((o) => oidName(readOid(buf, o)));
        break;
      case '2.5.29.19': {
        let ca = false;
        let pathLen: number | undefined;
        for (const c of v.children) {
          if (c.tag === 0x01) ca = buf[c.cs] !== 0;
          if (c.tag === 0x02) pathLen = content(buf, c).reduce((a, x) => a * 256 + x, 0);
        }
        cert.basicConstraints = { ca, pathLen };
        break;
      }
      case '2.5.29.14':
        cert.ski = hexColon(content(buf, v), true);
        break;
      case '2.5.29.35': {
        const kid = v.children.find((c) => c.tag === 0x80);
        if (kid) cert.aki = hexColon(content(buf, kid), true);
        break;
      }
      case '2.5.29.31': {
        const uris: string[] = [];
        const walk = (x: Node) => {
          if (x.tag === 0x86) uris.push(latin1(content(buf, x)));
          x.children.forEach(walk);
        };
        walk(v);
        cert.crl = uris;
        break;
      }
      case '1.3.6.1.5.5.7.1.1':
        for (const ad of v.children) {
          const [m, loc] = ad.children;
          if (!m || !loc) continue;
          const method = readOid(buf, m);
          const name = readGeneralName(buf, loc);
          if (name.type !== 'URI') continue;
          if (method === '1.3.6.1.5.5.7.48.1') cert.ocsp.push(name.value);
          else if (method === '1.3.6.1.5.5.7.48.2') cert.caIssuers.push(name.value);
        }
        break;
      case '2.5.29.32':
        cert.policies = v.children.filter((p) => p.children[0]).map((p) => {
          const oid = readOid(buf, p.children[0]!);
          return { oid, name: oidName(oid) };
        });
        break;
      case '1.3.6.1.4.1.11129.2.4.2': {
        // OCTET STRING holding a TLS-encoded SignedCertificateTimestampList (RFC 6962 section 3.3).
        const list = content(buf, v);
        const scts: { logId: string; timestamp: Date }[] = [];
        if (list.length >= 2) {
          const total = (list[0]! << 8) | list[1]!;
          let p = 2;
          const end = Math.min(list.length, 2 + total);
          while (p + 2 <= end) {
            const len = (list[p]! << 8) | list[p + 1]!;
            const sct = list.subarray(p + 2, p + 2 + len);
            if (sct.length >= 41) {
              const logId = bytesToB64(sct.subarray(1, 33));
              let ms = 0;
              for (let i = 33; i < 41; i++) ms = ms * 256 + sct[i]!;
              scts.push({ logId, timestamp: new Date(ms) });
            }
            p += 2 + len;
          }
        }
        cert.scts = scts;
        break;
      }
      case '1.3.6.1.5.5.7.1.24':
        cert.mustStaple = true;
        break;
    }
  }
}

function bytesToB64(b: Uint8Array): string {
  return btoa(String.fromCharCode(...b));
}

/** Decode one DER certificate. Throws DerError on anything malformed. */
export function decodeCertificate(der: Uint8Array): Certificate {
  const root = parseDer(der);
  if (root.tag !== 0x30 || root.end !== der.length) {
    if (root.tag === 0x30 && root.end < der.length) der = der.subarray(0, root.end);
    else throw new DerError('This does not start with a DER SEQUENCE, so it is not an X.509 certificate.');
  }
  const [tbs, sigAlg, sigVal] = root.children;
  if (!tbs || !sigAlg || !sigVal || tbs.tag !== 0x30 || sigVal.tag !== 0x03) {
    throw new DerError('The outer structure is not certificate, algorithm, signature. Is this a key or a certificate request instead?');
  }
  const f = [...tbs.children];
  let version = 1;
  if (f[0]?.tag === 0xa0) {
    const v = f.shift()!.children[0];
    version = (v ? (der[v.cs] ?? 0) : 0) + 1;
  }
  const [serialN, , issuerN, validityN, subjectN, spkiN, ...rest] = f;
  if (!serialN || serialN.tag !== 0x02 || !issuerN || !validityN || !subjectN || !spkiN) {
    throw new DerError('The certificate body is missing required fields.');
  }
  const serial = intMagnitude(content(der, serialN));
  const [nb, na] = validityN.children;
  if (!nb || !na) throw new DerError('The validity period is incomplete.');
  const cert: Certificate = {
    der,
    version,
    serialHex: hexColon(serial),
    serialDecimal: serial.length <= 8 ? BigInt('0x' + (Array.from(serial, (x) => x.toString(16).padStart(2, '0')).join('') || '0')).toString() : undefined,
    signature: readAlgorithm(der, sigAlg),
    issuer: readName(der, issuerN),
    issuerDer: der.subarray(issuerN.start, issuerN.end),
    subject: readName(der, subjectN),
    subjectDer: der.subarray(subjectN.start, subjectN.end),
    notBefore: readTime(der, nb),
    notAfter: readTime(der, na),
    publicKey: readPublicKey(der, spkiN),
    extensions: [],
    san: [],
    keyUsage: [],
    extKeyUsage: [],
    crl: [],
    ocsp: [],
    caIssuers: [],
    policies: [],
    scts: null,
    mustStaple: false,
    tbs: [tbs.start, tbs.end],
    signatureValue: der.subarray(sigVal.cs + 1, sigVal.end),
    selfIssued: false,
  };
  const extWrap = rest.find((n) => n.tag === 0xa3);
  for (const e of extWrap?.children[0]?.children ?? []) {
    const [idN, second, third] = e.children;
    if (!idN) continue;
    const critical = second?.tag === 0x01 ? der[second.cs] !== 0 : false;
    const valN = second?.tag === 0x04 ? second : third;
    if (!valN || valN.tag !== 0x04) continue;
    const oid = readOid(der, idN);
    cert.extensions.push({ oid, name: oidName(oid), critical, value: [valN.cs, valN.end] });
  }
  decodeExtensions(der, cert);
  cert.selfIssued = equalBytes(cert.issuerDer, cert.subjectDer);
  return cert;
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

// ------------------------------------------------------------- Input handling

export interface Block {
  der?: Uint8Array;
  error?: string;
  label: string;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/**
 * Find certificates in pasted text: PEM blocks of any certificate label, or
 * a bare Base64 body. Other PEM types are reported instead of ignored.
 */
export function extractFromText(text: string): Block[] {
  const blocks: Block[] = [];
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;
  let m: RegExpExecArray | null;
  let found = false;
  while ((m = re.exec(text))) {
    found = true;
    const label = m[1]!;
    if (!/CERTIFICATE$/.test(label) || /REQUEST/.test(label)) {
      blocks.push({
        label,
        error: /PRIVATE KEY/.test(label)
          ? `This is a ${label.toLowerCase()} block, not a certificate. Private keys should never be pasted into web pages; this one stayed in your browser.`
          : `This is a ${label.toLowerCase()} block, not a certificate.`,
      });
      continue;
    }
    // Skip RFC 7468 explanatory header lines such as "Proc-Type:" if present.
    const body = m[2]!.split(/\r?\n/).filter((l) => !/^[\w-]+:/.test(l.trim())).join('');
    try {
      blocks.push({ label, der: b64ToBytes(body) });
    } catch {
      blocks.push({ label, error: 'The Base64 inside this certificate block is damaged.' });
    }
  }
  if (!found) {
    const t = text.trim();
    if (/^[A-Za-z0-9+/=\s]+$/.test(t) && t.replace(/\s/g, '').length > 100) {
      try {
        blocks.push({ label: 'CERTIFICATE', der: b64ToBytes(t) });
      } catch {
        blocks.push({ label: 'CERTIFICATE', error: 'This looks like Base64 but does not decode.' });
      }
    } else if (t) {
      blocks.push({ label: 'TEXT', error: 'No certificate found. Paste PEM text starting with -----BEGIN CERTIFICATE-----, or drop a .pem, .crt, .cer or .der file.' });
    }
  }
  return blocks;
}

/** A dropped file may be DER (binary) or PEM (text). */
export function extractFromBytes(bytes: Uint8Array): Block[] {
  if (bytes.length > 0 && bytes[0] === 0x30) return [{ label: 'CERTIFICATE', der: bytes }];
  return extractFromText(new TextDecoder().decode(bytes));
}

/** RFC 7468 PEM text for a DER certificate. */
export function toPem(der: Uint8Array): string {
  const b64 = bytesToB64Long(der);
  return `-----BEGIN CERTIFICATE-----\n${(b64.match(/.{1,64}/g) ?? []).join('\n')}\n-----END CERTIFICATE-----\n`;
}

function bytesToB64Long(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * DER ECDSA-Sig-Value SEQUENCE { r, s } to the fixed-width r || s form the
 * Web Crypto API verifies.
 */
export function ecdsaDerToRaw(sig: Uint8Array, size: number): Uint8Array {
  const seq = parseDer(sig);
  const [r, s] = seq.children;
  if (!r || !s) throw new DerError('Bad ECDSA signature.');
  const out = new Uint8Array(size * 2);
  const put = (n: Node, at: number) => {
    let b = sig.subarray(n.cs, n.end);
    while (b.length > size && b[0] === 0) b = b.subarray(1);
    if (b.length > size) throw new DerError('Bad ECDSA signature.');
    out.set(b, at + size - b.length);
  };
  put(r, 0);
  put(s, size);
  return out;
}
