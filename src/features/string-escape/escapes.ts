/**
 * Escape and unescape functions for twelve string syntaxes. Each unescape
 * throws EscapeError with a user-facing message (and position) on input that
 * the target syntax would reject.
 */
// he ships without type declarations; type the one function used here.
// @ts-ignore
import heLib from 'he';

const he = heLib as { decode(text: string, options?: { isAttributeValue?: boolean }): string };

export class EscapeError extends Error {}

export type Mode =
  | 'json'
  | 'js'
  | 'html'
  | 'attr'
  | 'xml'
  | 'url'
  | 'regex'
  | 'sql'
  | 'csv'
  | 'shell'
  | 'c'
  | 'java';

export interface Options {
  asciiOnly: boolean;
  wrap: boolean;
  quote: "'" | '"' | '`';
  plus: boolean;
  strictUrl: boolean;
  sqlDialect: 'standard' | 'mysql';
  csvDelimiter: ',' | ';' | '\t';
  csvAlways: boolean;
  csvFormula: boolean;
}

export interface Result {
  text: string;
  /** Extra information for the user (not an error). */
  note?: string;
}

const hex = (n: number, w: number) => n.toString(16).toUpperCase().padStart(w, '0');

function pos(s: string, i: number): string {
  const before = s.slice(0, i);
  const line = (before.match(/\n/g)?.length ?? 0) + 1;
  if (line === 1) return `position ${i + 1}`;
  return `line ${line}, character ${i - before.lastIndexOf('\n')}`;
}

function describe(ch: string): string {
  const cp = ch.codePointAt(0)!;
  if (ch === '\n') return 'a raw line break';
  if (ch === '\r') return 'a raw carriage return';
  if (ch === '\t') return 'a raw tab';
  if (cp < 0x20 || cp === 0x7f) return `control character U+${hex(cp, 4)}`;
  return `“${ch}”`;
}

/** \uXXXX for BMP, surrogate pair for astral (JSON, Java, C#). */
function u16(cp: number): string {
  if (cp <= 0xffff) return `\\u${hex(cp, 4)}`;
  const v = cp - 0x10000;
  return `\\u${hex(0xd800 + (v >> 10), 4)}\\u${hex(0xdc00 + (v & 0x3ff), 4)}`;
}

/** Strip one pair of matching surrounding quotes, if present. */
function unwrap(s: string, quotes: string[]): { body: string; offset: number; stripped: string | null } {
  if (s.length >= 2) {
    for (const q of quotes) {
      if (s.startsWith(q) && s.endsWith(q)) return { body: s.slice(q.length, s.length - q.length), offset: q.length, stripped: q };
    }
  }
  return { body: s, offset: 0, stripped: null };
}

// ---------- JSON ----------

function jsonEscape(s: string, o: Options): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (ch === '"') out += '\\"';
    else if (ch === '\\') out += '\\\\';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\b') out += '\\b';
    else if (ch === '\f') out += '\\f';
    else if (cp < 0x20 || cp === 0x2028 || cp === 0x2029) out += u16(cp);
    else if (o.asciiOnly && cp > 0x7e) out += u16(cp);
    else out += ch;
  }
  return o.wrap ? `"${out}"` : out;
}

function readHex(s: string, i: number, n: number, what: string, base: number): number {
  const digits = s.slice(i, i + n);
  if (digits.length < n || !/^[0-9a-fA-F]+$/.test(digits)) {
    throw new EscapeError(`${what} at ${pos(s, base)} needs exactly ${n} hex digits, but found “${digits}”.`);
  }
  return parseInt(digits, 16);
}

