import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { textToBase64 } from '../../lib/bytes';

// =============================================================================
// 1. Shell tokenising
// =============================================================================

interface Tokens {
  words: string[];
  /** Text after an unquoted |, ;, && or > that was not part of the curl call. */
  trailing: string;
  hasVariables: boolean;
}

class ParseError extends Error {}

const ANSI: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };

/** Windows cmd escapes with ^; strip them so the rest parses like a quoted argv. */
function fromCmd(src: string): string {
  return src.replace(/\^\r?\n/g, ' ').replace(/\^(.)/g, '$1');
}

function tokenise(input: string): Tokens {
  let src = input.replace(/\r\n?/g, '\n');
  const cmd = /\^\n|\^"/.test(src);
  if (cmd) src = fromCmd(src);
  // PowerShell line continuation is a backtick at the end of a line.
  src = src.replace(/`\n/g, ' ');

  const words: string[] = [];
  let cur = '';
  let inWord = false;
  let hasVariables = false;
  let i = 0;
  const n = src.length;

  const end = () => {
    if (inWord) words.push(cur);
    cur = '';
    inWord = false;
  };

  while (i < n) {
    const c = src[i]!;
    if (c === ' ' || c === '\t' || c === '\n') {
      end();
      i++;
      continue;
    }
    if (c === '#' && !inWord) {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (!cmd && c === '\\') {
      if (src[i + 1] === '\n') {
        i += 2;
        continue;
      }
      if (i + 1 < n) {
        cur += src[i + 1];
        inWord = true;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (c === '|' || c === ';' || c === '>' || c === '<' || (c === '&' && src[i + 1] === '&')) {
      end();
      return { words, trailing: src.slice(i).trim(), hasVariables };
    }
    if (c === "'" && !cmd) {
      const close = src.indexOf("'", i + 1);
      if (close < 0) throw new ParseError('A single quote is never closed. Check that the command was copied in full.');
      cur += src.slice(i + 1, close);
      inWord = true;
      i = close + 1;
      continue;
    }
    if (c === '$' && src[i + 1] === "'" && !cmd) {
      // ANSI-C quoting, which Chrome's "Copy as cURL" uses for awkward bodies.
      i += 2;
      let closed = false;
      while (i < n) {
        const d = src[i]!;
        if (d === "'") {
          closed = true;
          i++;
          break;
        }
        if (d === '\\' && i + 1 < n) {
          const e = src[i + 1]!;
          if (e in ANSI) {
            cur += ANSI[e];
            i += 2;
          } else if (e === 'x') {
            const m = /^[0-9a-fA-F]{1,2}/.exec(src.slice(i + 2));
            cur += m ? String.fromCharCode(parseInt(m[0], 16)) : '\\x';
            i += 2 + (m ? m[0].length : 0);
          } else if (e === 'u' || e === 'U') {
            const m = (e === 'u' ? /^[0-9a-fA-F]{1,4}/ : /^[0-9a-fA-F]{1,8}/).exec(src.slice(i + 2));
            cur += m ? String.fromCodePoint(parseInt(m[0], 16)) : `\\${e}`;
            i += 2 + (m ? m[0].length : 0);
          } else if (/[0-7]/.test(e)) {
            const m = /^[0-7]{1,3}/.exec(src.slice(i + 1))!;
            cur += String.fromCharCode(parseInt(m[0], 8));
            i += 1 + m[0].length;
          } else {
            cur += `\\${e}`;
            i += 2;
          }
          continue;
        }
        cur += d;
        i++;
      }
      if (!closed) throw new ParseError("A $'…' string is never closed. Check that the command was copied in full.");
      inWord = true;
      continue;
    }
    if (c === '"') {
      i++;
      let closed = false;
      while (i < n) {
        const d = src[i]!;
        if (d === '"') {
          closed = true;
          i++;
          break;
        }
        if (d === '\\' && i + 1 < n) {
          const e = src[i + 1]!;
          if (e === '\n') {
            i += 2;
            continue;
          }
          if (e === '"' || e === '\\' || (!cmd && (e === '$' || e === '`'))) {
            cur += e;
            i += 2;
            continue;
          }
        }
        if (d === '$' && !cmd && /[A-Za-z_{]/.test(src[i + 1] ?? '')) hasVariables = true;
        cur += d;
        i++;
      }
      if (!closed) throw new ParseError('A double quote is never closed. Check that the command was copied in full.');
      inWord = true;
      continue;
    }
    if (c === '$' && /[A-Za-z_{]/.test(src[i + 1] ?? '')) hasVariables = true;
    cur += c;
    inWord = true;
    i++;
  }
  end();
  return { words, trailing: '', hasVariables };
}

// =============================================================================
// 2. curl option parsing
// =============================================================================

type BodySeg = { kind: 'text'; text: string } | { kind: 'file'; path: string; strip: boolean };

interface Part {
  name: string;
  value?: string;
  file?: string;
  filename?: string;
  type?: string;
  /** name=<file: the file's contents become a plain field value. */
  contents?: boolean;
}

interface Req {
  method: string;
  url: string;
  headers: [string, string][];
  body: null | { kind: 'text'; text: string } | { kind: 'file'; path: string; strip: boolean } | { kind: 'multipart'; parts: Part[] };
  auth: { user: string; pass: string } | null;
  insecure: boolean;
  follow: boolean;
  compressed: boolean;
  maxRedirs: number | null;
  timeout: number | null;
  notes: Note[];
}

