import { $, wireDropzone } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';

interface Extracted {
  /** Every email address occurrence, in the order found. */
  emails: string[];
  /** Every URL occurrence, in the order found. */
  urls: string[];
}

/**
 * Finds email addresses and URLs. Self-contained (it is also stringified
 * into a Web Worker for multi-megabyte input), so it uses only built-ins.
 */
function extractAll(input: string): Extracted {
  // HTML hides addresses behind entities (&#64; or &commat; for @), so decode
  // numeric entities and the handful of named ones that matter here.
  const named: Record<string, string> = {
    amp: '&', commat: '@', period: '.', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hyphen: '-', dash: '-', lowbar: '_',
  };
  const text = input.includes('&')
    ? input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all: string, ent: string) => {
        if (ent[0] === '#') {
          const code = ent[1] === 'x' || ent[1] === 'X' ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
          return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
        }
        return named[ent.toLowerCase()] ?? all;
      })
    : input;

  // A practical subset of RFC 5322: letters (any script), digits and ._%+'-
  // before the @, dot-separated labels after it, and a final label of 2+
  // letters. File extensions after an @ (logo@2x.png) are not domains.
  const emailRe = /[\p{L}\p{N}._%+'-]+@[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?(?:\.[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)*\.\p{L}{2,}/gu;
  const fileTlds = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'ico', 'bmp', 'tif', 'tiff', 'css', 'js', 'mjs', 'json', 'pdf', 'mp4', 'webm', 'mov', 'woff', 'woff2']);
  const emails: string[] = [];
  for (const m of text.matchAll(emailRe)) {
    let addr = m[0];
    const at = addr.indexOf('@');
    let local = addr.slice(0, at);
    // Trim punctuation a sentence or quote may have glued to the front.
    local = local.replace(/^['.%+-]+/, '');
    const domain = addr.slice(at + 1);
    if (!local || local.endsWith('.') || local.includes('..')) continue;
    if (local.length > 64 || local.length + domain.length + 1 > 254) continue;
    const tld = domain.slice(domain.lastIndexOf('.') + 1).toLowerCase();
    if (fileTlds.has(tld)) continue;
    addr = `${local}@${domain}`;
    emails.push(addr);
  }

  const urls: string[] = [];
  const urlRe = /\b(?:https?:\/\/|www\.)[^\s<>"'`{}|\\^]+/gi;
  for (const m of text.matchAll(urlRe)) {
    let url = m[0];
    // Drop trailing punctuation, keeping a closing bracket only if the URL
    // opened one (as Wikipedia links do).
    for (;;) {
      const last = url[url.length - 1];
      if (last && '.,;:!?*'.includes(last)) url = url.slice(0, -1);
      else if (last === ')' && (url.match(/\(/g) ?? []).length < (url.match(/\)/g) ?? []).length) url = url.slice(0, -1);
      else if (last === ']' && (url.match(/\[/g) ?? []).length < (url.match(/\]/g) ?? []).length) url = url.slice(0, -1);
      else break;
    }
    if (url.length > 8) urls.push(url);
  }
  return { emails, urls };
}

const WORKER_SOURCE = `const extractAll = ${extractAll.toString()};
self.onmessage = (e) => {
  try {
    self.postMessage({ id: e.data.id, result: extractAll(e.data.text) });
  } catch (err) {
    self.postMessage({ id: e.data.id, error: err && err.message ? err.message : String(err) });
  }
};`;

const WORKER_THRESHOLD = 300_000;
const PREVIEW_CHARS = 60_000;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPT = '.txt,.csv,.tsv,.html,.htm,.eml,.vcf,.json,.md,.xml,.log,text/*';

const SAMPLE = [
  'From: Priya Raman <priya.raman@harbourview.example>',
  'To: events@harbourview.example; Tom.OBrien@Kestrel-Labs.example',
  'Cc: priya.raman@harbourview.example',
  '',
  'Thanks all. RSVPs so far: j.wu+rsvp@unimail.example, Tom.OBrien@kestrel-labs.example',
  'and (late) marta_silva@mail.co.example. Venue details: https://harbourview.example/venue?id=42.',
  'Logo files are logo@2x.png and logo@3x.png; contact <a href="mailto:press&#64;harbourview.example">press</a>.',
].join('\n');

const root = document.querySelector<HTMLElement>('[data-tool="email-extractor"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#exr-input', root)!;
  const drop = $('#exr-drop', root)!;
  const fileInfo = $('#exr-file', root)!;
  const sortSel = $<HTMLSelectElement>('#exr-sort', root)!;
  const formatSel = $<HTMLSelectElement>('#exr-format', root)!;
  const domainsEl = $<HTMLInputElement>('#exr-domains', root)!;
  const domainModeSel = $<HTMLSelectElement>('#exr-domain-mode', root)!;
  const dedupeBox = $<HTMLInputElement>('#exr-dedupe', root)!;
  const lowerBox = $<HTMLInputElement>('#exr-lower', root)!;
  const urlsBox = $<HTMLInputElement>('#exr-urls-on', root)!;
  const errorEl = $('#exr-error', root)!;
  const foundEl = $('#exr-found', root)!;
  const listedEl = $('#exr-listed', root)!;
  const domainCountEl = $('#exr-domain-count', root)!;
  const urlCountEl = $('#exr-url-count', root)!;
  const output = $<HTMLTextAreaElement>('#exr-output', root)!;
  const fullEl = $('#exr-full', root)!;
  const statusEl = $('#exr-status', root)!;
  const copyBtn = $<HTMLButtonElement>('#exr-copy', root)!;
  const txtBtn = $<HTMLButtonElement>('#exr-txt', root)!;
  const csvBtn = $<HTMLButtonElement>('#exr-csv', root)!;
  const urlGroup = $('#exr-url-group', root)!;
  const urlOutput = $<HTMLTextAreaElement>('#exr-url-output', root)!;
  const urlFullEl = $('#exr-url-full', root)!;
  const urlTxtBtn = $<HTMLButtonElement>('#exr-url-txt', root)!;
  const domainPanel = $<HTMLDetailsElement>('#exr-domains-panel', root)!;
  const domainList = $('#exr-domain-list', root)!;
  const domainEmpty = $('#exr-domain-empty', root)!;
  const sampleBtn = $<HTMLButtonElement>('#exr-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#exr-clear', root)!;

  const nf = new Intl.NumberFormat('en-AU');
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Extraction depends only on the text, so option changes reuse it. */
  let cache: { text: string; result: Extracted } | null = null;
  let listed: string[] = [];
  let listedUrls: string[] = [];
  let domainCounts: [string, number][] = [];
  let worker: Worker | null = null;
  let workerFailed = false;
  const pending = new Map<number, (r: { result?: Extracted; error?: string }) => void>();

  function getWorker(): Worker | null {
    if (worker || workerFailed) return worker;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
      worker.onmessage = (e: MessageEvent<{ id: number; result?: Extracted; error?: string }>) => {
        pending.get(e.data.id)?.(e.data);
        pending.delete(e.data.id);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        workerFailed = true;
        worker = null;
        for (const resolve of pending.values()) resolve({ error: 'worker' });
        pending.clear();
      };
    } catch {
      workerFailed = true;
    }
    return worker;
  }

  async function extract(text: string, id: number): Promise<Extracted> {
    if (cache && cache.text === text) return cache.result;
    let result: Extracted;
    const w = text.length >= WORKER_THRESHOLD ? getWorker() : null;
    if (!w) {
      result = extractAll(text);
    } else {
      const reply = await new Promise<{ result?: Extracted; error?: string }>((resolve) => {
        pending.set(id, resolve);
        w.postMessage({ id, text });
      });
      if (reply.error === 'worker') result = extractAll(text);
      else if (reply.error !== undefined) throw new Error(reply.error);
      else result = reply.result!;
    }
    cache = { text, result };
    return result;
  }

  const domainOf = (email: string): string => email.slice(email.lastIndexOf('@') + 1).toLowerCase();

  function parseDomains(): string[] {
    return domainsEl.value
      .toLowerCase()
      .split(/[\s,;]+/)
      .map((d) => d.replace(/^(?:\*\.|@|\.)+/, '').replace(/\.$/, ''))
      .filter(Boolean);
  }

  function separator(): string {
    return formatSel.value === 'comma' ? ', ' : formatSel.value === 'semicolon' ? '; ' : '\n';
  }

  function setOutput(box: HTMLTextAreaElement, full: HTMLElement, items: string[]): boolean {
    const joined = items.join(separator());
    full.textContent = joined;
    if (joined.length > PREVIEW_CHARS) {
      const cut = joined.lastIndexOf(separator(), PREVIEW_CHARS);
      box.value = joined.slice(0, cut > 0 ? cut : PREVIEW_CHARS);
      return true;
    }
    box.value = joined;
    return false;
  }

  function renderDomains(): void {
    domainList.textContent = '';
    domainEmpty.hidden = domainCounts.length > 0;
    if (!domainPanel.open) return;
    const frag = document.createDocumentFragment();
    for (const [domain, n] of domainCounts.slice(0, 100)) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = domain;
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = `${nf.format(n)} ${n === 1 ? 'address' : 'addresses'}`;
      li.append(name, badge);
      frag.append(li);
    }
    domainList.append(frag);
  }

  function render(result: Extracted | null): void {
    urlGroup.hidden = !urlsBox.checked;
    if (!result) {
      foundEl.textContent = listedEl.textContent = domainCountEl.textContent = urlCountEl.textContent = '–';
      output.value = urlOutput.value = '';
      fullEl.textContent = urlFullEl.textContent = '';
      statusEl.textContent = '';
      listed = listedUrls = [];
      domainCounts = [];
      copyBtn.disabled = txtBtn.disabled = csvBtn.disabled = true;
      renderDomains();
      return;
    }

    // Filter by domain.
    const domains = parseDomains();
    const only = domainModeSel.value === 'only';
    const matchesDomain = (email: string): boolean => {
      const d = domainOf(email);
      return domains.some((f) => d === f || d.endsWith(`.${f}`));
    };
    let items = domains.length ? result.emails.filter((e) => matchesDomain(e) === only) : result.emails.slice();
    const filteredOut = result.emails.length - items.length;

    if (lowerBox.checked) items = items.map((e) => e.toLowerCase());
    if (dedupeBox.checked) {
      // Addresses are compared case-insensitively: mail servers treat the
      // domain that way and, in practice, the local part too.
      const seen = new Set<string>();
      items = items.filter((e) => {
        const k = e.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
    if (sortSel.value === 'az') {
      items.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    } else if (sortSel.value === 'domain') {
      items.sort((a, b) => domainOf(a).localeCompare(domainOf(b)) || a.toLowerCase().localeCompare(b.toLowerCase()));
    }
    listed = items;

    const counts = new Map<string, number>();
    for (const e of items) counts.set(domainOf(e), (counts.get(domainOf(e)) ?? 0) + 1);
    domainCounts = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

    foundEl.textContent = nf.format(result.emails.length);
    listedEl.textContent = nf.format(items.length);
    domainCountEl.textContent = nf.format(counts.size);
    const shortened = setOutput(output, fullEl, items);
    copyBtn.disabled = txtBtn.disabled = csvBtn.disabled = items.length === 0;

    // URLs
    if (urlsBox.checked) {
      let urls = result.urls;
      if (dedupeBox.checked) urls = [...new Set(urls)];
      listedUrls = urls;
      urlCountEl.textContent = nf.format(urls.length);
      setOutput(urlOutput, urlFullEl, urls);
      urlTxtBtn.disabled = urls.length === 0;
    } else {
      listedUrls = [];
      urlCountEl.textContent = '–';
    }

    const notes: string[] = [];
    if (result.emails.length === 0) notes.push('No email addresses found in this text.');
    else {
      const dupes = result.emails.length - filteredOut - items.length;
      if (dupes > 0) notes.push(`${nf.format(dupes)} repeated ${dupes === 1 ? 'address was' : 'addresses were'} removed.`);
      if (filteredOut > 0) notes.push(`${nf.format(filteredOut)} ${filteredOut === 1 ? 'address was' : 'addresses were'} filtered out by domain.`);
    }
    if (shortened) notes.push('The box shows the start of the list; Copy and the downloads include every address.');
    statusEl.textContent = notes.join(' ');
    renderDomains();
  }

  async function run(): Promise<void> {
    clearTimeout(timer);
    const id = ++runId;
    const text = input.value;
    errorEl.textContent = '';
    if (text === '') {
      render(null);
      return;
    }
    try {
      const result = await extract(text, id);
      if (id === runId) render(result);
    } catch (e) {
      if (id !== runId) return;
      render(null);
      errorEl.textContent = `Could not scan this text: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), input.value.length > 400_000 ? 400 : 150);
  }

  async function loadFile(file: File): Promise<void> {
    errorEl.textContent = '';
    if (file.size === 0) {
      errorEl.textContent = `${file.name} is empty.`;
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      errorEl.textContent = `${file.name} is ${formatBytes(file.size)}. Files up to ${formatBytes(MAX_FILE_BYTES)} can be scanned here.`;
      return;
    }
    try {
      const text = await file.text();
      // A NUL byte in the first few kilobytes means a binary file such as a
      // PDF or a spreadsheet, which would only produce noise.
      if (text.slice(0, 8000).includes('\u0000')) {
        errorEl.textContent = `${file.name} looks like a binary file. Export it as plain text or CSV first, or copy the text out of it and paste it here.`;
        return;
      }
      input.value = text;
      fileInfo.textContent = `Loaded ${file.name} (${formatBytes(file.size)}).`;
      void run();
    } catch {
      errorEl.textContent = `Could not read ${file.name}. Try saving it again or pasting its text instead.`;
    }
  }

  wireDropzone(
    drop,
    (files) => {
      if (files.length > 1) fileInfo.textContent = 'Only the first file is read.';
      void loadFile(files[0]!);
    },
    ACCEPT
  );

  input.addEventListener('input', () => {
    fileInfo.textContent = '';
    schedule();
  });
  domainsEl.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), 150);
  });
  for (const el of [sortSel, formatSel, domainModeSel, dedupeBox, lowerBox, urlsBox]) el.addEventListener('change', () => void run());
  domainPanel.addEventListener('toggle', renderDomains);

  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE;
    fileInfo.textContent = '';
    void run();
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    fileInfo.textContent = '';
    void run();
    input.focus();
  });

  txtBtn.addEventListener('click', () => {
    if (listed.length) downloadText(`${listed.join(separator())}\n`, 'email-addresses.txt');
  });

  csvBtn.addEventListener('click', () => {
    if (!listed.length) return;
    const quote = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const rows = ['email,domain', ...listed.map((e) => `${quote(e)},${quote(domainOf(e))}`)];
    downloadText(`${rows.join('\r\n')}\r\n`, 'email-addresses.csv', 'text/csv');
  });

  urlTxtBtn.addEventListener('click', () => {
    if (listedUrls.length) downloadText(`${listedUrls.join('\n')}\n`, 'urls.txt');
  });

  void run();
}