function jsonUnescape(raw: string): Result {
  const { body: s, offset, stripped } = unwrap(raw, ['"']);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    const cp = ch.charCodeAt(0);
    if (ch === '"') throw new EscapeError(`Unescaped “"” at ${pos(raw, i + offset)}. Inside a JSON string a double quote must be written \\".`);
    if (cp < 0x20) throw new EscapeError(`JSON strings cannot contain ${describe(ch)} (at ${pos(raw, i + offset)}); it must be escaped, for example as \\n.`);
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const e = s[i + 1];
    if (e === undefined) throw new EscapeError('The input ends with a lone backslash, which starts an escape that never finishes.');
    const map: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
    if (e in map) {
      out += map[e];
      i++;
    } else if (e === 'u') {
      out += String.fromCharCode(readHex(s, i + 2, 4, '\\u escape', i + offset));
      i += 5;
    } else {
      throw new EscapeError(`\\${e} at ${pos(raw, i + offset)} is not a JSON escape. JSON only allows \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX.`);
    }
  }
  return { text: out, note: stripped ? 'The surrounding double quotes were removed before unescaping.' : undefined };
}

// ---------- JavaScript ----------

function jsEscape(s: string, o: Options): string {
  const q = o.quote;
  let out = '';
  const chars = Array.from(s);
  for (let k = 0; k < chars.length; k++) {
    const ch = chars[k]!;
    const cp = ch.codePointAt(0)!;
    if (ch === '\\') out += '\\\\';
    else if (ch === q) out += '\\' + q;
    else if (q === '`' && ch === '$' && chars[k + 1] === '{') out += '\\$';
    else if (ch === '\n') out += q === '`' ? '\n' : '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\b') out += '\\b';
    else if (ch === '\f') out += '\\f';
    else if (ch === '\v') out += '\\v';
    else if (cp === 0) out += /[0-9]/.test(chars[k + 1] ?? '') ? '\\x00' : '\\0';
    else if (cp < 0x20 || cp === 0x7f) out += `\\x${hex(cp, 2)}`;
    else if (cp === 0x2028 || cp === 0x2029) out += `\\u${hex(cp, 4)}`;
    else if (o.asciiOnly && cp > 0x7e) out += cp > 0xffff ? `\\u{${hex(cp, 1)}}` : `\\u${hex(cp, 4)}`;
    else out += ch;
  }
  return o.wrap ? q + out + q : out;
}

function jsUnescape(raw: string): Result {
  const { body: s, offset, stripped } = unwrap(raw, ["'", '"', '`']);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const at = i + offset;
    const e = s[i + 1];
    if (e === undefined) throw new EscapeError('The input ends with a lone backslash, which starts an escape that never finishes.');
    const simple: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v' };
    if (e in simple) {
      out += simple[e];
      i++;
    } else if (e === '0' && !/[0-9]/.test(s[i + 2] ?? '')) {
      out += '\0';
      i++;
    } else if (/[1-9]/.test(e) || e === '0') {
      throw new EscapeError(`\\${e} at ${pos(raw, at)} is a legacy octal escape, which strict-mode code and template literals reject. Use \\x or \\u instead.`);
    } else if (e === 'x') {
      out += String.fromCharCode(readHex(s, i + 2, 2, '\\x escape', at));
      i += 3;
    } else if (e === 'u' && s[i + 2] === '{') {
      const close = s.indexOf('}', i + 3);
      const digits = close === -1 ? '' : s.slice(i + 3, close);
      if (!/^[0-9a-fA-F]{1,6}$/.test(digits) || parseInt(digits, 16) > 0x10ffff) {
        throw new EscapeError(`The \\u{…} escape at ${pos(raw, at)} needs 1 to 6 hex digits naming a code point up to 10FFFF.`);
      }
      out += String.fromCodePoint(parseInt(digits, 16));
      i = close;
    } else if (e === 'u') {
      out += String.fromCharCode(readHex(s, i + 2, 4, '\\u escape', at));
      i += 5;
    } else if (e === '\r' && s[i + 2] === '\n') {
      i += 2; // line continuation
    } else if (e === '\n' || e === '\r' || e === '\u2028' || e === '\u2029') {
      i++; // line continuation
    } else {
      out += e; // identity escape: \' \" \\ \` \$ and any other character
      i++;
    }
  }
  return { text: out, note: stripped ? `The surrounding ${stripped} quotes were removed before unescaping.` : undefined };
}

// ---------- HTML ----------