interface Note {
  level: 'note' | 'warn' | 'secret';
  html: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const code = (s: string) => `<code>${esc(s)}</code>`;

/** Options that take a value (long names), and the short letters that alias them. */
const WITH_VALUE = new Set([
  'request', 'header', 'data', 'data-ascii', 'data-raw', 'data-binary', 'data-urlencode', 'json', 'form', 'form-string',
  'user', 'cookie', 'user-agent', 'referer', 'url', 'max-time', 'connect-timeout', 'oauth2-bearer', 'max-redirs', 'range',
  'output', 'write-out', 'retry', 'retry-delay', 'retry-max-time', 'dump-header', 'trace', 'trace-ascii', 'stderr',
  'limit-rate', 'keepalive-time', 'config', 'proxy', 'proxy-user', 'cacert', 'capath', 'cert', 'key', 'cert-type',
  'key-type', 'pass', 'resolve', 'connect-to', 'interface', 'upload-file', 'cookie-jar', 'unix-socket',
  'abstract-unix-socket', 'aws-sigv4', 'ciphers', 'request-target', 'proto', 'proto-redir', 'expect100-timeout',
  'speed-limit', 'speed-time', 'time-cond', 'variable', 'expand-url', 'header-file', 'proxy-header', 'local-port',
]);

const SHORT: Record<string, string> = {
  X: 'request', H: 'header', d: 'data', F: 'form', u: 'user', b: 'cookie', A: 'user-agent', e: 'referer', L: 'location',
  k: 'insecure', G: 'get', I: 'head', m: 'max-time', r: 'range', o: 'output', w: 'write-out', D: 'dump-header', K: 'config',
  x: 'proxy', U: 'proxy-user', E: 'cert', T: 'upload-file', c: 'cookie-jar', i: 'include', s: 'silent', S: 'show-error',
  v: 'verbose', f: 'fail', N: 'no-buffer', '#': 'progress-bar', g: 'globoff', '0': 'http1.0', '4': 'ipv4', '6': 'ipv6',
  j: 'junk-session-cookies', O: 'remote-name', J: 'remote-header-name', R: 'remote-time', Z: 'parallel', q: 'disable',
};

/** Flags that only change what curl prints or how it connects, safe to drop. */
const IGNORED = new Set([
  'include', 'silent', 'show-error', 'verbose', 'fail', 'fail-with-body', 'no-buffer', 'progress-bar', 'no-progress-meter',
  'globoff', 'http1.0', 'http1.1', 'http2', 'http2-prior-knowledge', 'http3', 'http3-only', 'tr-encoding', 'no-keepalive',
  'ipv4', 'ipv6', 'styled-output', 'no-styled-output', 'raw', 'path-as-is', 'tcp-nodelay', 'junk-session-cookies',
  'remote-name', 'remote-header-name', 'remote-time', 'create-dirs', 'output', 'write-out', 'retry', 'retry-delay',
  'retry-max-time', 'dump-header', 'trace', 'trace-ascii', 'stderr', 'limit-rate', 'keepalive-time', 'disable', 'parallel',
  'basic', 'ssl-no-revoke', 'retry-connrefused', 'retry-all-errors', 'compressed-ssh', 'remote-name-all', 'no-sessionid',
  'speed-limit', 'speed-time', 'expect100-timeout', 'proto', 'proto-redir', 'local-port', 'connect-timeout', 'cookie-jar',
]);

const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|apikey|x-auth-token|x-access-token|x-csrf-token|x-xsrf-token)$|token|secret|session|passw|api[-_]?key/i;
const SECRET_PARAM = /^(api[-_]?key|key|token|access[-_]?token|auth|password|passwd|secret|sig|signature|client[-_]?secret|session)$/i;

