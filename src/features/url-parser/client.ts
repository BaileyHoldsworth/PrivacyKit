import { $, $$ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';

// =============================================================== helpers

/** RFC 3492 Punycode decoder, for showing xn-- labels in their Unicode form. */
export function punycodeDecode(input: string): string {
  const base = 36;
  const tMin = 1;
  const tMax = 26;
  const adapt = (delta: number, points: number, first: boolean): number => {
    let k = 0;
    delta = first ? Math.floor(delta / 700) : delta >> 1;
    delta += Math.floor(delta / points);
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    return Math.floor(k + ((base - tMin + 1) * delta) / (delta + 38));
  };
  const out: number[] = [];
  let basic = input.lastIndexOf('-');
  if (basic < 0) basic = 0;
  for (let j = 0; j < basic; j++) {
    const c = input.charCodeAt(j);
    if (c >= 0x80) throw new Error('not basic');
    out.push(c);
  }
  let n = 128;
  let bias = 72;
  let i = 0;
  for (let index = basic > 0 ? basic + 1 : 0; index < input.length; ) {
    const oldi = i;
    let w = 1;
    for (let k = base; ; k += base) {
      if (index >= input.length) throw new Error('truncated');
      const cp = input.charCodeAt(index++);
      const digit = cp - 48 < 10 ? cp - 22 : cp - 65 < 26 ? cp - 65 : cp - 97 < 26 ? cp - 97 : base;
      if (digit >= base) throw new Error('bad digit');
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    const len = out.length + 1;
    bias = adapt(i - oldi, len, oldi === 0);
    n += Math.floor(i / len);
    i %= len;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export function unicodeHost(host: string): string {
  return host
    .split('.')
    .map((label) => {
      if (!/^xn--/i.test(label)) return label;
      try {
        return punycodeDecode(label.slice(4));
      } catch {
        return label;
      }
    })
    .join('.');
}

export const DEFAULT_PORTS: Record<string, string> = { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443', 'ftp:': '21' };

/** Percent-decode, optionally reading + as a space (form encoding). Null if the escapes are malformed. */
export function decode(raw: string, plusAsSpace: boolean): string | null {
  const s = plusAsSpace ? raw.replace(/\+/g, ' ') : raw;
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

export function encode(text: string, plusForSpace: boolean): string {
  const e = encodeURIComponent(text);
  return plusForSpace ? e.replace(/%20/g, '+') : e;
}

export interface Param {
  name: string; // raw, as it appears in the URL
  value: string; // raw
  hasEq: boolean;
}

export function parseQuery(search: string): Param[] {
  const q = search.startsWith('?') ? search.slice(1) : search;
  if (!q) return [];
  return q
    .split('&')
    .filter((p) => p !== '')
    .map((p) => {
      const eq = p.indexOf('=');
      return eq === -1 ? { name: p, value: '', hasEq: false } : { name: p.slice(0, eq), value: p.slice(eq + 1), hasEq: true };
    });
}

export const buildQuery = (params: Param[]): string =>
  params.map((p) => p.name + (p.hasEq || p.value ? '=' + p.value : '')).join('&');

export type Parsed =
  | { kind: 'url'; url: URL; note: string }
  | { kind: 'relative'; url: URL; note: string }
  | { kind: 'query'; query: string; note: string }
  | { kind: 'error'; error: string };

const PLACEHOLDER_BASE = 'https://relative.invalid';

/** Diagnose why the URL parser refused an input that has a scheme. */
function explain(input: string): string {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)/i.exec(input);
  if (m) {
    let authority = m[2]!;
    const at = authority.lastIndexOf('@');
    if (at !== -1) authority = authority.slice(at + 1);
    if (!authority) return 'There is no host after "//". Add a domain or IP address, as in https://example.com/.';
    const port = /:([^:\]]*)$/.exec(authority);
    if (port && port[1] !== undefined && !authority.startsWith('[')) {
      if (!/^\d*$/.test(port[1])) return `The port "${port[1]}" is not a number. Ports are whole numbers from 0 to 65535.`;
      if (Number(port[1]) > 65535) return `Port ${port[1]} is out of range: the highest TCP port is 65535.`;
    }
    if (/\s/.test(authority)) return 'The host contains a space. Hostnames cannot contain spaces; encode it or remove it.';
    if (authority.startsWith('[') && !/^\[[0-9a-f:.]+\](:\d*)?$/i.test(authority)) {
      return 'The bracketed IPv6 address is malformed. It should look like [2001:db8::1].';
    }
    if (/[<>^|%\\]/.test(authority)) return 'The host contains a character that is not allowed in hostnames, such as < > ^ | % or \\.';
  }
  return 'This is not a valid URL: the browser’s URL parser rejected it.';
}

export function parseInput(raw: string): Parsed {
  const input = raw.trim();
  if (!input) return { kind: 'error', error: 'Paste a URL or a query string to break it down.' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(input)) {
    try {
      return { kind: 'url', url: new URL(input), note: '' };
    } catch {
      return { kind: 'error', error: explain(input) };
    }
  }
  if (input.startsWith('//')) {
    try {
      return { kind: 'url', url: new URL('https:' + input), note: 'Protocol-relative URL: shown with https: as the scheme.' };
    } catch {
      return { kind: 'error', error: explain('https:' + input) };
    }
  }
  if (input.startsWith('?') || (/^[^/\s?#]*=/.test(input) && !/^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/.test(input))) {
    return { kind: 'query', query: input.replace(/^\?/, ''), note: 'Query string only: there is no scheme or host to show.' };
  }
  if (input.startsWith('/') || input.startsWith('.') || input.startsWith('#')) {
    const url = new URL(input, PLACEHOLDER_BASE);
    return { kind: 'relative', url, note: 'Relative URL: it has no scheme or host of its own, so only the path, query and fragment are shown.' };
  }
  // Looks like a bare domain (example.com/path, localhost:3000): assume https.
  if (/^[^\s/?#]+\.[^\s/?#]+/.test(input) || /^localhost(:\d+)?(\/|$)/i.test(input) || /^[a-z0-9.-]+:\d+/i.test(input)) {
    try {
      return { kind: 'url', url: new URL('https://' + input), note: 'No scheme was given, so https:// was assumed.' };
    } catch {
      return { kind: 'error', error: explain('https://' + input) };
    }
  }
  return { kind: 'error', error: 'This does not look like a URL. Include the scheme and host, as in https://example.com/page?x=1.' };
}

export const SAMPLE =
  'https://maps:s3cret@münchen.example:8443/routes/caf%C3%A9-tour/day-2?from=Marienplatz&to=English+Garden&stop=a&stop=b&avoid=&ferry#map';

export interface Part {
  label: string;
  value: string;
  extra?: string;
}

/** The labelled components of a parsed URL, in reading order. */
export function partsOf(parsed: Parsed): Part[] {
  if (parsed.kind === 'error' || parsed.kind === 'query') return [];
  const url = parsed.url;
  const out: Part[] = [];
  if (parsed.kind === 'url') {
    out.push({ label: 'Scheme', value: url.protocol.replace(/:$/, '') });
    if (url.username) out.push({ label: 'Username', value: decode(url.username, false) ?? url.username });
    if (url.password) out.push({ label: 'Password', value: decode(url.password, false) ?? url.password });
    if (url.hostname) {
      const uni = unicodeHost(url.hostname);
      out.push({ label: 'Host', value: uni });
      if (uni !== url.hostname) out.push({ label: 'Host (punycode)', value: url.hostname, extra: 'the form sent over the network' });
      const def = DEFAULT_PORTS[url.protocol];
      if (url.port) out.push({ label: 'Port', value: url.port, extra: def ? `default for ${url.protocol.slice(0, -1)} is ${def}` : '' });
      else if (def) out.push({ label: 'Port', value: def, extra: 'the default, not written in the URL' });
      if (url.origin && url.origin !== 'null') out.push({ label: 'Origin', value: url.origin });
    }
  }
  const opaque = parsed.kind === 'url' && !url.href.startsWith(url.protocol + '//');
  out.push({ label: opaque ? 'Path (opaque)' : 'Path', value: url.pathname });
  out.push({ label: 'Query', value: url.search.slice(1) });
  const frag = url.hash.slice(1);
  out.push({ label: 'Fragment', value: decode(frag, false) ?? frag });
  return out;
}

/** Decoded path segments; empty for opaque paths such as mailto:. */
export function segmentsOf(parsed: Parsed): { text: string; raw: string }[] {
  if (parsed.kind === 'error' || parsed.kind === 'query') return [];
  const url = parsed.url;
  if (parsed.kind === 'url' && !url.href.startsWith(url.protocol + '//')) return [];
  const segs = url.pathname.split('/').slice(1);
  if (segs.length === 1 && segs[0] === '') return [];
  return segs.map((s) => ({ text: s === '' ? '(empty segment)' : (decode(s, false) ?? s), raw: s }));
}

export function paramsOf(parsed: Parsed): Param[] {
  if (parsed.kind === 'error') return [];
  return parseQuery(parsed.kind === 'query' ? parsed.query : parsed.url.search);
}

/** The URL put back together from its parts and the (possibly edited) parameters. */
export function rebuildUrl(parsed: Parsed, params: Param[]): string {
  const q = buildQuery(params);
  if (parsed.kind === 'error') return '';
  if (parsed.kind === 'query') return q;
  const url = parsed.url;
  let base: string;
  if (parsed.kind === 'relative') base = url.pathname;
  else if (url.href.startsWith(url.protocol + '//')) {
    const auth = url.username || url.password ? `${url.username}${url.password ? ':' + url.password : ''}@` : '';
    base = `${url.protocol}//${auth}${url.host}${url.pathname}`;
  } else base = `${url.protocol}${url.pathname}`;
  return base + (q ? '?' + q : '') + url.hash;
}

// =================================================================== DOM

const rootEl = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="url-parser"]');
if (rootEl) init(rootEl);

function init(root: HTMLElement): void {
  const input = $<HTMLInputElement>('#urlp-input', root)!;
  const errorEl = $('#urlp-error', root)!;
  const noteEl = $('#urlp-note', root)!;
  const partsEl = $('#urlp-parts', root)!;
  const segList = $('#urlp-segments', root)!;
  const segWrap = $('#urlp-seg-wrap', root)!;
  const rows = $('#urlp-rows', root)!;
  const emptyRows = $('#urlp-noparams', root)!;
  const output = $<HTMLTextAreaElement>('#urlp-output', root)!;
  const plusBox = $<HTMLInputElement>('#urlp-plus', root)!;
  const viewRadios = $$<HTMLInputElement>('input[name="urlp-view"]', root);
  const addBtn = $<HTMLButtonElement>('#urlp-add', root)!;
  const jsonBtn = $<HTMLButtonElement>('#urlp-json', root)!;
  const countEl = $('#urlp-count', root)!;

  let parsed: Parsed = { kind: 'error', error: '' };
  let params: Param[] = [];

  const view = (): 'decoded' | 'encoded' => (viewRadios.find((r) => r.checked)?.value === 'encoded' ? 'encoded' : 'decoded');

  function renderParts(): void {
    partsEl.replaceChildren(
      ...partsOf(parsed).map((p) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.className = 'urlp-k';
        name.textContent = p.label;
        const code = document.createElement('code');
        code.className = 'urlp-v';
        code.textContent = p.value === '' ? '(empty)' : p.value;
        if (p.value === '') code.classList.add('urlp-empty');
        li.append(name, code);
        if (p.extra) {
          const ex = document.createElement('span');
          ex.className = 'urlp-x';
          ex.textContent = p.extra;
          li.append(ex);
        }
        if (p.value !== '') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-ghost btn-sm';
          btn.textContent = 'Copy';
          btn.setAttribute('aria-label', `Copy ${p.label.toLowerCase()}`);
          btn.addEventListener('click', () => void copyText(p.value));
          li.append(btn);
        }
        return li;
      })
    );
    const segs = segmentsOf(parsed);
    segWrap.hidden = segs.length === 0;
    segList.replaceChildren(
      ...segs.map((s, i) => {
        const li = document.createElement('li');
        const n = document.createElement('span');
        n.className = 'urlp-n';
        n.textContent = String(i + 1);
        const code = document.createElement('code');
        code.textContent = s.text;
        if (s.text !== s.raw && s.raw) li.title = `As written: ${s.raw}`;
        li.append(n, code);
        return li;
      })
    );
  }

  function display(raw: string): string {
    if (view() === 'encoded') return raw;
    return decode(raw, plusBox.checked) ?? raw;
  }

  function fromField(text: string, isName: boolean): string {
    // Edited spaces become %20, which means a space whichever way the server
    // reads +, and a typed + becomes %2B so it can never turn into a space.
    if (view() === 'decoded') return encode(text, false);
    // Encoded view: the raw form is typed as-is, but characters that would end
    // the parameter or the whole query still have to be escaped.
    let s = text.replace(/#/g, '%23').replace(/&/g, '%26').replace(/ /g, '%20');
    if (isName) s = s.replace(/=/g, '%3D');
    return s;
  }

  function field(value: string, aria: string): HTMLInputElement {
    const el = document.createElement('input');
    el.type = 'text';
    el.className = 'pane pane-mono';
    el.value = value;
    el.spellcheck = false;
    el.autocomplete = 'off';
    el.setAttribute('autocapitalize', 'off');
    el.setAttribute('aria-label', aria);
    return el;
  }

  function renderRows(focus?: { index: number; sel: string }): void {
    emptyRows.hidden = params.length > 0;
    countEl.textContent = params.length ? `${params.length} parameter${params.length === 1 ? '' : 's'}` : '';
    const names = params.map((p) => decode(p.name, plusBox.checked) ?? p.name);
    rows.replaceChildren(
      ...params.map((p, i) => {
        const li = document.createElement('li');
        li.className = 'urlp-row';
        const label = names[i] ? `"${names[i]}"` : `parameter ${i + 1}`;
        const nameIn = field(display(p.name), `Name of parameter ${i + 1}`);
        const valIn = field(display(p.value), `Value of parameter ${i + 1}`);
        if (view() === 'decoded' && (decode(p.value, plusBox.checked) === null || decode(p.name, plusBox.checked) === null)) {
          li.classList.add('urlp-bad');
          li.title = 'Malformed percent-encoding, shown as written';
        }
        nameIn.addEventListener('input', () => {
          p.name = fromField(nameIn.value, true);
          rebuild();
        });
        valIn.addEventListener('input', () => {
          p.value = fromField(valIn.value, false);
          if (valIn.value) p.hasEq = true;
          rebuild();
        });
        const actions = document.createElement('div');
        actions.className = 'urlp-actions';
        const mk = (text: string, aria: string, sel: string, fn: () => void, disabled = false): void => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn-ghost btn-sm';
          b.textContent = text;
          b.setAttribute('aria-label', aria);
          b.dataset.sel = sel;
          b.disabled = disabled;
          b.addEventListener('click', fn);
          actions.append(b);
        };
        mk('Up', `Move ${label} up`, 'up', () => move(i, -1), i === 0);
        mk('Down', `Move ${label} down`, 'down', () => move(i, 1), i === params.length - 1);
        mk('Remove', `Remove ${label}`, 'remove', () => {
          params.splice(i, 1);
          renderRows({ index: Math.min(i, params.length - 1), sel: 'remove' });
          if (!params.length) addBtn.focus();
          rebuild();
        });
        if (names[i] && names.indexOf(names[i]!) !== names.lastIndexOf(names[i]!)) li.classList.add('urlp-dup');
        li.append(nameIn, valIn, actions);
        return li;
      })
    );
    if (focus && focus.index >= 0) {
      const row = rows.children[focus.index] as HTMLElement | undefined;
      const target =
        focus.sel === 'input'
          ? row?.querySelector<HTMLElement>('input')
          : (row?.querySelector<HTMLButtonElement>(`[data-sel="${focus.sel}"]:not(:disabled)`) ?? row?.querySelector('input'));
      target?.focus();
    }
  }

  function move(i: number, dir: number): void {
    const j = i + dir;
    if (j < 0 || j >= params.length) return;
    [params[i], params[j]] = [params[j]!, params[i]!];
    renderRows({ index: j, sel: dir < 0 ? 'up' : 'down' });
    rebuild();
  }

  function rebuild(): void {
    output.value = rebuildUrl(parsed, params);
  }

  function parse(): void {
    parsed = parseInput(input.value);
    errorEl.textContent = parsed.kind === 'error' ? parsed.error : '';
    noteEl.textContent = parsed.kind === 'error' ? '' : parsed.note;
    if (parsed.kind === 'error' && input.value.trim()) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    params = paramsOf(parsed);
    addBtn.disabled = parsed.kind === 'error';
    jsonBtn.disabled = parsed.kind === 'error';
    renderParts();
    renderRows();
    rebuild();
  }

  input.addEventListener('input', parse);
  plusBox.addEventListener('change', () => renderRows());
  for (const r of viewRadios) r.addEventListener('change', () => renderRows());
  addBtn.addEventListener('click', () => {
    params.push({ name: '', value: '', hasEq: true });
    renderRows({ index: params.length - 1, sel: 'input' });
    rebuild();
  });
  jsonBtn.addEventListener('click', () => {
    const obj: Record<string, string | string[]> = {};
    for (const p of params) {
      const k = decode(p.name, plusBox.checked) ?? p.name;
      const v = decode(p.value, plusBox.checked) ?? p.value;
      const cur = obj[k];
      if (cur === undefined) obj[k] = v;
      else obj[k] = Array.isArray(cur) ? [...cur, v] : [cur, v];
    }
    void copyText(JSON.stringify(obj, null, 2));
  });
  for (const b of $$<HTMLButtonElement>('[data-urlp-example]', root)) {
    b.addEventListener('click', () => {
      input.value = b.dataset.urlpExample!;
      parse();
    });
  }

  parse();
}
