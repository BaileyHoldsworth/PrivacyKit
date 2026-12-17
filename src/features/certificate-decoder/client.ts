import { $, onInput, wireDropzone } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { bytesToBase64 } from '../../lib/bytes';
import {
  CURVES,
  DerError,
  commonName,
  decodeCertificate,
  ecdsaDerToRaw,
  equalBytes,
  extractFromBytes,
  extractFromText,
  formatName,
  hexColon,
  toPem,
  type Block,
  type Certificate,
} from './x509';

/*
 * Certificate decoder UI. x509.ts does the parsing; this file computes
 * fingerprints and verifies signatures with crypto.subtle, links pasted
 * certificates into a chain and renders the result.
 */

export const MAX_CERTS = 50;
const DAY = 86_400_000;

type Verdict = { ok: true } | { ok: false; reason: string } | { skipped: string };

const HASH_OF: Record<string, string> = {
  'SHA-1 with RSA': 'SHA-1',
  'SHA-256 with RSA': 'SHA-256',
  'SHA-384 with RSA': 'SHA-384',
  'SHA-512 with RSA': 'SHA-512',
  'ECDSA with SHA-1': 'SHA-1',
  'ECDSA with SHA-256': 'SHA-256',
  'ECDSA with SHA-384': 'SHA-384',
  'ECDSA with SHA-512': 'SHA-512',
};

/** Check `child`'s signature with `issuer`'s public key using the Web Crypto API. */
export async function verifySignature(child: Certificate, issuer: Certificate): Promise<Verdict> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return { skipped: 'this browser has no Web Crypto API here' };
  const spki = issuer.der.subarray(issuer.publicKey.spki[0], issuer.publicKey.spki[1]) as BufferSource;
  const tbs = child.der.subarray(child.tbs[0], child.tbs[1]) as BufferSource;
  const sigBytes = child.signatureValue as BufferSource;
  const sig = child.signature;
  const key = issuer.publicKey;
  try {
    if (sig.pss) {
      if (key.algorithm !== 'RSA') return { ok: false, reason: 'an RSA-PSS signature needs an RSA issuer key' };
      const k = await subtle.importKey('spki', spki, { name: 'RSA-PSS', hash: sig.pss.hash }, false, ['verify']);
      return (await subtle.verify({ name: 'RSA-PSS', saltLength: sig.pss.saltLength }, k, sigBytes, tbs)) ? { ok: true } : { ok: false, reason: 'the signature does not match' };
    }
    const hash = HASH_OF[sig.name];
    if (sig.name.endsWith('with RSA') && hash) {
      if (key.algorithm !== 'RSA') return { ok: false, reason: 'an RSA signature needs an RSA issuer key' };
      const k = await subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash }, false, ['verify']);
      return (await subtle.verify('RSASSA-PKCS1-v1_5', k, sigBytes, tbs)) ? { ok: true } : { ok: false, reason: 'the signature does not match' };
    }
    if (sig.name.startsWith('ECDSA') && hash) {
      const curve = key.curveOid ? CURVES[key.curveOid] : undefined;
      if (key.algorithm !== 'EC') return { ok: false, reason: 'an ECDSA signature needs an EC issuer key' };
      if (!curve?.webcrypto) return { skipped: `browsers cannot verify signatures on ${curve?.name ?? 'this curve'}` };
      const k = await subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: curve.webcrypto }, false, ['verify']);
      const raw = ecdsaDerToRaw(child.signatureValue, Math.ceil(curve.bits / 8)) as BufferSource;
      return (await subtle.verify({ name: 'ECDSA', hash }, k, raw, tbs)) ? { ok: true } : { ok: false, reason: 'the signature does not match' };
    }
    if (sig.name === 'Ed25519') {
      const k = await subtle.importKey('spki', spki, { name: 'Ed25519' }, false, ['verify']);
      return (await subtle.verify({ name: 'Ed25519' }, k, sigBytes, tbs)) ? { ok: true } : { ok: false, reason: 'the signature does not match' };
    }
    return { skipped: `${sig.name} signatures cannot be checked in a browser` };
  } catch (e) {
    if (e instanceof DerError) return { ok: false, reason: 'the signature is malformed' };
    return { skipped: `this browser could not check a ${sig.name} signature` };
  }
}