function parseCurl(input: string): Req {
  const trimmed = input.trim().replace(/^\$\s+/, '');
  if (!trimmed) throw new ParseError('Paste a curl command to convert.');
  const t = tokenise(trimmed);
  const words = t.words;
  if (!words.length) throw new ParseError('Paste a curl command to convert.');
  const first = words[0]!.replace(/^.*[\\/]/, '').toLowerCase();
  if (first !== 'curl' && first !== 'curl.exe') {
    throw new ParseError(`This starts with ${words[0]!.slice(0, 40)}, not curl. Paste the whole command, beginning with the word curl.`);
  }

  const notes: Note[] = [];
  const warn = (html: string) => notes.push({ level: 'warn', html });
  const note = (html: string) => notes.push({ level: 'note', html });

  let method: string | null = null;
  const headers: [string, string][] = [];
  const data: BodySeg[] = [];
  const dataKinds = new Set<string>();
  const urlencoded: string[] = [];
  let json = false;
  const parts: Part[] = [];
  let auth: Req['auth'] = null;
  let insecure = false;
  let follow = false;
  let compressed = false;
  let getMode = false;
  let head = false;
  let maxRedirs: number | null = null;
  let timeout: number | null = null;
  const urls: string[] = [];
  const ignored = new Set<string>();
  const unsupported = new Set<string>();
  let uploadFile: string | null = null;

  const addData = (raw: string, kind: string) => {
    dataKinds.add(kind);
    if ((kind === 'data' || kind === 'data-ascii' || kind === 'data-binary') && raw.startsWith('@')) {
      const path = raw.slice(1);
      if (path === '-') {
        warn(`${code(`${kind === 'data-binary' ? '--data-binary' : '-d'} @-`)} reads the body from standard input, which a script cannot see; replace the placeholder with your data.`);
        data.push({ kind: 'text', text: '<body from standard input>' });
      } else data.push({ kind: 'file', path, strip: kind !== 'data-binary' });
      return;
    }
    data.push({ kind: 'text', text: raw });
  };

  const addUrlencoded = (raw: string) => {
    dataKinds.add('data-urlencode');
    const at = raw.indexOf('@');
    const eq = raw.indexOf('=');
    if (at >= 0 && (eq < 0 || at < eq)) {
      warn(`${code(`--data-urlencode ${raw}`)} encodes a file's contents; the generated code holds a placeholder instead.`);
      const name = raw.slice(0, at);
      urlencoded.push(name ? `${name}=<url-encoded contents of ${raw.slice(at + 1)}>` : `<url-encoded contents of ${raw.slice(at + 1)}>`);
      return;
    }
    if (eq < 0) urlencoded.push(encodeURIComponent(raw));
    else if (eq === 0) urlencoded.push(encodeURIComponent(raw.slice(1)));
    else urlencoded.push(`${raw.slice(0, eq)}=${encodeURIComponent(raw.slice(eq + 1))}`);
  };

  const addForm = (raw: string, literal: boolean) => {
    const eq = raw.indexOf('=');
    if (eq <= 0) {
      warn(`${code(`-F ${raw}`)} has no name=value pair, so it was skipped.`);
      return;
    }
    const name = raw.slice(0, eq);
    let rest = raw.slice(eq + 1);
    if (literal) {
      parts.push({ name, value: rest });
      return;
    }
    const part: Part = { name };
    const pullAttr = (attr: string) => {
      const re = new RegExp(`;\\s*${attr}=("([^"]*)"|[^;]*)`, 'i');
      const m = re.exec(rest);
      if (!m) return undefined;
      rest = rest.slice(0, m.index) + rest.slice(m.index + m[0].length);
      return m[2] ?? m[1];
    };
    if (rest.startsWith('@') || rest.startsWith('<')) {
      const contents = rest.startsWith('<');
      rest = rest.slice(1);
      part.type = pullAttr('type');
      part.filename = pullAttr('filename');
      part.file = rest;
      if (contents) part.contents = true;
    } else {
      part.type = pullAttr('type');
      part.value = rest;
    }
    parts.push(part);
  };

  const handle = (opt: string, val: string | undefined) => {
    switch (opt) {
      case 'request':
        method = val!.toUpperCase();
        break;
      case 'header': {
        const v = val!;
        const colon = v.indexOf(':');
        if (colon <= 0) {
          if (v.endsWith(';')) headers.push([v.slice(0, -1).trim(), '']);
          else warn(`Header ${code(v)} has no colon, so it was skipped.`);
          break;
        }
        const hv = v.slice(colon + 1).trim();
        if (!hv) {
          note(`${code(v)} tells curl to remove its default ${esc(v.slice(0, colon))} header; it has no equivalent here and was skipped.`);
          break;
        }
        headers.push([v.slice(0, colon).trim(), hv]);
        break;
      }
      case 'data':
      case 'data-ascii':
      case 'data-binary':
      case 'data-raw':
        addData(val!, opt);
        break;
      case 'data-urlencode':
        addUrlencoded(val!);
        break;
      case 'json':
        json = true;
        addData(val!, 'json');
        break;
      case 'form':
        addForm(val!, false);
        break;
      case 'form-string':
        addForm(val!, true);
        break;
      case 'user': {
        const v = val!;
        const c = v.indexOf(':');
        if (c < 0) {
          warn(`${code(`-u ${v}`)} has no password, so curl would ask for one; the code uses an empty password.`);
          auth = { user: v, pass: '' };
        } else auth = { user: v.slice(0, c), pass: v.slice(c + 1) };
        break;
      }
      case 'cookie': {
        const v = val!;
        if (v.includes('=')) headers.push(['Cookie', v]);
        else warn(`${code(`-b ${v}`)} reads cookies from a file, which was skipped. Paste the cookie values as ${code('-b "name=value"')} instead.`);
        break;
      }
      case 'user-agent':
        headers.push(['User-Agent', val!]);
        break;
      case 'referer':
        headers.push(['Referer', val!.replace(/;auto$/, '')]);
        break;
      case 'oauth2-bearer':
        headers.push(['Authorization', `Bearer ${val!}`]);
        break;
      case 'range':
        headers.push(['Range', `bytes=${val!}`]);
        break;
      case 'url':
        urls.push(val!);
        break;
      case 'location':
      case 'location-trusted':
        follow = true;
        break;
      case 'insecure':
        insecure = true;
        break;
      case 'compressed':
        compressed = true;
        break;
      case 'get':
        getMode = true;
        break;
      case 'head':
        head = true;
        break;
      case 'max-redirs':
        maxRedirs = Number.parseInt(val!, 10);
        if (!Number.isFinite(maxRedirs)) maxRedirs = null;
        break;
      case 'max-time': {
        const s = Number.parseFloat(val!);
        if (Number.isFinite(s) && s > 0) timeout = s;
        break;
      }
      case 'upload-file':
        uploadFile = val!;
        break;
      default:
        if (IGNORED.has(opt)) ignored.add(opt);
        else unsupported.add(opt);
    }
  };

  for (let i = 1; i < words.length; i++) {
    const w = words[i]!;
    if (w.startsWith('--') && w.length > 2) {
      let name = w.slice(2);
      let val: string | undefined;
      const eq = name.indexOf('=');
      if (eq > 0 && WITH_VALUE.has(name.slice(0, eq))) {
        val = name.slice(eq + 1);
        name = name.slice(0, eq);
      }
      // curl accepts --no-<flag> to switch a boolean back off.
      if (name.startsWith('no-') && !WITH_VALUE.has(name) && !IGNORED.has(name)) {
        const base = name.slice(3);
        if (base === 'location') follow = false;
        else if (base === 'insecure') insecure = false;
        else if (base === 'compressed') compressed = false;
        continue;
      }
      if (WITH_VALUE.has(name) && val === undefined) {
        if (i + 1 >= words.length) {
          warn(`${code(`--${name}`)} is missing its value at the end of the command.`);
          break;
        }
        val = words[++i];
      }
      handle(name, val);
      continue;
    }
    if (w.startsWith('-') && w.length > 1) {
      // Short options can be bundled (-sSL) and can carry their value (-XPOST).
      for (let j = 1; j < w.length; j++) {
        const letter = w[j]!;
        const name = SHORT[letter];
        if (!name) {
          unsupported.add(`-${letter}`);
          continue;
        }
        if (WITH_VALUE.has(name)) {
          let val = w.slice(j + 1);
          if (!val) {
            if (i + 1 >= words.length) {
              warn(`${code(`-${letter}`)} is missing its value at the end of the command.`);
              break;
            }
            val = words[++i]!;
          }
          handle(name, val);
          break;
        }
        handle(name, undefined);
      }
      continue;
    }
    urls.push(w);
  }

  if (!urls.length) throw new ParseError('No URL found. A curl command needs an address such as https://example.com/.');
  if (urls.length > 1) warn(`The command lists ${urls.length} URLs; only the first, ${code(urls[0]!)}, was converted.`);

  let url = urls[0]!;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    note(`${code(url)} has no scheme, so ${code('http://')} was added, as curl itself does.`);
    url = `http://${url}`;
  }
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      warn(`${code(u.protocol)} URLs are not HTTP, so the generated HTTP code will not work for them.`);
    }
  } catch {
    warn(`${code(url)} does not look like a valid URL.`);
  }

  // Body
  let body: Req['body'] = null;
  const all = [...data];
  if (urlencoded.length) all.push({ kind: 'text', text: urlencoded.join('&') });
  if (parts.length && all.length) warn('The command mixes -F with -d; curl refuses that combination, so only the -F form fields were converted.');

  if (getMode && all.length) {
    const qs = all.map((s) => (s.kind === 'text' ? s.text : `<contents of ${s.path}>`)).join('&');
    url += (url.includes('?') ? '&' : '?') + qs;
  } else if (parts.length) {
    body = { kind: 'multipart', parts };
  } else if (all.length === 1 && all[0]!.kind === 'file') {
    body = { kind: 'file', path: all[0]!.path, strip: all[0]!.strip };
    if (all[0]!.strip) note(`${code(`-d @${all[0]!.path}`)}: curl strips line breaks from the file, and the generated code does the same. Use ${code('--data-binary')} to send it unchanged.`);
  } else if (all.length) {
    const sep = json && dataKinds.size === 1 ? '' : '&';
    const files = all.filter((s) => s.kind === 'file');
    if (files.length) warn('Mixing file contents (@file) with other data is not converted; the file parts are placeholders.');
    body = { kind: 'text', text: all.map((s) => (s.kind === 'text' ? s.text : `<contents of ${s.path}>`)).join(sep) };
  }

  if (uploadFile) {
    if (!body) body = { kind: 'file', path: uploadFile, strip: false };
    if (!method) method = 'PUT';
    note(`${code(`-T ${uploadFile}`)} uploads the file as the request body with PUT.`);
  }

  const hasHeader = (h: string) => headers.some(([k]) => k.toLowerCase() === h);
  if (json) {
    if (!hasHeader('content-type')) headers.push(['Content-Type', 'application/json']);
    if (!hasHeader('accept')) headers.push(['Accept', 'application/json']);
  } else if (body && body.kind !== 'multipart' && !hasHeader('content-type') && !uploadFile) {
    // curl labels -d data as a urlencoded form unless told otherwise.
    headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
  }

  if (!method) {
    if (head) method = 'HEAD';
    else if (getMode) method = 'GET';
    else if (body) method = 'POST';
    else method = 'GET';
  }
  if ((method === 'GET' || method === 'HEAD') && body) {
    warn(`A ${method} request with a body is unusual, and fetch refuses to send one. Check whether ${code('-X')} or ${code('-G')} was intended.`);
  }

  // Merge duplicate headers so every language sees one value per name.
  const merged: [string, string][] = [];
  for (const [k, v] of headers) {
    const prev = merged.find(([pk]) => pk.toLowerCase() === k.toLowerCase());
    if (prev) prev[1] += k.toLowerCase() === 'cookie' ? `; ${v}` : `, ${v}`;
    else merged.push([k, v]);
  }

  // Secrets
  const secretBits: string[] = [];
  for (const [k] of merged) if (SECRET_HEADER.test(k)) secretBits.push(`the ${code(k)} header`);
  if (auth) secretBits.push(`the ${code('-u')} user name and password`);
  try {
    const u = new URL(url);
    for (const k of u.searchParams.keys()) if (SECRET_PARAM.test(k)) secretBits.push(`the ${code(k)} query parameter`);
    if (u.password) secretBits.push('the password inside the URL');
  } catch {
    /* already reported */
  }
  if (secretBits.length) {
    notes.unshift({
      level: 'secret',
      html: `<strong>Credentials found:</strong> ${secretBits.join(', ')}. They are copied into the code exactly as written, so treat the snippet like a password: load the value from an environment variable before committing it, and rotate it if it has already been shared.`,
    });
  }

  if (t.hasVariables) warn('The command contains shell variables such as $TOKEN. They are copied literally; replace them with real values or read them from the environment.');
  if (t.trailing) note(`Everything from ${code(t.trailing.slice(0, 30))} onwards belongs to another shell command and was ignored.`);
  if (unsupported.size) {
    warn(`Not converted: ${[...unsupported].map((o) => code(o.startsWith('-') ? o : `--${o}`)).join(', ')}. ${unsupported.has('proxy') || unsupported.has('cert') || unsupported.has('cacert') ? 'Proxies and client certificates need setting up in each language separately.' : 'These options have no direct equivalent in the generated code.'}`);
  }
  if (ignored.size) {
    note(`Ignored because they only change curl's own output or connection handling: ${[...ignored].map((o) => code(`--${o}`)).join(', ')}.`);
  }

  return { method, url, headers: merged, body, auth, insecure, follow, compressed, maxRedirs, timeout, notes };
}

