import { $, onInput } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { formatBytes } from '../../lib/bytes';
import { extract, decodeValue, parseXml, pretty, signatures, shortAlg, all, child, text, SamlError, type Extracted, type Decoded, type SignatureInfo } from './saml';
import { parseCert, fingerprint } from './cert';
import { sampleRequestUrl, sampleResponse } from './samples';

const root = document.querySelector<HTMLElement>('[data-tool="saml-decoder"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#saml-input', root)!;
  const sampleResBtn = $<HTMLButtonElement>('#saml-sample-res', root)!;
  const sampleReqBtn = $<HTMLButtonElement>('#saml-sample-req', root)!;
  const clearBtn = $<HTMLButtonElement>('#saml-clear', root)!;
  const error = $('#saml-error', root)!;
  const stType = $('#saml-st-type', root)!;
  const stBinding = $('#saml-st-binding', root)!;
  const stSize = $('#saml-st-size', root)!;
  const stSig = $('#saml-st-sig', root)!;
  const notes = $('#saml-notes', root)!;
  const summary = $('#saml-summary', root)!;
  const attrsWrap = $('#saml-attrs-wrap', root)!;
  const attrs = $('#saml-attrs', root)!;
  const sigs = $('#saml-sigs', root)!;
  const xmlOut = $<HTMLTextAreaElement>('#saml-xml', root)!;
  const downloadBtn = $<HTMLButtonElement>('#saml-download', root)!;

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  let current: { doc: Document; ex: Extracted; dec: Decoded } | null = null;
  let sigHtml = '';
  let runId = 0;

  function rel(ms: number): string {
    const diff = ms - Date.now();
    const abs = Math.abs(diff);
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
      ['year', 365.25 * 864e5],
      ['month', 30.44 * 864e5],
      ['day', 864e5],
      ['hour', 36e5],
      ['minute', 6e4],
      ['second', 1e3],
    ];
    for (const [u, size] of units) if (abs >= size || u === 'second') return rtf.format(Math.round(diff / size), u);
    return '';
  }

  function when(v: string | null): string {
    if (!v) return '';
    const ms = Date.parse(v);
    if (Number.isNaN(ms)) return `<code>${esc(v)}</code> <span class="badge badge-warn">Unreadable date</span>`;
    return `<code>${esc(v)}</code> <span class="saml-rel">${esc(rel(ms))}</span>`;
  }

  function short(uri: string | null): string {
    if (!uri) return '';
    const m = /:([A-Za-z0-9-]+)$/.exec(uri);
    return m ? `${esc(m[1]!)} <small>${esc(uri)}</small>` : esc(uri);
  }

  function windowBadge(nb: string | null, noa: string | null): string {
    const now = Date.now();
    const a = nb ? Date.parse(nb) : NaN;
    const b = noa ? Date.parse(noa) : NaN;
    if (!Number.isNaN(a) && now < a) return '<span class="badge badge-warn">Not yet valid</span>';
    if (!Number.isNaN(b) && now >= b) return '<span class="badge badge-danger">Expired</span>';
    if (Number.isNaN(a) && Number.isNaN(b)) return '';
    return '<span class="badge badge-ok">Within its validity window now</span>';
  }

  function row(label: string, value: string): string {
    return value ? `<tr><th scope="row">${esc(label)}</th><td>${value}</td></tr>` : '';
  }

  const LABELS: Record<string, string> = {
    AuthnRequest: 'AuthnRequest (login request from a service provider)',
    Response: 'Response (login result from an identity provider)',
    LogoutRequest: 'LogoutRequest',
    LogoutResponse: 'LogoutResponse',
    Assertion: 'Assertion (without a Response wrapper)',
    ArtifactResolve: 'ArtifactResolve',
    ArtifactResponse: 'ArtifactResponse',
    AttributeQuery: 'AttributeQuery',
    EntityDescriptor: 'EntityDescriptor (metadata, not a message)',
  };

  function renderSummary(): void {
    if (!current) return;
    const { doc, ex } = current;
    const r = doc.documentElement;
    let h = '';
    h += row('Message', esc(LABELS[r.localName] ?? r.localName));
    h += row('ID', r.getAttribute('ID') ? `<code>${esc(r.getAttribute('ID')!)}</code>` : '');
    h += row('Issued', when(r.getAttribute('IssueInstant')));
    h += row('Issuer', text(child(r, 'Issuer')) ? `<code>${esc(text(child(r, 'Issuer'))!)}</code>` : '');
    h += row('Destination', r.getAttribute('Destination') ? `<code>${esc(r.getAttribute('Destination')!)}</code>` : '');
    h += row('In response to', r.getAttribute('InResponseTo') ? `<code>${esc(r.getAttribute('InResponseTo')!)}</code>` : '');
    h += row('Send the response to (ACS URL)', r.getAttribute('AssertionConsumerServiceURL') ? `<code>${esc(r.getAttribute('AssertionConsumerServiceURL')!)}</code>` : '');
    h += row('Response binding requested', short(r.getAttribute('ProtocolBinding')));
    const policy = child(r, 'NameIDPolicy');
    if (policy) h += row('NameID format requested', short(policy.getAttribute('Format')) + (policy.getAttribute('AllowCreate') ? ` <small>AllowCreate=${esc(policy.getAttribute('AllowCreate')!)}</small>` : ''));
    if (r.getAttribute('ForceAuthn') === 'true') h += row('ForceAuthn', 'true: the user must sign in again even with a session');
    if (r.getAttribute('IsPassive') === 'true') h += row('IsPassive', 'true: the IdP must not show any login screen');
    const reqCtx = all(r, 'RequestedAuthnContext')[0];
    if (reqCtx) h += row('Authentication context requested', `${esc(reqCtx.getAttribute('Comparison') ?? 'exact')}: ${all(reqCtx, 'AuthnContextClassRef').map((e) => short(text(e))).join(', ')}`);
    const status = child(r, 'Status');
    if (status) {
      const codes = all(status, 'StatusCode').map((c) => c.getAttribute('Value') ?? '');
      const ok = codes[0]?.endsWith(':Success');
      const msg = text(all(status, 'StatusMessage')[0]);
      h += row(
        'Status',
        `${ok ? `<span class="badge badge-ok">Success</span><small>${esc(codes[0]!)}</small>` : `<span class="badge badge-danger">Failed</span> ${codes.map((c) => short(c)).join(' / ')}`}${msg ? `<br>${esc(msg)}` : ''}`
      );
    }
    if (ex.relayState) h += row('RelayState', `<code>${esc(ex.relayState)}</code>`);

    const assertions = r.localName === 'Assertion' ? [r] : all(r, 'Assertion').filter((a) => a.namespaceURI === 'urn:oasis:names:tc:SAML:2.0:assertion');
    const encrypted = all(r, 'EncryptedAssertion').length;
    if (encrypted) h += row('Encrypted assertion', `<span class="badge badge-warn">Encrypted</span> ${encrypted === 1 ? 'One assertion is' : `${encrypted} assertions are`} encrypted for the service provider. Only its private key can open it, so the user details below are missing.`);
    assertions.forEach((a, i) => {
      const prefix = assertions.length > 1 ? `Assertion ${i + 1}: ` : '';
      const ai = text(child(a, 'Issuer'));
      if (ai && ai !== text(child(r, 'Issuer'))) h += row(`${prefix}Assertion issuer`, `<code>${esc(ai)}</code>`);
      const subject = child(a, 'Subject');
      const nameId = subject ? child(subject, 'NameID') : null;
      if (nameId) h += row(`${prefix}Subject (NameID)`, `<code>${esc(text(nameId) ?? '')}</code> ${short(nameId.getAttribute('Format'))}`);
      else if (subject && child(subject, 'EncryptedID')) h += row(`${prefix}Subject (NameID)`, 'Encrypted (EncryptedID)');
      const scd = subject ? all(subject, 'SubjectConfirmationData')[0] : undefined;
      const sc = subject ? child(subject, 'SubjectConfirmation') : null;
      if (sc) h += row(`${prefix}Confirmation method`, short(sc.getAttribute('Method')));
      if (scd) {
        h += row(`${prefix}Confirmation recipient`, scd.getAttribute('Recipient') ? `<code>${esc(scd.getAttribute('Recipient')!)}</code>` : '');
        h += row(`${prefix}Must be used before`, scd.getAttribute('NotOnOrAfter') ? `${when(scd.getAttribute('NotOnOrAfter'))} ${windowBadge(null, scd.getAttribute('NotOnOrAfter'))}` : '');
      }
      const cond = child(a, 'Conditions');
      if (cond) {
        const nb = cond.getAttribute('NotBefore');
        const noa = cond.getAttribute('NotOnOrAfter');
        h += row(`${prefix}Conditions`, `${windowBadge(nb, noa)}${nb ? `<br>NotBefore ${when(nb)}` : ''}${noa ? `<br>NotOnOrAfter ${when(noa)}` : ''}`);
        const aud = all(cond, 'Audience').map((x) => `<code>${esc(text(x) ?? '')}</code>`);
        h += row(`${prefix}Audience`, aud.join('<br>'));
      }
      const authn = child(a, 'AuthnStatement');
      if (authn) {
        h += row(`${prefix}Signed in at`, when(authn.getAttribute('AuthnInstant')));
        h += row(`${prefix}Session index`, authn.getAttribute('SessionIndex') ? `<code>${esc(authn.getAttribute('SessionIndex')!)}</code>` : '');
        h += row(`${prefix}Session ends`, when(authn.getAttribute('SessionNotOnOrAfter')));
        h += row(`${prefix}Authentication method`, short(text(all(authn, 'AuthnContextClassRef')[0])));
      }
    });
    if (r.localName === 'LogoutRequest') {
      const nid = child(r, 'NameID');
      if (nid) h += row('Subject (NameID)', `<code>${esc(text(nid) ?? '')}</code>`);
      const si = child(r, 'SessionIndex');
      if (si) h += row('Session index', `<code>${esc(text(si) ?? '')}</code>`);
      h += row('Must be used before', when(r.getAttribute('NotOnOrAfter')));
    }
    summary.innerHTML = h || row('Message', esc(r.localName));

    // Attributes
    const list = assertions.flatMap((a) => all(a, 'Attribute'));
    attrsWrap.hidden = !list.length;
    attrs.innerHTML = list
      .map((at) => {
        const vals = all(at, 'AttributeValue').map((v) => `<code>${esc(text(v) ?? '')}</code>`);
        const friendly = at.getAttribute('FriendlyName');
        return `<tr><th scope="row">${esc(friendly ?? at.getAttribute('Name') ?? '')}${friendly ? `<small>${esc(at.getAttribute('Name') ?? '')}</small>` : ''}</th><td>${vals.join('<br>') || '<small>no value</small>'}</td></tr>`;
      })
      .join('');
  }

  async function renderSignatures(found: SignatureInfo[], ex: Extracted, id: number): Promise<void> {
    const parts: string[] = [];
    for (const s of found) {
      const weak = /sha1$/i.test(shortAlg(s.method)) || /sha1$/i.test(shortAlg(s.digest));
      let certLine = '<li>No certificate is embedded; the SP must already hold the IdP’s certificate.</li>';
      if (s.certBase64) {
        try {
          const bin = atob(s.certBase64);
          const der = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
          const info = parseCert(der);
          const fp = await fingerprint(der, 'SHA-256');
          if (id !== runId) return;
          certLine = info
            ? `<li>Certificate: <code>${esc(info.subject)}</code>${info.selfSigned ? ' (self-signed, normal for SAML)' : `, issued by <code>${esc(info.issuer)}</code>`}</li>
               <li>Certificate valid until ${info.notAfter ? `${esc(info.notAfter.toISOString().slice(0, 10))} (${esc(rel(info.notAfter.getTime()))})` : 'unknown'}${info.notAfter && info.notAfter.getTime() < Date.now() ? ' <span class="badge badge-danger">Expired</span>' : ''}</li>
               <li>SHA-256 fingerprint: <code class="saml-fp">${fp}</code></li>`
            : `<li>An embedded certificate could not be parsed. SHA-256 fingerprint of its bytes: <code class="saml-fp">${fp}</code></li>`;
        } catch {
          certLine = '<li>The embedded certificate is not valid Base64.</li>';
        }
      }
      parts.push(`<li><strong>Signature on the ${esc(s.on)}</strong>${weak ? ' <span class="badge badge-warn">SHA-1</span>' : ''}<ul>
        <li>Algorithm: <code>${esc(shortAlg(s.method))}</code>, digest <code>${esc(shortAlg(s.digest))}</code></li>
        ${s.referenceOk === false ? '<li><span class="badge badge-danger">Reference mismatch</span> The signature’s Reference URI does not point at the element it sits in, a pattern used in signature-wrapping attacks.</li>' : ''}
        ${certLine}
      </ul></li>`);
    }
    if (ex.signature) {
      parts.push(`<li><strong>Signature in the URL query (Redirect binding)</strong><ul><li>Algorithm: <code>${esc(shortAlg(ex.sigAlg))}</code></li><li>The signature covers the query string, not the XML, so it cannot be checked from the XML alone.</li></ul></li>`);
    }
    if (id !== runId) return;
    sigHtml = parts.length
      ? `<ul class="saml-siglist">${parts.join('')}</ul>`
      : '<p><span class="badge badge-warn">Unsigned</span> No XML signature and no URL signature. Unsigned AuthnRequests are common; an unsigned Response or assertion should be rejected by any service provider.</p>';
    sigs.innerHTML = `${sigHtml}<p class="field-hint">Presence only: this page shows what is signed and with which key, but does not verify signatures. Compare the fingerprint with the one in your IdP metadata.</p>`;
  }

  function clearAll(): void {
    current = null;
    stType.textContent = '–';
    stBinding.textContent = '–';
    stSize.textContent = '–';
    stSig.textContent = '–';
    notes.textContent = '';
    summary.innerHTML = '';
    attrs.innerHTML = '';
    attrsWrap.hidden = true;
    sigs.innerHTML = '';
    xmlOut.value = '';
    downloadBtn.disabled = true;
  }

  function run(): void {
    const id = ++runId;
    error.textContent = '';
    const raw = input.value;
    if (!raw.trim()) {
      clearAll();
      return;
    }
    let ex: Extracted;
    let dec: Decoded;
    let doc: Document;
    try {
      ex = extract(raw);
      dec = decodeValue(ex.value, ex.param);
      doc = parseXml(dec.xml);
    } catch (e) {
      clearAll();
      error.textContent = e instanceof SamlError ? e.message : `Could not decode: ${(e as Error).message}`;
      return;
    }
    current = { doc, ex, dec };
    const r = doc.documentElement;
    stType.textContent = r.localName;
    stBinding.textContent = dec.binding === 'redirect' ? 'Redirect (DEFLATE + Base64)' : dec.binding === 'post' ? 'POST (Base64)' : 'Plain XML';
    stSize.textContent = dec.binding === 'redirect' ? `${formatBytes(dec.compressedBytes)} to ${formatBytes(dec.xmlBytes)}` : formatBytes(dec.xmlBytes);
    const found = signatures(doc);
    const on = [...new Set(found.map((s) => s.on))];
    stSig.textContent = on.length ? on.join(' + ') : ex.signature ? 'In URL' : 'None';
    const n: string[] = [];
    if (dec.note) n.push(dec.note);
    if (ex.param && ex.param === 'SAMLRequest' && r.localName === 'Response') n.push('The parameter was named SAMLRequest but holds a Response.');
    if (r.namespaceURI !== 'urn:oasis:names:tc:SAML:2.0:protocol' && r.namespaceURI !== 'urn:oasis:names:tc:SAML:2.0:assertion') {
      n.push(`The root element is not in the SAML 2.0 namespace (${r.namespaceURI ?? 'none'}), so this may be SAML 1.1, WS-Federation or not SAML at all; the summary may be incomplete.`);
    }
    notes.textContent = n.join(' ');
    renderSummary();
    xmlOut.value = pretty(doc);
    downloadBtn.disabled = false;
    sigs.innerHTML = '';
    void renderSignatures(found, ex, id);
  }

  onInput(input, run, 200);
  sampleResBtn.addEventListener('click', () => {
    input.value = sampleResponse(new Date());
    run();
  });
  sampleReqBtn.addEventListener('click', () => {
    input.value = sampleRequestUrl(new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));
    run();
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    run();
    input.focus();
  });
  downloadBtn.addEventListener('click', () => {
    if (!xmlOut.value) return showToast('Nothing to download yet', 'error');
    const type = current?.doc.documentElement.localName ?? 'saml';
    downloadText(xmlOut.value, `${type}.xml`, 'application/xml');
  });

  // Relative times ("expires in 4 minutes") stay current while the page is open.
  setInterval(() => {
    if (current && document.visibilityState === 'visible') renderSummary();
  }, 15000);

  run();
}