function htmlEscape(s: string, attr: boolean): string {
  let out = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (attr) out = out.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  return out;
}

function htmlUnescape(s: string, attr: boolean): Result {
  return { text: he.decode(s, { isAttributeValue: attr }) };
}

// ---------- XML ----------

function checkXmlChars(s: string): void {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const bad =
      (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) ||
      c === 0xfffe ||
      c === 0xffff ||
      (c >= 0xd800 && c <= 0xdbff && !(s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff)) ||
      (c >= 0xdc00 && c <= 0xdfff && !(s.charCodeAt(i - 1) >= 0xd800 && s.charCodeAt(i - 1) <= 0xdbff));
    if (bad) {
      throw new EscapeError(
        `U+${hex(c, 4)} at ${pos(s, i)} cannot appear in an XML 1.0 document at all, not even as a character reference. Remove it, or carry the value in Base64.`
      );
    }
  }
}

function xmlEscape(s: string): string {
  checkXmlChars(s);
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function xmlUnescape(s: string): Result {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '<') throw new EscapeError(`A raw “<” at ${pos(s, i)} is not allowed in XML text; it must be written &lt;.`);
    if (ch !== '&') {
      out += ch;
      continue;
    }
    const semi = s.indexOf(';', i);
    const ref = semi === -1 ? '' : s.slice(i + 1, semi);
    if (semi === -1 || semi - i > 12 || !/^(#[0-9]+|#x[0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*)$/.test(ref)) {
      throw new EscapeError(`A bare “&” at ${pos(s, i)} is not allowed in XML; write it as &amp;.`);
    }
    if (ref[0] === '#') {
      const cp = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      const legal = cp === 0x9 || cp === 0xa || cp === 0xd || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || (cp >= 0x10000 && cp <= 0x10ffff);
      if (!legal) throw new EscapeError(`&${ref}; at ${pos(s, i)} refers to a character XML 1.0 does not allow.`);
      out += String.fromCodePoint(cp);
    } else if (ref in named) {
      out += named[ref];
    } else {
      throw new EscapeError(
        `&${ref}; at ${pos(s, i)} is not defined in XML, which only predefines &amp; &lt; &gt; &quot; and &apos;. If this is HTML, use an HTML mode; otherwise the document needs a DTD that declares it.`
      );
    }
    i = semi;
  }
  return { text: out };
}

// ---------- URL component ----------