// =============================================================================
// 3. Code generation
// =============================================================================

const CTRL = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u2028\u2029]/g;
const hex4 = (c: string) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`;

function jsStr(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(CTRL, hex4)}'`;
}

function pyStr(s: string): string {
  return `'${s
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}'`;
}

function goStr(s: string): string {
  return `"${s
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}"`;
}

/** Raw backtick strings read better for JSON bodies; fall back when they cannot hold the text. */
function goLit(s: string): string {
  return /[`\r]/.test(s) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s) ? goStr(s) : `\`${s}\``;
}

function phpStr(s: string): string {
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s)) {
    // Single quotes cannot express control characters; switch to double quotes.
    return `"${s
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\$/g, '\\$')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}"`;
  }
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function headerValue(r: Req, name: string): string | undefined {
  return r.headers.find(([k]) => k.toLowerCase() === name)?.[1];
}

function jsonBody(r: Req): unknown {
  if (!r.body || r.body.kind !== 'text') return undefined;
  const ct = headerValue(r, 'content-type') ?? '';
  if (!/json/i.test(ct)) return undefined;
  try {
    const v: unknown = JSON.parse(r.body.text);
    return v !== null && typeof v === 'object' ? v : undefined;
  } catch {
    return undefined;
  }
}

function indentLines(text: string, pad: string, skipFirst = true): string {
  return text
    .split('\n')
    .map((l, i) => (skipFirst && i === 0 ? l : pad + l))
    .join('\n');
}

function pyValue(v: unknown, depth = 0): string {
  const pad = '    '.repeat(depth + 1);
  const close = '    '.repeat(depth);
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return pyStr(v);
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    return `[\n${v.map((x) => `${pad}${pyValue(x, depth + 1)},`).join('\n')}\n${close}]`;
  }
  const entries = Object.entries(v as Record<string, unknown>);
  if (!entries.length) return '{}';
  return `{\n${entries.map(([k, x]) => `${pad}${pyStr(k)}: ${pyValue(x, depth + 1)},`).join('\n')}\n${close}}`;
}

function basename(path: string): string {
  return path.replace(/^.*[\\/]/, '') || path;
}

// ---- JavaScript fetch -------------------------------------------------------

