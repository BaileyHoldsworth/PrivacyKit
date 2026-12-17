/** Just enough DER parsing to read an X.509 certificate's subject, issuer and validity. */

interface Tlv {
  tag: number;
  start: number; // start of contents
  end: number; // end of contents
}

function readTlv(b: Uint8Array, pos: number): Tlv {
  const tag = b[pos]!;
  let len = b[pos + 1]!;
  let p = pos + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4) throw new Error('length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[p++]!;
  }
  if (p + len > b.length) throw new Error('overrun');
  return { tag, start: p, end: p + len };
}

function children(b: Uint8Array, t: Tlv): Tlv[] {
  const out: Tlv[] = [];
  let p = t.start;
  while (p < t.end) {
    const c = readTlv(b, p);
    out.push(c);
    p = c.end;
  }
  return out;
}

const OIDS: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '1.2.840.113549.1.9.1': 'emailAddress',
};

function oid(b: Uint8Array, t: Tlv): string {
  const bytes = b.subarray(t.start, t.end);
  const parts: number[] = [Math.floor(bytes[0]! / 40), bytes[0]! % 40];
  let v = 0;
  for (let i = 1; i < bytes.length; i++) {
    v = v * 128 + (bytes[i]! & 0x7f);
    if (!(bytes[i]! & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join('.');
}

function str(b: Uint8Array, t: Tlv): string {
  const bytes = b.subarray(t.start, t.end);
  if (t.tag === 0x1e) {
    let s = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i]! << 8) | bytes[i + 1]!);
    return s;
  }
  return new TextDecoder().decode(bytes);
}

function name(b: Uint8Array, t: Tlv): string {
  const parts: string[] = [];
  for (const set of children(b, t)) {
    for (const atv of children(b, set)) {
      const [o, v] = children(b, atv);
      if (!o || !v) continue;
      const id = oid(b, o);
      parts.push(`${OIDS[id] ?? id}=${str(b, v)}`);
    }
  }
  return parts.join(', ');
}

function time(b: Uint8Array, t: Tlv): Date | null {
  const s = new TextDecoder().decode(b.subarray(t.start, t.end));
  const m = t.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s) : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s);
  if (!m) return null;
  let year = Number(m[1]);
  if (t.tag === 0x17) year += year < 50 ? 2000 : 1900;
  return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
}

export interface CertInfo {
  subject: string;
  issuer: string;
  notBefore: Date | null;
  notAfter: Date | null;
  selfSigned: boolean;
}

export function parseCert(der: Uint8Array): CertInfo | null {
  try {
    const cert = readTlv(der, 0);
    const tbs = children(der, cert)[0]!;
    const f = children(der, tbs);
    let i = 0;
    if (f[0]!.tag === 0xa0) i = 1; // explicit version
    const issuer = f[i + 2]!;
    const validity = children(der, f[i + 3]!);
    const subject = f[i + 4]!;
    const s = name(der, subject);
    const iss = name(der, issuer);
    return { subject: s, issuer: iss, notBefore: time(der, validity[0]!), notAfter: time(der, validity[1]!), selfSigned: s === iss };
  } catch {
    return null;
  }
}

export async function fingerprint(der: Uint8Array, alg: 'SHA-256' | 'SHA-1'): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest(alg, der as Uint8Array<ArrayBuffer>));
  return Array.from(h, (x) => x.toString(16).toUpperCase().padStart(2, '0')).join(':');
}
