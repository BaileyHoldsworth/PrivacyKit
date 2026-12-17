/** SAML message extraction, decoding and summarising. Browser-only (DOMParser). */
import { inflateSync, unzlibSync } from 'fflate';

export class SamlError extends Error {}

export interface Extracted {
  param: 'SAMLRequest' | 'SAMLResponse' | null;
  value: string;
  relayState: string | null;
  sigAlg: string | null;
  signature: string | null;
  fromUrl: boolean;
}

/** Percent-decode without turning + into a space (it is a Base64 character). */
function pct(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    throw new SamlError('The value contains a malformed percent-escape (a % not followed by two hex digits), so it could not be URL-decoded.');
  }
}

export function extract(raw: string): Extracted {
  const input = raw.trim();
  const out: Extracted = { param: null, value: input, relayState: null, sigAlg: null, signature: null, fromUrl: false };
  const m = /(?:^|[?&\s])(SAMLRequest|SAMLResponse)=([^&\s]*)/.exec(input);
  if (m) {
    out.param = m[1] as Extracted['param'];
    out.value = pct(m[2]!);
    out.fromUrl = true;
    const get = (k: string) => {
      const r = new RegExp(`(?:^|[?&\\s])${k}=([^&\\s]*)`).exec(input);
      return r ? pct(r[1]!) : null;
    };
    out.relayState = get('RelayState');
    out.sigAlg = get('SigAlg');
    out.signature = get('Signature');
  } else if (/%[0-9a-f]{2}/i.test(input)) {
    out.value = pct(input);
  }
  // Form encoding turns + into a space; Base64 never contains spaces.
  out.value = out.value.replace(/ /g, '+');
  return out;
}

export interface Decoded {
  xml: string;
  binding: 'redirect' | 'post' | 'raw-xml';
  compressedBytes: number;
  xmlBytes: number;
  note?: string;
}

const MAX_INPUT = 4 * 1024 * 1024;
const MAX_XML = 8 * 1024 * 1024;

function b64ToBytes(s: string): Uint8Array {
  const clean = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const bad = clean.search(/[^A-Za-z0-9+/=]/);
  if (bad !== -1) {
    throw new SamlError(`“${clean[bad]}” at character ${bad + 1} is not Base64. Paste only the SAMLRequest or SAMLResponse value, or the whole URL or form body it came in.`);
  }
  const padded = clean.replace(/=+$/, '');
  if (padded.length % 4 === 1) throw new SamlError('The Base64 is one character too long or too short to be complete; part of the value is probably missing.');
  const bin = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function looksLikeXml(bytes: Uint8Array): boolean {
  let i = 0;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) i = 3;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x0a || bytes[i] === 0x0d || bytes[i] === 0x09)) i++;
  return bytes[i] === 0x3c; // <
}

function utf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
}

export function decodeValue(value: string, param: Extracted['param']): Decoded {
  if (value.length > MAX_INPUT) throw new SamlError('That is over 4 MB of text, far more than any SAML message; check what was pasted.');
  if (value.trimStart().startsWith('<')) {
    return { xml: value.trim(), binding: 'raw-xml', compressedBytes: 0, xmlBytes: new TextEncoder().encode(value).length };
  }
  if (!value.trim()) throw new SamlError('Nothing to decode yet.');
  const bytes = b64ToBytes(value);
  if (looksLikeXml(bytes)) {
    return { xml: utf8(bytes), binding: 'post', compressedBytes: 0, xmlBytes: bytes.length };
  }
  let inflated: Uint8Array | null = null;
  let note: string | undefined;
  try {
    inflated = inflateSync(bytes);
  } catch {
    try {
      inflated = unzlibSync(bytes);
      note = 'The data had a zlib header around the DEFLATE stream. The SAML Redirect binding specifies raw DEFLATE, so a strict service provider may reject this message.';
    } catch {
      inflated = null;
    }
  }
  if (!inflated || !looksLikeXml(inflated)) {
    throw new SamlError(
      `The value is valid Base64 (${bytes.length} bytes) but is neither XML nor DEFLATE-compressed XML. ${param ? '' : 'Check that you pasted the SAMLRequest or SAMLResponse value itself and not, say, the RelayState or Signature. '}It may also be encrypted at the transport level by a proxy.`
    );
  }
  if (inflated.length > MAX_XML) throw new SamlError('The compressed value expands to more than 8 MB, which no genuine SAML message does.');
  return { xml: utf8(inflated), binding: 'redirect', compressedBytes: bytes.length, xmlBytes: inflated.length, note };
}