const FORBIDDEN = new Set(['accept-charset', 'accept-encoding', 'access-control-request-headers', 'access-control-request-method', 'connection', 'content-length', 'cookie', 'date', 'dnt', 'expect', 'host', 'keep-alive', 'origin', 'referer', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'via']);

function genFetch(r: Req): { code: string; notes: string[] } {
  const notes: string[] = [];
  const pre: string[] = [];
  const opts: string[] = [];
  if (r.method !== 'GET') opts.push(`method: ${jsStr(r.method)}`);
  const headers = r.headers.slice();
  if (r.auth) headers.push(['Authorization', `Basic ${textToBase64(`${r.auth.user}:${r.auth.pass}`)}`]);
  if (headers.length) opts.push(`headers: {\n${headers.map(([k, v]) => `    ${jsStr(k)}: ${jsStr(v)}`).join(',\n')}\n  }`);
  const blocked = headers.filter(([k]) => FORBIDDEN.has(k.toLowerCase()) || /^(sec-|proxy-)/i.test(k)).map(([k]) => k);
  if (blocked.length) notes.push(`Browsers silently drop ${blocked.map(code).join(', ')} from fetch requests; the code works as written in Node.js 18 or later.`);

  const obj = jsonBody(r);
  if (r.body?.kind === 'text') {
    if (obj !== undefined) opts.push(`body: JSON.stringify(${indentLines(JSON.stringify(obj, null, 2), '  ')})`);
    else opts.push(`body: ${jsStr(r.body.text)}`);
  } else if (r.body?.kind === 'file') {
    pre.push(`// The body is the contents of ${basename(r.body.path)}: a File from <input type="file">,`, '// or in Node.js: await readFile(...) from node:fs/promises.');
    pre.push(`const body = new Blob([/* contents of ${r.body.path} */]);`, '');
    opts.push('body');
  } else if (r.body?.kind === 'multipart') {
    pre.push('const form = new FormData();');
    for (const p of r.body.parts) {
      if (p.file !== undefined && !p.contents) {
        const type = p.type ? `, { type: ${jsStr(p.type)} }` : '';
        pre.push(`form.append(${jsStr(p.name)}, new Blob([/* contents of ${p.file} */]${type}), ${jsStr(p.filename ?? basename(p.file))});`);
      } else if (p.file !== undefined) {
        pre.push(`form.append(${jsStr(p.name)}, /* text contents of ${p.file} */ '');`);
      } else pre.push(`form.append(${jsStr(p.name)}, ${jsStr(p.value ?? '')});`);
    }
    pre.push('');
    opts.push('body: form');
    notes.push('fetch writes the multipart boundary and Content-Type itself, so do not set that header by hand.');
  }
  if (r.timeout) opts.push(`signal: AbortSignal.timeout(${Math.round(r.timeout * 1000)})`);
  if (r.insecure) notes.push(`${code('-k')} has no fetch equivalent: browsers always verify certificates. Fix or trust the certificate instead.`);

  const call = opts.length ? `await fetch(${jsStr(r.url)}, {\n  ${opts.join(',\n  ')}\n})` : `await fetch(${jsStr(r.url)})`;
  const accept = headerValue(r, 'accept') ?? '';
  const read = r.method === 'HEAD' ? '' : /json/i.test(accept) ? '\nconst data = await response.json();\nconsole.log(data);' : '\nconst text = await response.text();\nconsole.log(text);';
  return { code: `${pre.join('\n')}${pre.length ? '\n' : ''}const response = ${call};\nconsole.log(response.status);${read}\n`, notes };
}

// ---- Node.js axios ----------------------------------------------------------

function genAxios(r: Req): { code: string; notes: string[] } {
  const notes: string[] = [];
  const imports = ["import axios from 'axios';"];
  const pre: string[] = [];
  const opts: string[] = [`method: ${jsStr(r.method.toLowerCase())}`, `url: ${jsStr(r.url)}`];
  let headers = r.headers.slice();
  if (r.body?.kind === 'multipart') headers = headers.filter(([k]) => k.toLowerCase() !== 'content-type');
  if (headers.length) opts.push(`headers: {\n${headers.map(([k, v]) => `    ${jsStr(k)}: ${jsStr(v)}`).join(',\n')}\n  }`);
  const obj = jsonBody(r);
  if (r.body?.kind === 'text') {
    opts.push(`data: ${obj !== undefined ? indentLines(JSON.stringify(obj, null, 2).replace(/(?<!\\)"([A-Za-z_$][\w$]*)":/g, '$1:'), '  ') : jsStr(r.body.text)}`);
  } else if (r.body?.kind === 'file') {
    imports.push("import { readFile } from 'node:fs/promises';");
    opts.push(r.body.strip ? `data: (await readFile(${jsStr(r.body.path)}, 'utf8')).replace(/[\\r\\n]/g, '')` : `data: await readFile(${jsStr(r.body.path)})`);
  } else if (r.body?.kind === 'multipart') {
    const needsBlob = r.body.parts.some((p) => p.file !== undefined && !p.contents);
    const needsText = r.body.parts.some((p) => p.contents);
    if (needsBlob) imports.push("import { openAsBlob } from 'node:fs';");
    if (needsText) imports.push("import { readFile } from 'node:fs/promises';");
    pre.push('const form = new FormData();');
    for (const p of r.body.parts) {
      if (p.file !== undefined && !p.contents) {
        const type = p.type ? `, { type: ${jsStr(p.type)} }` : '';
        pre.push(`form.append(${jsStr(p.name)}, await openAsBlob(${jsStr(p.file)}${type}), ${jsStr(p.filename ?? basename(p.file))});`);
      } else if (p.file !== undefined) {
        pre.push(`form.append(${jsStr(p.name)}, await readFile(${jsStr(p.file)}, 'utf8'));`);
      } else pre.push(`form.append(${jsStr(p.name)}, ${jsStr(p.value ?? '')});`);
    }
    pre.push('');
    opts.push('data: form');
    if (needsBlob) notes.push(`${code('openAsBlob')} needs Node.js 19.8 or later.`);
  }
  if (r.auth) opts.push(`auth: {\n    username: ${jsStr(r.auth.user)},\n    password: ${jsStr(r.auth.pass)}\n  }`);
  if (r.timeout) opts.push(`timeout: ${Math.round(r.timeout * 1000)}`);
  if (r.follow && r.maxRedirs !== null) opts.push(`maxRedirects: ${r.maxRedirs}`);
  if (r.insecure) {
    imports.push("import https from 'node:https';");
    opts.push('httpsAgent: new https.Agent({ rejectUnauthorized: false })');
    notes.push('rejectUnauthorized: false turns off certificate checks, like -k. Keep it out of production code.');
  }
  return {
    code: `${imports.join('\n')}\n\n${pre.join('\n')}${pre.length ? '\n' : ''}const response = await axios({\n  ${opts.join(',\n  ')}\n});\n\nconsole.log(response.status);\nconsole.log(response.data);\n`,
    notes,
  };
}