/** Index of the certificate in `all` that issued all[i], or -1. Name match first, then key identifiers. */
export function findIssuer(all: Certificate[], i: number): number {
  const c = all[i]!;
  if (c.selfIssued) return i;
  let fallback = -1;
  for (let j = 0; j < all.length; j++) {
    if (j === i || !equalBytes(all[j]!.subjectDer, c.issuerDer)) continue;
    if (!c.aki || !all[j]!.ski || c.aki === all[j]!.ski) return j;
    fallback = j;
  }
  return fallback;
}

async function sha(alg: 'SHA-1' | 'SHA-256', data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest(alg, data as BufferSource));
}

// ------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="certificate-decoder"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#crt-input', root)!;
  const drop = $('#crt-drop', root)!;
  const clearBtn = $<HTMLButtonElement>('#crt-clear', root)!;
  const status = $('#crt-status', root)!;
  const chainBox = $('#crt-chain', root)!;
  const chainList = $<HTMLOListElement>('#crt-chain-list', root)!;
  const results = $('#crt-results', root)!;

  let runId = 0;
  const dateFmt = new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const fmtDate = (d: Date) => `${dateFmt.format(d)} UTC`;
  const n = (x: number) => x.toLocaleString('en-AU');

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function copyButton(label: string, get: () => string): HTMLButtonElement {
    const b = el('button', 'btn btn-ghost btn-sm', label);
    b.type = 'button';
    b.addEventListener('click', () => void copyText(get()));
    return b;
  }

  function role(c: Certificate): string {
    if (c.selfIssued) return 'Root CA (self-signed)';
    if (c.basicConstraints?.ca) return 'Intermediate CA';
    return 'End-entity (leaf)';
  }

  function validityBlock(c: Certificate, now: number): HTMLElement {
    const box = el('div', 'crt-validity');
    const days = Math.floor((c.notAfter.getTime() - now) / DAY);
    const num = el('span', 'crt-days');
    const text = el('span', 'crt-days-text');
    if (c.notBefore.getTime() > now) {
      num.textContent = n(Math.ceil((c.notBefore.getTime() - now) / DAY));
      text.textContent = 'days until it becomes valid';
      box.classList.add('crt-warn');
    } else if (days < 0) {
      num.textContent = n(-days);
      text.textContent = `day${days === -1 ? '' : 's'} since it expired`;
      box.classList.add('crt-bad');
    } else {
      num.textContent = n(days);
      text.textContent = `day${days === 1 ? '' : 's'} left`;
      if (days < 30) box.classList.add('crt-warn');
    }
    box.append(num, text);
    return box;
  }

  function row(dl: HTMLElement, label: string, value: string | string[] | Node, extra?: Node): void {
    if (Array.isArray(value) && value.length === 0) return;
    const dt = el('dt', undefined, label);
    const dd = el('dd');
    if (Array.isArray(value)) {
      if (value.length > 6) {
        const details = el('details');
        details.append(el('summary', undefined, `${n(value.length)} entries`));
        const ul = el('ul', 'crt-list');
        value.forEach((v) => ul.append(el('li', undefined, v)));
        details.append(ul);
        dd.append(details);
      } else {
        const ul = el('ul', 'crt-list');
        value.forEach((v) => ul.append(el('li', undefined, v)));
        dd.append(ul);
      }
    } else if (typeof value === 'string') {
      dd.textContent = value;
    } else {
      dd.append(value);
    }
    if (extra) dd.append(extra);
    dl.append(dt, dd);
  }

  function code(text: string): HTMLElement {
    return el('code', 'crt-code', text);
  }

  async function renderCert(c: Certificate, index: number, now: number, id: number): Promise<HTMLElement> {
    const card = el('section', 'crt-card');
    card.setAttribute('aria-label', `Certificate ${index + 1}`);
    const head = el('div', 'crt-head');
    const title = el('p', 'crt-title');
    title.append(el('span', 'crt-num', `Certificate ${index + 1}`), el('strong', undefined, commonName(c.subject) ?? '(no common name)'));
    head.append(title, el('span', 'crt-role', role(c)));
    card.append(head, validityBlock(c, now));

    const dl = el('dl', 'crt-fields');
    row(dl, 'Subject', formatName(c.subject) || '(empty)');
    row(dl, 'Issuer', formatName(c.issuer) || '(empty)');
    row(dl, 'Valid from', fmtDate(c.notBefore));
    row(dl, 'Valid until', fmtDate(c.notAfter));
    row(dl, 'Lifetime', `${n(Math.round((c.notAfter.getTime() - c.notBefore.getTime()) / DAY))} days`);
    const sans = c.san.map((g) => (g.type === 'DNS' ? g.value : `${g.type}: ${g.value}`));
    row(dl, 'Subject alternative names', sans);
    row(dl, 'Public key', c.publicKey.description);
    row(dl, 'Signature algorithm', c.signature.pss ? `${c.signature.name}, salt length ${c.signature.pss.saltLength}` : c.signature.name);
    row(dl, 'Serial number', code(c.serialHex + (c.serialDecimal ? ` (${c.serialDecimal})` : '')));
    row(dl, 'Version', `${c.version}${c.version === 3 ? '' : ' (no extensions allowed before version 3)'}`);
    if (c.keyUsage.length) row(dl, 'Key usage', c.keyUsage.join(', '));
    if (c.extKeyUsage.length) row(dl, 'Extended key usage', c.extKeyUsage.join(', '));
    if (c.basicConstraints) {
      row(dl, 'Basic constraints', c.basicConstraints.ca ? `CA: yes${c.basicConstraints.pathLen !== undefined ? `, path length ${c.basicConstraints.pathLen}` : ''}` : 'CA: no');
    }
    if (c.ski) row(dl, 'Subject key identifier', code(c.ski));
    if (c.aki) row(dl, 'Authority key identifier', code(c.aki));
    row(dl, 'CRL distribution points', c.crl);
    row(dl, 'OCSP responder', c.ocsp);
    row(dl, 'CA issuers', c.caIssuers);
    row(dl, 'Certificate policies', c.policies.map((p) => (p.name === p.oid ? p.oid : `${p.name} (${p.oid})`)));
    if (c.scts) row(dl, 'Signed certificate timestamps', `${c.scts.length} embedded${c.scts.length ? `, logged ${c.scts.map((s) => fmtDate(s.timestamp)).join('; ')}` : ''}`);
    if (c.mustStaple) row(dl, 'OCSP Must-Staple', 'Yes: browsers expect a stapled OCSP response');
    const shown = new Set(['2.5.29.17', '2.5.29.15', '2.5.29.37', '2.5.29.19', '2.5.29.14', '2.5.29.35', '2.5.29.31', '1.3.6.1.5.5.7.1.1', '2.5.29.32', '1.3.6.1.4.1.11129.2.4.2', '1.3.6.1.5.5.7.1.24']);
    const other = c.extensions.filter((e) => !shown.has(e.oid)).map((e) => `${e.name}${e.name === e.oid ? '' : ` (${e.oid})`}${e.critical ? ', critical' : ''}`);
    row(dl, 'Other extensions', other);
    const critical = c.extensions.filter((e) => e.critical && shown.has(e.oid)).map((e) => e.name);
    row(dl, 'Marked critical', critical);

    const [s256, s1, spkiHash] = await Promise.all([
      sha('SHA-256', c.der),
      sha('SHA-1', c.der),
      sha('SHA-256', c.der.subarray(c.publicKey.spki[0], c.publicKey.spki[1])),
    ]);
    if (id !== runId) return card;
    const fp256 = hexColon(s256, true);
    const fp1 = hexColon(s1, true);
    const pin = bytesToBase64(spkiHash);
    row(dl, 'SHA-256 fingerprint', code(fp256), copyButton('Copy', () => fp256));
    row(dl, 'SHA-1 fingerprint', code(fp1), copyButton('Copy', () => fp1));
    row(dl, 'Public key pin (SPKI SHA-256)', code(pin), copyButton('Copy', () => pin));
    card.append(dl);

    const actions = el('div', 'action-row');
    actions.append(copyButton('Copy as PEM', () => toPem(c.der)));
    card.append(actions);
    return card;
  }

  function errorCard(block: Block, index: number): HTMLElement {
    const card = el('section', 'crt-card crt-error-card');
    card.setAttribute('aria-label', `Block ${index + 1}`);
    card.append(el('p', 'crt-title', `Block ${index + 1}`), el('p', 'field-error', block.error ?? 'Could not read this block.'));
    return card;
  }

  async function renderChain(certs: Certificate[], id: number): Promise<void> {
    chainBox.hidden = certs.length < 2;
    chainList.replaceChildren();
    if (certs.length < 2) return;
    const issuers = certs.map((_, i) => findIssuer(certs, i));
    // Start from a certificate nobody else claims as issuer (the leaf), else the first.
    const used = new Set(issuers.filter((j, i) => j !== i && j >= 0));
    let at = certs.findIndex((_, i) => !used.has(i));
    if (at < 0) at = 0;
    const seen = new Set<number>();
    const items: { li: HTMLLIElement; child: number; issuer: number }[] = [];
    while (at >= 0 && !seen.has(at)) {
      seen.add(at);
      const c = certs[at]!;
      const li = el('li', 'crt-link');
      const j = issuers[at]!;
      const name = commonName(c.subject) ?? `certificate ${at + 1}`;
      li.append(el('strong', undefined, name), ` (certificate ${at + 1}) `);
      if (j === at) li.append('is a self-signed root. ');
      else if (j >= 0) li.append(`was issued by ${commonName(certs[j]!.subject) ?? 'the next certificate'} (certificate ${j + 1}). `);
      else li.append(`was issued by ${commonName(c.issuer) ?? 'a CA'}, which is not in what you pasted. `);
      const verdict = el('span', 'crt-verdict');
      li.append(verdict);
      chainList.append(li);
      if (j >= 0) items.push({ li, child: at, issuer: j });
      at = j === at ? -1 : j;
    }
    const left = certs.map((_, i) => i).filter((i) => !seen.has(i));
    if (left.length) chainList.append(el('li', 'crt-link', `Not part of this chain: certificate${left.length === 1 ? '' : 's'} ${left.map((i) => i + 1).join(', ')}.`));
    for (const it of items) {
      const v = await verifySignature(certs[it.child]!, certs[it.issuer]!);
      if (id !== runId) return;
      const span = it.li.querySelector('.crt-verdict')!;
      if ('skipped' in v) span.replaceChildren(el('span', 'crt-muted', `Signature not checked: ${v.skipped}.`));
      else if (v.ok) span.replaceChildren(el('span', 'badge badge-ok', 'Signature verified'));
      else span.replaceChildren(el('span', 'badge badge-danger', 'Signature check failed'), ` ${v.reason}.`);
    }
  }

  async function update(blocks: Block[]): Promise<void> {
    const id = ++runId;
    const now = Date.now();
    const limited = blocks.slice(0, MAX_CERTS);
    const certs: Certificate[] = [];
    const cards: Promise<HTMLElement>[] = [];
    limited.forEach((b, i) => {
      if (!b.der) {
        cards.push(Promise.resolve(errorCard(b, i)));
        return;
      }
      try {
        const c = decodeCertificate(b.der);
        certs.push(c);
        cards.push(renderCert(c, certs.length - 1, now, id));
      } catch (e) {
        cards.push(Promise.resolve(errorCard({ ...b, error: e instanceof DerError ? `Could not decode: ${e.message}` : 'Could not decode this certificate.' }, i)));
      }
    });
    const built = await Promise.all(cards);
    if (id !== runId) return;
    results.classList.toggle('crt-many', built.length > 8);
    results.replaceChildren(...built);
    if (!blocks.length) status.textContent = 'Paste a PEM certificate or drop a certificate file to decode it.';
    else {
      const bad = limited.length - certs.length;
      status.textContent = `${certs.length} certificate${certs.length === 1 ? '' : 's'} decoded${bad ? `, ${bad} block${bad === 1 ? '' : 's'} could not be read` : ''}${blocks.length > MAX_CERTS ? `; only the first ${MAX_CERTS} are shown` : ''}.`;
    }
    await renderChain(certs, id);
  }

  onInput(input, () => void update(extractFromText(input.value)), 250);

  wireDropzone(
    drop,
    (files) => {
      void (async () => {
        const blocks: Block[] = [];
        const texts: string[] = [];
        for (const f of files) {
          if (f.size > 2_000_000) {
            blocks.push({ label: f.name, error: `${f.name} is ${Math.round(f.size / 1e6)} MB, far larger than any certificate file.` });
            continue;
          }
          const bytes = new Uint8Array(await f.arrayBuffer());
          if (bytes.length === 0) {
            blocks.push({ label: f.name, error: `${f.name} is empty.` });
            continue;
          }
          const found = extractFromBytes(bytes);
          blocks.push(...found);
          for (const b of found) if (b.der) texts.push(toPem(b.der));
        }
        // Show what was loaded as PEM text, so it can be copied or edited.
        if (texts.length) input.value = texts.join('');
        await update(blocks);
      })();
    },
    '.pem,.crt,.cer,.der,.cert,application/x-x509-ca-cert,application/pkix-cert'
  );

  clearBtn.addEventListener('click', () => {
    input.value = '';
    void update([]);
    input.focus();
  });

  clearBtn.disabled = false;
  void update(extractFromText(input.value));
}