function urlEscape(s: string, o: Options): string {
  let out: string;
  try {
    out = encodeURIComponent(s);
  } catch {
    const i = s.search(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
    throw new EscapeError(`A lone surrogate at ${pos(s, Math.max(0, i))} has no UTF-8 form, so it cannot be percent-encoded.`);
  }
  if (o.strictUrl) out = out.replace(/[!'()*]/g, (c) => '%' + hex(c.charCodeAt(0), 2));
  if (o.plus) out = out.replace(/%20/g, '+');
  return out;
}

function urlUnescape(s: string, o: Options): Result {
  const src = o.plus ? s.replace(/\+/g, ' ') : s;
  const badPct = src.search(/%(?![0-9a-fA-F]{2})/);
  if (badPct !== -1) {
    throw new EscapeError(`“%” at ${pos(s, badPct)} is not followed by two hex digits. A literal percent sign is written %25.`);
  }
  try {
    return { text: decodeURIComponent(src) };
  } catch {
    throw new EscapeError('The percent-escapes are well formed but spell bytes that are not valid UTF-8 (for example %E9 on its own, which is Latin-1 for é). This tool decodes UTF-8 only.');
  }
}

// ---------- Regular expression ----------

function regexEscape(s: string): string {
  return s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
}

function regexUnescape(s: string): Result {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch !== '\\') {
      if (/[*+?()[\]{}|^$]/.test(ch)) {
        throw new EscapeError(`“${ch}” at ${pos(s, i)} is an unescaped regex operator, so this is a pattern rather than an escaped literal string.`);
      }
      if (ch === '.') {
        throw new EscapeError(`An unescaped “.” at ${pos(s, i)} matches any character, so this is a pattern rather than an escaped literal string.`);
      }
      out += ch;
      continue;
    }
    const e = s[i + 1];
    if (e === undefined) throw new EscapeError('The input ends with a lone backslash.');
    const ctl: Record<string, string> = { n: '\n', r: '\r', t: '\t', f: '\f', v: '\v', '0': '\0' };
    if (e in ctl) {
      out += ctl[e];
      i++;
    } else if (e === 'x') {
      out += String.fromCharCode(readHex(s, i + 2, 2, '\\x escape', i));
      i += 3;
    } else if (e === 'u' && s[i + 2] === '{') {
      const close = s.indexOf('}', i + 3);
      const digits = close === -1 ? '' : s.slice(i + 3, close);
      if (!/^[0-9a-fA-F]{1,6}$/.test(digits)) throw new EscapeError(`The \\u{…} escape at ${pos(s, i)} is malformed.`);
      out += String.fromCodePoint(parseInt(digits, 16));
      i = close;
    } else if (e === 'u') {
      out += String.fromCharCode(readHex(s, i + 2, 4, '\\u escape', i));
      i += 5;
    } else if (/[dDwWsSbBpPk1-9cq]/.test(e)) {
      throw new EscapeError(`\\${e} at ${pos(s, i)} is a regex class or assertion, not an escaped character, so the input cannot be turned back into a single literal string.`);
    } else {
      out += e;
      i++;
    }
  }
  return { text: out };
}

// ---------- SQL ----------

function sqlEscape(s: string, o: Options): string {
  if (s.includes('\0') && o.sqlDialect === 'standard') {
    throw new EscapeError('The input contains a NUL character (U+0000), which most databases cannot store in a text literal at all. Bind it as a parameter or a binary value instead.');
  }
  let out: string;
  if (o.sqlDialect === 'mysql') {
    out = s.replace(/[\\'"\0\n\r\x1a]/g, (c) => {
      switch (c) {
        case '\0':
          return '\\0';
        case '\n':
          return '\\n';
        case '\r':
          return '\\r';
        case '\x1a':
          return '\\Z';
        default:
          return '\\' + c;
      }
    });
  } else {
    out = s.replace(/'/g, "''");
  }
  return o.wrap ? `'${out}'` : out;
}

function sqlUnescape(raw: string, o: Options): Result {
  const { body: s, offset, stripped } = unwrap(raw, ["'"]);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === "'") {
      if (s[i + 1] === "'") {
        out += "'";
        i++;
        continue;
      }
      throw new EscapeError(`A single quote at ${pos(raw, i + offset)} would end the literal early; inside a SQL string it is written ''.`);
    }
    if (ch === '\\' && o.sqlDialect === 'mysql') {
      const e = s[i + 1];
      if (e === undefined) throw new EscapeError('The input ends with a lone backslash.');
      const map: Record<string, string> = { '0': '\0', n: '\n', r: '\r', t: '\t', b: '\b', Z: '\x1a' };
      // MySQL keeps the backslash in \% and \_ so LIKE still sees them as literals.
      out += e in map ? map[e] : e === '%' || e === '_' ? '\\' + e : e;
      i++;
      continue;
    }
    out += ch;
  }
  return { text: out, note: stripped ? 'The surrounding single quotes were removed before unescaping.' : undefined };
}

// ---------- CSV ----------