// ---- Python requests --------------------------------------------------------

function genPython(r: Req): { code: string; notes: string[] } {
  const notes: string[] = [];
  const blocks: string[] = [];
  const args: string[] = [pyStr(r.url)];
  if (r.headers.length) {
    const hs = r.body?.kind === 'multipart' ? r.headers.filter(([k]) => k.toLowerCase() !== 'content-type') : r.headers;
    if (hs.length) {
      blocks.push(`headers = {\n${hs.map(([k, v]) => `    ${pyStr(k)}: ${pyStr(v)},`).join('\n')}\n}`);
      args.push('headers=headers');
    }
  }
  const obj = jsonBody(r);
  const ct = (headerValue(r, 'content-type') ?? '').toLowerCase();
  if (r.body?.kind === 'text') {
    if (obj !== undefined) {
      blocks.push(`json_data = ${pyValue(obj)}`);
      args.push('json=json_data');
    } else if (ct.startsWith('application/x-www-form-urlencoded') && /^[^&=]+=[^&]*(&[^&=]+=[^&]*)*$/.test(r.body.text)) {
      const pairs = [...new URLSearchParams(r.body.text)];
      const unique = new Set(pairs.map(([k]) => k)).size === pairs.length;
      if (unique && !r.body.text.includes('<')) {
        blocks.push(`data = {\n${pairs.map(([k, v]) => `    ${pyStr(k)}: ${pyStr(v)},`).join('\n')}\n}`);
      } else blocks.push(`data = ${pyStr(r.body.text)}`);
      args.push('data=data');
    } else {
      // Non-ASCII text must be sent as UTF-8 bytes; http.client would use Latin-1.
      blocks.push(`data = ${pyStr(r.body.text)}${/[^\x00-\x7f]/.test(r.body.text) ? '.encode()' : ''}`);
      args.push('data=data');
    }
  } else if (r.body?.kind === 'file') {
    blocks.push(
      r.body.strip
        ? `with open(${pyStr(r.body.path)}, 'rb') as f:\n    data = f.read().replace(b'\\n', b'').replace(b'\\r', b'')`
        : `with open(${pyStr(r.body.path)}, 'rb') as f:\n    data = f.read()`
    );
    args.push('data=data');
  } else if (r.body?.kind === 'multipart') {
    const lines = r.body.parts.map((p) => {
      if (p.file !== undefined && !p.contents) {
        const fname = pyStr(p.filename ?? basename(p.file));
        return `    ${pyStr(p.name)}: (${fname}, open(${pyStr(p.file)}, 'rb')${p.type ? `, ${pyStr(p.type)}` : ''}),`;
      }
      if (p.file !== undefined) return `    ${pyStr(p.name)}: (None, open(${pyStr(p.file)}, 'rb').read()),`;
      return `    ${pyStr(p.name)}: (None, ${pyStr(p.value ?? '')}${p.type ? `, ${pyStr(p.type)}` : ''}),`;
    });
    blocks.push(`files = {\n${lines.join('\n')}\n}`);
    args.push('files=files');
    notes.push('requests builds the multipart boundary and Content-Type header itself, so that header was left out.');
  }
  if (r.auth) args.push(`auth=(${pyStr(r.auth.user)}, ${pyStr(r.auth.pass)})`);
  if (r.timeout) args.push(`timeout=${r.timeout}`);
  if (r.insecure) {
    args.push('verify=False');
    notes.push('verify=False turns off certificate checks, like -k, and makes urllib3 print a warning on every request.');
  }
  const fn = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(r.method) ? `requests.${r.method.toLowerCase()}(` : `requests.request(${pyStr(r.method)}, `;
  const oneLine = `response = ${fn}${args.join(', ')})`;
  const call = oneLine.length <= 88 ? oneLine : `response = ${fn}\n    ${args.join(',\n    ')},\n)`;
  return { code: `import requests\n\n${blocks.join('\n\n')}${blocks.length ? '\n\n' : ''}${call}\n\nprint(response.status_code)\nprint(response.text)\n`, notes };
}

// ---- Go net/http ------------------------------------------------------------