// ---------- XML ----------

export function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) {
    const msg = (err.textContent ?? '').replace(/\s+/g, ' ').trim();
    throw new SamlError(`The decoded text is not well-formed XML: ${msg.slice(0, 200)}`);
  }
  return doc;
}

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;');

/** Indented serialisation that keeps prefixes, attribute order and text exactly. */
export function pretty(doc: Document): string {
  const lines: string[] = [];
  const walk = (node: Node, depth: number) => {
    const pad = '  '.repeat(depth);
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const attrs = Array.from(el.attributes)
        .map((a) => ` ${a.name}="${escAttr(a.value)}"`)
        .join('');
      const kids = Array.from(el.childNodes).filter((c) => !(c.nodeType === Node.TEXT_NODE && !(c.textContent ?? '').trim()));
      if (!kids.length) {
        lines.push(`${pad}<${el.tagName}${attrs}/>`);
      } else if (kids.length === 1 && kids[0]!.nodeType === Node.TEXT_NODE) {
        lines.push(`${pad}<${el.tagName}${attrs}>${escText((kids[0]!.textContent ?? '').trim())}</${el.tagName}>`);
      } else {
        lines.push(`${pad}<${el.tagName}${attrs}>`);
        for (const k of kids) walk(k, depth + 1);
        lines.push(`${pad}</${el.tagName}>`);
      }
    } else if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      const t = (node.textContent ?? '').trim();
      if (t) lines.push(pad + escText(t));
    } else if (node.nodeType === Node.COMMENT_NODE) {
      lines.push(`${pad}<!--${node.textContent ?? ''}-->`);
    }
  };
  walk(doc.documentElement, 0);
  return lines.join('\n');
}

// ---------- summary ----------

export const NS = {
  samlp: 'urn:oasis:names:tc:SAML:2.0:protocol',
  saml: 'urn:oasis:names:tc:SAML:2.0:assertion',
  ds: 'http://www.w3.org/2000/09/xmldsig#',
};

/** Direct or nested children by local name, any namespace. */
export function all(el: Element | Document, local: string): Element[] {
  return Array.from(el.getElementsByTagNameNS('*', local));
}

export function child(el: Element, local: string): Element | null {
  for (const c of Array.from(el.children)) if (c.localName === local) return c;
  return null;
}

export function text(el: Element | null | undefined): string | null {
  const t = el?.textContent?.trim();
  return t ? t : null;
}

export interface SignatureInfo {
  on: string;
  method: string | null;
  digest: string | null;
  referenceOk: boolean | null;
  certBase64: string | null;
}

export function signatures(doc: Document): SignatureInfo[] {
  return Array.from(doc.getElementsByTagNameNS(NS.ds, 'Signature')).map((sig) => {
    const parent = sig.parentElement;
    const parentId = parent?.getAttribute('ID') ?? null;
    const ref = all(sig, 'Reference')[0]?.getAttribute('URI') ?? null;
    return {
      on: parent ? parent.localName : 'document',
      method: all(sig, 'SignatureMethod')[0]?.getAttribute('Algorithm') ?? null,
      digest: all(sig, 'DigestMethod')[0]?.getAttribute('Algorithm') ?? null,
      referenceOk: ref === null || parentId === null ? null : ref === `#${parentId}` || ref === '',
      certBase64: text(all(sig, 'X509Certificate')[0])?.replace(/\s+/g, '') ?? null,
    };
  });
}

export function shortAlg(uri: string | null): string {
  if (!uri) return 'not stated';
  const m = /#(.+)$/.exec(uri);
  return m ? m[1]! : uri;
}