function csvEscape(s: string, o: Options): Result {
  let v = s;
  let note: string | undefined;
  if (o.csvFormula && /^[=+\-@\t\r]/.test(v)) {
    v = "'" + v;
    note = 'The value starts with a character a spreadsheet may treat as a formula, so a leading apostrophe was added.';
  }
  const needs = o.csvAlways || v.includes(o.csvDelimiter) || /["\r\n]/.test(v) || /^\s|\s$/.test(v);
  return { text: needs ? `"${v.replace(/"/g, '""')}"` : v, note: note ?? (needs ? undefined : 'Nothing in this value needs quoting, so it is written as is.') };
}

function csvUnescape(s: string): Result {
  if (!s.startsWith('"')) {
    const q = s.indexOf('"');
    if (q !== -1) throw new EscapeError(`A double quote at ${pos(s, q)} in an unquoted field is invalid under RFC 4180; the whole field should be wrapped in quotes with the quote doubled.`);
    return { text: s, note: 'The field is not quoted, so it is already its own value.' };
  }
  if (s.length < 2 || !s.endsWith('"')) throw new EscapeError('The field opens with a double quote but does not end with one.');
  const body = s.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '"') {
      if (body[i + 1] === '"') {
        out += '"';
        i++;
        continue;
      }
      throw new EscapeError(`A lone double quote at ${pos(s, i + 1)} ends the field early; inside a quoted field it is written "".`);
    }
    out += body[i];
  }
  return { text: out };
}

// ---------- POSIX shell ----------