function genGo(r: Req): { code: string; notes: string[] } {
  const notes: string[] = [];
  const imports = new Set(['fmt', 'io', 'log', 'net/http']);
  const lines: string[] = [];
  const check = ['\tif err != nil {', '\t\tlog.Fatal(err)', '\t}'];
  let bodyExpr = 'nil';
  let contentTypeFromWriter = false;

  if (r.body?.kind === 'text') {
    imports.add('strings');
    bodyExpr = `strings.NewReader(${goLit(r.body.text)})`;
  } else if (r.body?.kind === 'file') {
    imports.add('os');
    if (r.body.strip) {
      imports.add('strings');
      lines.push(`\traw, err := os.ReadFile(${goStr(r.body.path)})`, ...check, '\tbody := strings.NewReplacer("\\r", "", "\\n", "").Replace(string(raw))', '');
      bodyExpr = 'strings.NewReader(body)';
    } else {
      lines.push(`\tbody, err := os.Open(${goStr(r.body.path)})`, ...check, '\tdefer body.Close()', '');
      bodyExpr = 'body';
    }
  } else if (r.body?.kind === 'multipart') {
    imports.add('bytes');
    imports.add('mime/multipart');
    lines.push('\tvar buf bytes.Buffer', '\tw := multipart.NewWriter(&buf)');
    for (const p of r.body.parts) {
      if (p.file !== undefined) {
        imports.add('os');
        lines.push('\t{', `\t\tf, err := os.Open(${goStr(p.file)})`, '\t\tif err != nil {', '\t\t\tlog.Fatal(err)', '\t\t}');
        if (p.contents) {
          lines.push(`\t\tpart, err := w.CreateFormField(${goStr(p.name)})`);
        } else if (p.type) {
          imports.add('net/textproto');
          const disp = `form-data; name="${p.name.replace(/"/g, '\\"')}"; filename="${(p.filename ?? basename(p.file)).replace(/"/g, '\\"')}"`;
          lines.push('\t\th := make(textproto.MIMEHeader)', `\t\th.Set("Content-Disposition", ${goStr(disp)})`, `\t\th.Set("Content-Type", ${goStr(p.type)})`, '\t\tpart, err := w.CreatePart(h)');
        } else {
          lines.push(`\t\tpart, err := w.CreateFormFile(${goStr(p.name)}, ${goStr(p.filename ?? basename(p.file))})`);
        }
        lines.push('\t\tif err != nil {', '\t\t\tlog.Fatal(err)', '\t\t}', '\t\tif _, err := io.Copy(part, f); err != nil {', '\t\t\tlog.Fatal(err)', '\t\t}', '\t\tf.Close()', '\t}');
      } else {
        lines.push(`\tif err := w.WriteField(${goStr(p.name)}, ${goStr(p.value ?? '')}); err != nil {`, '\t\tlog.Fatal(err)', '\t}');
      }
    }
    lines.push('\tif err := w.Close(); err != nil {', '\t\tlog.Fatal(err)', '\t}', '');
    bodyExpr = '&buf';
    contentTypeFromWriter = true;
  }

  lines.push(`\treq, err := http.NewRequest(${goStr(r.method)}, ${goStr(r.url)}, ${bodyExpr})`, ...check);
  for (const [k, v] of r.headers) {
    if (contentTypeFromWriter && k.toLowerCase() === 'content-type') continue;
    if (k.toLowerCase() === 'host') lines.push(`\treq.Host = ${goStr(v)}`);
    else lines.push(`\treq.Header.Set(${goStr(k)}, ${goStr(v)})`);
  }
  if (contentTypeFromWriter) lines.push('\treq.Header.Set("Content-Type", w.FormDataContentType())');
  if (r.auth) lines.push(`\treq.SetBasicAuth(${goStr(r.auth.user)}, ${goStr(r.auth.pass)})`);
  if (r.headers.some(([k]) => k.toLowerCase() === 'accept-encoding')) {
    notes.push('Setting Accept-Encoding by hand stops Go from decompressing the response for you. Delete that header to get automatic gzip handling.');
  }

  const clientFields: string[] = [];
  if (r.timeout) {
    imports.add('time');
    clientFields.push(`Timeout: ${Number.isInteger(r.timeout) ? `${r.timeout} * time.Second` : `${Math.round(r.timeout * 1000)} * time.Millisecond`}`);
  }
  if (r.insecure) {
    imports.add('crypto/tls');
    clientFields.push('Transport: &http.Transport{\n\t\t\tTLSClientConfig: &tls.Config{InsecureSkipVerify: true},\n\t\t}');
    notes.push('InsecureSkipVerify turns off certificate checks, like -k. Keep it out of production code.');
  }
  lines.push('', clientFields.length ? `\tclient := &http.Client{\n\t\t${clientFields.join(',\n\t\t')},\n\t}` : '\tclient := &http.Client{}');
  lines.push(
    '\tresp, err := client.Do(req)',
    ...check,
    '\tdefer resp.Body.Close()',
    '',
    '\trespBody, err := io.ReadAll(resp.Body)',
    ...check,
    '\tfmt.Println(resp.Status)',
    '\tfmt.Printf("%s\\n", respBody)'
  );
  const sorted = [...imports].sort();
  return { code: `package main\n\nimport (\n${sorted.map((i) => `\t"${i}"`).join('\n')}\n)\n\nfunc main() {\n${lines.join('\n')}\n}\n`, notes };
}

// ---- PHP cURL ---------------------------------------------------------------

function genPhp(r: Req): { code: string; notes: string[] } {
  const notes: string[] = [];
  const pre: string[] = [];
  const opts: string[] = ['CURLOPT_RETURNTRANSFER => true'];
  const hasBody = !!r.body;
  if (r.method === 'HEAD') opts.push('CURLOPT_NOBODY => true');
  else if (!(r.method === 'GET' && !hasBody) && !(r.method === 'POST' && hasBody)) opts.push(`CURLOPT_CUSTOMREQUEST => ${phpStr(r.method)}`);
  else if (r.method === 'GET' && hasBody) opts.push("CURLOPT_CUSTOMREQUEST => 'GET'");
  const headers = r.body?.kind === 'multipart' ? r.headers.filter(([k]) => k.toLowerCase() !== 'content-type') : r.headers;
  if (headers.length) opts.push(`CURLOPT_HTTPHEADER => [\n${headers.map(([k, v]) => `        ${phpStr(`${k}: ${v}`)},`).join('\n')}\n    ]`);
  if (r.body?.kind === 'text') opts.push(`CURLOPT_POSTFIELDS => ${phpStr(r.body.text)}`);
  else if (r.body?.kind === 'file') {
    opts.push(
      r.body.strip
        ? `CURLOPT_POSTFIELDS => str_replace(["\\r", "\\n"], '', file_get_contents(${phpStr(r.body.path)}))`
        : `CURLOPT_POSTFIELDS => file_get_contents(${phpStr(r.body.path)})`
    );
  } else if (r.body?.kind === 'multipart') {
    const fields = r.body.parts.map((p) => {
      if (p.file !== undefined && !p.contents) {
        return `        ${phpStr(p.name)} => new CURLFile(${phpStr(p.file)}, ${p.type ? phpStr(p.type) : "''"}, ${phpStr(p.filename ?? basename(p.file))}),`;
      }
      if (p.file !== undefined) return `        ${phpStr(p.name)} => file_get_contents(${phpStr(p.file)}),`;
      return `        ${phpStr(p.name)} => ${phpStr(p.value ?? '')},`;
    });
    opts.push(`CURLOPT_POSTFIELDS => [\n${fields.join('\n')}\n    ]`);
    if (new Set(r.body.parts.map((p) => p.name)).size !== r.body.parts.length) {
      notes.push('PHP arrays cannot repeat a key, so form fields that share a name collapse to the last one.');
    }
  }
  if (r.auth) opts.push(`CURLOPT_USERPWD => ${phpStr(`${r.auth.user}:${r.auth.pass}`)}`);
  if (r.follow) {
    opts.push('CURLOPT_FOLLOWLOCATION => true');
    if (r.maxRedirs !== null) opts.push(`CURLOPT_MAXREDIRS => ${r.maxRedirs}`);
  }
  if (r.compressed) opts.push("CURLOPT_ENCODING => ''");
  if (r.insecure) {
    opts.push('CURLOPT_SSL_VERIFYPEER => false', 'CURLOPT_SSL_VERIFYHOST => 0');
    notes.push('Turning off VERIFYPEER and VERIFYHOST disables certificate checks, like -k. Keep it out of production code.');
  }
  if (r.timeout) opts.push(Number.isInteger(r.timeout) ? `CURLOPT_TIMEOUT => ${r.timeout}` : `CURLOPT_TIMEOUT_MS => ${Math.round(r.timeout * 1000)}`);
  return {
    code: `<?php\n\n${pre.join('\n')}$ch = curl_init(${phpStr(r.url)});\ncurl_setopt_array($ch, [\n    ${opts.join(',\n    ')},\n]);\n\n$response = curl_exec($ch);\nif ($response === false) {\n    echo 'Request failed: ' . curl_error($ch) . PHP_EOL;\n} else {\n    echo curl_getinfo($ch, CURLINFO_RESPONSE_CODE) . PHP_EOL;\n    echo $response . PHP_EOL;\n}\n`,
    notes,
  };
}

