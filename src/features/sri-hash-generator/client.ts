import { $, onInput, wireDropzone } from '../../lib/dom';
import { bytesToBase64, formatBytes } from '../../lib/bytes';

const root = document.querySelector<HTMLElement>('[data-tool="sri-hash-generator"]');

if (root) {
  type Alg = 'sha256' | 'sha384' | 'sha512';
  type Source = 'text' | 'file' | 'url';

  const ALGS: { id: Alg; subtle: string; bytes: number }[] = [
    { id: 'sha256', subtle: 'SHA-256', bytes: 32 },
    { id: 'sha384', subtle: 'SHA-384', bytes: 48 },
    { id: 'sha512', subtle: 'SHA-512', bytes: 64 },
  ];
  const STRENGTH: Record<Alg, number> = { sha256: 1, sha384: 2, sha512: 3 };
  const MAX_BYTES = 200 * 1024 * 1024;

  const tabs: Record<Source, HTMLButtonElement> = {
    text: $<HTMLButtonElement>('#sri-tab-text', root)!,
    file: $<HTMLButtonElement>('#sri-tab-file', root)!,
    url: $<HTMLButtonElement>('#sri-tab-url', root)!,
  };
  const panels: Record<Source, HTMLElement> = {
    text: $('#sri-panel-text', root)!,
    file: $('#sri-panel-file', root)!,
    url: $('#sri-panel-url', root)!,
  };
  const text = $<HTMLTextAreaElement>('#sri-text', root)!;
  const drop = $('#sri-drop', root)!;
  const urlInput = $<HTMLInputElement>('#sri-url', root)!;
  const fetchBtn = $<HTMLButtonElement>('#sri-fetch', root)!;
  const error = $('#sri-error', root)!;
  const algBoxes: Record<Alg, HTMLInputElement> = {
    sha256: $<HTMLInputElement>('#sri-alg-256', root)!,
    sha384: $<HTMLInputElement>('#sri-alg-384', root)!,
    sha512: $<HTMLInputElement>('#sri-alg-512', root)!,
  };
  const src = $<HTMLInputElement>('#sri-src', root)!;
  const kind = $<HTMLSelectElement>('#sri-kind', root)!;
  const cors = $<HTMLSelectElement>('#sri-cors', root)!;
  const stSrc = $('#sri-st-src', root)!;
  const stSize = $('#sri-st-size', root)!;
  const integrity = $<HTMLInputElement>('#sri-integrity', root)!;
  const tag = $<HTMLTextAreaElement>('#sri-tag', root)!;
  const multi = $('#sri-multi', root)!;
  const verify = $<HTMLInputElement>('#sri-verify', root)!;
  const verdict = $('#sri-verdict', root)!;

  let source: Source = 'text';
  let digests: Record<Alg, string> | null = null;
  let srcEdited = false;
  let runId = 0;

  const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  async function hashAll(buf: ArrayBuffer): Promise<Record<Alg, string>> {
    const out = {} as Record<Alg, string>;
    await Promise.all(
      ALGS.map(async (a) => {
        out[a.id] = bytesToBase64(new Uint8Array(await crypto.subtle.digest(a.subtle, buf)));
      })
    );
    return out;
  }

  function clearOutput(): void {
    digests = null;
    integrity.value = '';
    tag.value = '';
    multi.textContent = '';
    stSize.textContent = '–';
    renderVerdict();
  }

  async function useBytes(buf: ArrayBuffer, label: string): Promise<void> {
    const id = ++runId;
    error.textContent = '';
    if (buf.byteLength > MAX_BYTES) {
      clearOutput();
      error.textContent = `That file is ${formatBytes(buf.byteLength)}; this page hashes up to 200 MB. Scripts and stylesheets are far smaller, so check you picked the right file.`;
      return;
    }
    const d = await hashAll(buf);
    if (id !== runId) return;
    digests = d;
    stSrc.textContent = label;
    stSize.textContent = `${formatBytes(buf.byteLength)}${buf.byteLength >= 1024 ? ` (${buf.byteLength.toLocaleString()} bytes)` : ''}`;
    renderOutput();
  }

  function chosenAlgs(): Alg[] {
    return ALGS.map((a) => a.id).filter((a) => algBoxes[a].checked);
  }

  function tagKind(): 'script' | 'module' | 'style' {
    if (kind.value !== 'auto') return kind.value as 'script' | 'module' | 'style';
    const path = src.value.split(/[?#]/)[0]!.toLowerCase();
    if (path.endsWith('.css')) return 'style';
    if (path.endsWith('.mjs')) return 'module';
    return 'script';
  }

  function renderOutput(): void {
    if (!digests) return;
    const algs = chosenAlgs();
    if (!algs.length) {
      integrity.value = '';
      tag.value = '';
      multi.textContent = 'Tick at least one algorithm.';
      renderVerdict();
      return;
    }
    const value = algs.map((a) => `${a}-${digests![a]}`).join(' ');
    integrity.value = value;
    const url = src.value.trim() || 'FILE-URL';
    const attrs = `integrity="${escAttr(value)}" crossorigin="${cors.value}"`;
    const k = tagKind();
    tag.value =
      k === 'style'
        ? `<link rel="stylesheet" href="${escAttr(url)}" ${attrs}>`
        : `<script${k === 'module' ? ' type="module"' : ''} src="${escAttr(url)}" ${attrs}></script>`;
    multi.textContent =
      algs.length > 1
        ? `With several hashes, browsers check only the strongest algorithm listed (${algs[algs.length - 1]!.toUpperCase().replace('SHA', 'SHA-')} here), so the weaker ones are there for old clients and add nothing for current ones.`
        : '';
    renderVerdict();
  }

  // ---------- verification ----------

  function renderVerdict(): void {
    const raw = verify.value.trim();
    if (!raw) {
      verdict.innerHTML = '';
      return;
    }
    if (!digests) {
      verdict.innerHTML = '<p class="field-hint">Load a file first, then the value is checked against it.</p>';
      return;
    }
    // A whole tag pasted in: pull the attribute out of it.
    const fromTag = /integrity\s*=\s*["']([^"']*)["']/i.exec(raw);
    const value = fromTag ? fromTag[1]! : raw;
    const tokens = value.split(/\s+/).filter(Boolean);
    type Row = { token: string; alg: Alg | null; state: 'match' | 'mismatch' | 'invalid'; why?: string };
    const rows: Row[] = tokens.map((token) => {
      const m = /^(sha256|sha384|sha512)-([A-Za-z0-9+/_-]+={0,2})(\?.*)?$/i.exec(token);
      if (!m) return { token, alg: null, state: 'invalid', why: 'not in the form sha256-, sha384- or sha512- followed by Base64; browsers ignore it' };
      const alg = m[1]!.toLowerCase() as Alg;
      let b64 = m[2]!;
      if (/[-_]/.test(b64)) return { token, alg, state: 'invalid', why: 'uses URL-safe Base64 (- or _), which SRI does not accept' };
      const need = ALGS.find((a) => a.id === alg)!.bytes;
      let len = 0;
      try {
        len = atob(b64).length;
      } catch {
        return { token, alg, state: 'invalid', why: 'the Base64 part does not decode' };
      }
      if (len !== need) return { token, alg, state: 'invalid', why: `decodes to ${len} bytes, but ${alg} digests are ${need}` };
      b64 = b64.replace(/=+$/, '');
      return { token, alg, state: digests![alg].replace(/=+$/, '') === b64 ? 'match' : 'mismatch' };
    });
    const valid = rows.filter((r) => r.state !== 'invalid' && r.alg);
    let summary: string;
    if (!valid.length) {
      summary = '<p><span class="badge badge-warn">No usable hash</span> No valid hash was found, so a browser would treat the tag as having no integrity check at all and load the file unchecked.</p>';
    } else {
      const strongest = Math.max(...valid.map((r) => STRENGTH[r.alg!]));
      const top = valid.filter((r) => STRENGTH[r.alg!] === strongest);
      const ok = top.some((r) => r.state === 'match');
      const algName = top[0]!.alg!.replace('sha', 'SHA-');
      summary = ok
        ? `<p><span class="badge badge-ok">Match</span> A browser would load this file. It compares only the ${algName} ${top.length > 1 ? 'hashes' : 'hash'}, the strongest in the value, and ${top.length > 1 ? 'one of them matches' : 'it matches'}.</p>`
        : `<p><span class="badge badge-danger">Mismatch</span> A browser would block this file: the ${algName} ${top.length > 1 ? 'hashes do' : 'hash does'} not match its contents. The file changed, or the value was made for a different version or a minified build.</p>`;
    }
    const list = rows
      .map((r) => {
        const label = r.state === 'match' ? 'matches' : r.state === 'mismatch' ? 'does not match' : `ignored: ${r.why}`;
        return `<li><code>${escHtml(r.token.length > 24 ? r.token.slice(0, 24) + '…' : r.token)}</code> ${escHtml(label)}</li>`;
      })
      .join('');
    verdict.innerHTML = `${summary}<ul class="field-hint">${list}</ul>`;
  }

  // ---------- sources ----------

  function setSource(s: Source): void {
    source = s;
    for (const k of Object.keys(tabs) as Source[]) {
      const on = k === s;
      tabs[k].setAttribute('aria-pressed', String(on));
      tabs[k].classList.toggle('btn-primary', on);
      panels[k].hidden = !on;
    }
    error.textContent = '';
    if (s === 'text') void hashText();
    else {
      clearOutput();
      stSrc.textContent = s === 'file' ? 'No file yet' : 'No URL fetched yet';
    }
  }

  async function hashText(): Promise<void> {
    if (!text.value) {
      clearOutput();
      stSrc.textContent = 'Pasted text';
      return;
    }
    const bytes = new TextEncoder().encode(text.value);
    await useBytes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, 'Pasted text');
  }

  async function hashFile(file: File): Promise<void> {
    error.textContent = '';
    if (file.size === 0) {
      clearOutput();
      error.textContent = `${file.name} is empty (0 bytes). Its hash would be valid but identical for every empty file, which usually means the wrong file was picked.`;
      return;
    }
    if (file.size > MAX_BYTES) {
      clearOutput();
      error.textContent = `${file.name} is ${formatBytes(file.size)}; this page hashes up to 200 MB.`;
      return;
    }
    if (!srcEdited) src.value = file.name;
    await useBytes(await file.arrayBuffer(), file.name);
  }

  async function hashUrl(): Promise<void> {
    error.textContent = '';
    const raw = urlInput.value.trim();
    let url: URL;
    try {
      url = new URL(raw);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
    } catch {
      clearOutput();
      error.textContent = raw ? 'Enter a full http:// or https:// address, including the file name.' : 'Enter the address of the script or stylesheet first.';
      return;
    }
    fetchBtn.disabled = true;
    const label = fetchBtn.textContent;
    fetchBtn.textContent = 'Fetching…';
    try {
      const res = await fetch(url.href, { mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'follow' });
      if (!res.ok) {
        clearOutput();
        error.textContent = `The server answered ${res.status} ${res.statusText || ''}`.trim() + '. Check the address; nothing was hashed.';
        return;
      }
      const buf = await res.arrayBuffer();
      if (!srcEdited) src.value = url.href;
      const ctype = res.headers.get('content-type');
      await useBytes(buf, url.host + (ctype ? ` (${ctype.split(';')[0]})` : ''));
      if (res.redirected) error.textContent = `Note: the request was redirected to ${res.url}. Browsers hash the final response, so the value above matches what that redirect serves today.`;
    } catch {
      clearOutput();
      error.textContent = navigator.onLine
        ? `The browser would not let this page read ${url.host}'s file. Almost always the server does not send an Access-Control-Allow-Origin header. That matters for your tag too: a cross-origin file with integrity and crossorigin set needs that header, or the browser blocks it. To hash it anyway, download the file and use the File option.`
        : 'You appear to be offline, so the file could not be fetched.';
    } finally {
      fetchBtn.disabled = false;
      fetchBtn.textContent = label;
    }
  }

  for (const k of Object.keys(tabs) as Source[]) tabs[k].addEventListener('click', () => setSource(k));
  onInput(text, () => void hashText(), 150);
  wireDropzone(drop, (files) => {
    if (files[0]) void hashFile(files[0]);
  });
  fetchBtn.addEventListener('click', () => void hashUrl());
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void hashUrl();
    }
  });
  for (const box of Object.values(algBoxes)) box.addEventListener('change', renderOutput);
  src.addEventListener('input', () => {
    srcEdited = src.value.trim() !== '';
    renderOutput();
  });
  kind.addEventListener('change', renderOutput);
  cors.addEventListener('change', renderOutput);
  onInput(verify, renderVerdict, 100);

  void hashText();
}