function shellEscape(s: string): string {
  if (s === '') return "''";
  return "'" + s.replace(/'/g, "'\\''") + "'";
}

function shellUnescape(s: string): Result {
  let out = '';
  let i = 0;
  const trimmed = s.replace(/^\s+|\s+$/g, '');
  const start = s.indexOf(trimmed);
  const t = trimmed;
  while (i < t.length) {
    const ch = t[i]!;
    if (ch === "'") {
      const end = t.indexOf("'", i + 1);
      if (end === -1) throw new EscapeError(`The single quote at ${pos(s, start + i)} is never closed.`);
      out += t.slice(i + 1, end);
      i = end + 1;
    } else if (ch === '"') {
      let j = i + 1;
      for (; j < t.length && t[j] !== '"'; j++) {
        if (t[j] === '\\' && /[$`"\\\n]/.test(t[j + 1] ?? '')) {
          if (t[j + 1] !== '\n') out += t[j + 1];
          j++;
        } else if (t[j] === '$' || t[j] === '`') {
          throw new EscapeError(`“${t[j]}” at ${pos(s, start + j)} inside double quotes triggers expansion, so the result depends on the shell environment and cannot be unescaped statically.`);
        } else out += t[j];
      }
      if (j >= t.length) throw new EscapeError(`The double quote at ${pos(s, start + i)} is never closed.`);
      i = j + 1;
    } else if (ch === '\\') {
      if (i + 1 >= t.length) throw new EscapeError('The input ends with a lone backslash.');
      if (t[i + 1] !== '\n') out += t[i + 1];
      i += 2;
    } else if (/\s/.test(ch)) {
      throw new EscapeError(`Unquoted whitespace at ${pos(s, start + i)} splits this into more than one shell word. Quote the whole value, or unescape one word at a time.`);
    } else if (/[$`|&;<>()*?[\]{}~#]/.test(ch) && !(ch === '#' && i > 0)) {
      throw new EscapeError(`Unquoted “${ch}” at ${pos(s, start + i)} is special to the shell (expansion, globbing or a control operator), so the value is not a plain quoted word.`);
    } else {
      out += ch;
      i++;
    }
  }
  return { text: out };
}

// ---------- C / C++ ----------

function cEscape(s: string, o: Options): string {
  let out = '';
  const chars = Array.from(s);
  for (let k = 0; k < chars.length; k++) {
    const ch = chars[k]!;
    const cp = ch.codePointAt(0)!;
    const map: Record<string, string> = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t', '\b': '\\b', '\f': '\\f', '\v': '\\v', '\x07': '\\a' };
    if (ch in map) out += map[ch];
    else if (ch === '?' && chars[k + 1] === '?') out += '?\\'; // break a trigraph: ?? becomes ?\?
    else if (cp < 0x20 || cp === 0x7f) out += '\\' + cp.toString(8).padStart(3, '0');
    else if (o.asciiOnly && cp > 0x7e) out += cp > 0xffff ? `\\U${hex(cp, 8)}` : `\\u${hex(cp, 4)}`;
    else out += ch;
  }
  return o.wrap ? `"${out}"` : out;
}

// ---------- Java / C# ----------

function javaEscape(s: string, o: Options): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const map: Record<string, string> = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t', '\b': '\\b', '\f': '\\f' };
    if (ch in map) out += map[ch];
    else if (cp < 0x20 || cp === 0x7f) out += `\\u${hex(cp, 4)}`;
    else if (o.asciiOnly && cp > 0x7e) out += u16(cp);
    else out += ch;
  }
  return o.wrap ? `"${out}"` : out;
}

/** Shared unescape for C, C++, Java and C# literals. */
function cLikeUnescape(raw: string): Result {
  const { body: s, offset, stripped } = unwrap(raw, ['"']);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '"') throw new EscapeError(`Unescaped “"” at ${pos(raw, i + offset)} would end the string literal; write it as \\".`);
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const at = i + offset;
    const e = s[i + 1];
    if (e === undefined) throw new EscapeError('The input ends with a lone backslash, which starts an escape that never finishes.');
    const simple: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', a: '\x07', '\\': '\\', '"': '"', "'": "'", '?': '?', s: ' ' };
    if (e in simple) {
      out += simple[e];
      i++;
    } else if (/[0-7]/.test(e)) {
      const m = /^[0-7]{1,3}/.exec(s.slice(i + 1))![0];
      out += String.fromCharCode(parseInt(m, 8));
      i += m.length;
    } else if (e === 'x') {
      const m = /^[0-9a-fA-F]+/.exec(s.slice(i + 2));
      if (!m) throw new EscapeError(`\\x at ${pos(raw, at)} is not followed by any hex digits.`);
      // C reads every following hex digit; more than two is almost always a bug in the source.
      const digits = m[0].length > 2 ? m[0].slice(0, 2) : m[0];
      out += String.fromCharCode(parseInt(digits, 16));
      i += 1 + digits.length;
    } else if (e === 'u') {
      out += String.fromCharCode(readHex(s, i + 2, 4, '\\u escape', at));
      i += 5;
    } else if (e === 'U') {
      const cp = readHex(s, i + 2, 8, '\\U escape', at);
      if (cp > 0x10ffff) throw new EscapeError(`\\U${s.slice(i + 2, i + 10)} at ${pos(raw, at)} is beyond the last Unicode code point, 10FFFF.`);
      out += String.fromCodePoint(cp);
      i += 9;
    } else {
      throw new EscapeError(`\\${e} at ${pos(raw, at)} is not a recognised escape in C, C++, Java or C#.`);
    }
  }
  return { text: out, note: stripped ? 'The surrounding double quotes were removed before unescaping.' : undefined };
}

// ---------- dispatch ----------

export function escape(mode: Mode, s: string, o: Options): Result {
  switch (mode) {
    case 'json':
      return { text: jsonEscape(s, o) };
    case 'js':
      return { text: jsEscape(s, o) };
    case 'html':
      return { text: htmlEscape(s, false) };
    case 'attr':
      return { text: htmlEscape(s, true) };
    case 'xml':
      return { text: xmlEscape(s) };
    case 'url':
      return { text: urlEscape(s, o) };
    case 'regex':
      return { text: regexEscape(s) };
    case 'sql':
      return { text: sqlEscape(s, o) };
    case 'csv':
      return csvEscape(s, o);
    case 'shell':
      return { text: shellEscape(s) };
    case 'c':
      return { text: cEscape(s, o) };
    case 'java':
      return { text: javaEscape(s, o) };
  }
}

export function unescape(mode: Mode, s: string, o: Options): Result {
  switch (mode) {
    case 'json':
      return jsonUnescape(s);
    case 'js':
      return jsUnescape(s);
    case 'html':
      return htmlUnescape(s, false);
    case 'attr':
      return htmlUnescape(s, true);
    case 'xml':
      return xmlUnescape(s);
    case 'url':
      return urlUnescape(s, o);
    case 'regex':
      return regexUnescape(s);
    case 'sql':
      return sqlUnescape(s, o);
    case 'csv':
      return csvUnescape(s);
    case 'shell':
      return shellUnescape(s);
    case 'c':
    case 'java':
      return cLikeUnescape(s);
  }
}