// =============================================================================
// 4. UI
// =============================================================================

const root = document.querySelector<HTMLElement>('[data-tool="curl-to-code"]');

if (root) {
  type Lang = 'fetch' | 'axios' | 'python' | 'go' | 'php';
  const LANGS: Record<Lang, { label: string; file: string; gen: (r: Req) => { code: string; notes: string[] } }> = {
    fetch: { label: 'JavaScript fetch', file: 'request.js', gen: genFetch },
    axios: { label: 'Node.js axios', file: 'request.mjs', gen: genAxios },
    python: { label: 'Python requests', file: 'request.py', gen: genPython },
    go: { label: 'Go net/http', file: 'main.go', gen: genGo },
    php: { label: 'PHP cURL', file: 'request.php', gen: genPhp },
  };
  const STORE = 'pk-curl-to-code-lang';

  const input = $<HTMLTextAreaElement>('#c2c-input', root)!;
  const sampleBtn = $<HTMLButtonElement>('#c2c-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#c2c-clear', root)!;
  const errorEl = $('#c2c-error', root)!;
  const langBtns = $$<HTMLButtonElement>('[data-lang]', root);
  const output = $<HTMLTextAreaElement>('#c2c-output', root)!;
  const outputLabel = $('#c2c-output-label', root)!;
  const downloadBtn = $<HTMLButtonElement>('#c2c-download', root)!;
  const notesEl = $('#c2c-notes', root)!;
  const statMethod = $('#c2c-stat-method', root)!;
  const statHost = $('#c2c-stat-host', root)!;
  const statHeaders = $('#c2c-stat-headers', root)!;
  const statBody = $('#c2c-stat-body', root)!;
  const SAMPLE = input.value;

  let lang: Lang = 'fetch';
  try {
    const saved = localStorage.getItem(STORE);
    if (saved && saved in LANGS) lang = saved as Lang;
  } catch {
    /* storage unavailable */
  }

  function bodyLabel(r: Req): string {
    if (!r.body) return 'None';
    if (r.body.kind === 'multipart') return `Form, ${r.body.parts.length} part${r.body.parts.length === 1 ? '' : 's'}`;
    if (r.body.kind === 'file') return `File ${basename(r.body.path)}`;
    if (jsonBody(r) !== undefined) return `JSON, ${new TextEncoder().encode(r.body.text).length} B`;
    return `${new TextEncoder().encode(r.body.text).length} B`;
  }

  function renderNotes(list: Note[]): void {
    if (!list.length) {
      notesEl.innerHTML = '<li>Nothing to flag: every option in the command was converted.</li>';
      return;
    }
    notesEl.innerHTML = list
      .map((n) => {
        const cls = n.level === 'secret' ? ' class="c2c-secret"' : n.level === 'warn' ? ' class="c2c-warn"' : '';
        const lead = n.level === 'note' ? '' : n.level === 'warn' ? '<strong>Warning:</strong> ' : '';
        return `<li${cls}>${lead}${n.html}</li>`;
      })
      .join('');
  }

  function convert(): void {
    langBtns.forEach((b) => {
      const on = b.dataset.lang === lang;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    });
    outputLabel.textContent = LANGS[lang].label;

    let req: Req;
    try {
      req = parseCurl(input.value);
    } catch (e) {
      const msg = e instanceof ParseError ? e.message : 'This command could not be read. Check that it was copied in full.';
      errorEl.textContent = input.value.trim() ? msg : '';
      output.value = '';
      downloadBtn.disabled = true;
      for (const s of [statMethod, statHost, statHeaders, statBody]) s.textContent = '–';
      notesEl.innerHTML = '<li>Notes about unsupported options and credentials appear here.</li>';
      return;
    }
    errorEl.textContent = '';
    const out = LANGS[lang].gen(req);
    output.value = out.code;
    downloadBtn.disabled = false;
    statMethod.textContent = req.method;
    try {
      statHost.textContent = new URL(req.url).host || '–';
    } catch {
      statHost.textContent = '–';
    }
    statHeaders.textContent = String(req.headers.length + (req.auth ? 1 : 0));
    statBody.textContent = bodyLabel(req);
    const followNote: Note[] =
      !req.follow && lang !== 'php'
        ? [{ level: 'note', html: `curl only follows redirects with ${code('-L')}, but ${esc(LANGS[lang].label.split(' ').pop()!)} follows them by default.` }]
        : [];
    renderNotes([...req.notes, ...out.notes.map((html) => ({ level: 'note' as const, html })), ...followNote]);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(convert, 120);
  });

  langBtns.forEach((b) =>
    b.addEventListener('click', () => {
      lang = (b.dataset.lang as Lang) ?? 'fetch';
      try {
        localStorage.setItem(STORE, lang);
      } catch {
        /* storage unavailable */
      }
      convert();
    })
  );

  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE;
    convert();
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    convert();
    input.focus();
  });
  downloadBtn.addEventListener('click', () => {
    if (output.value) downloadText(output.value, LANGS[lang].file);
  });

  convert();
}
