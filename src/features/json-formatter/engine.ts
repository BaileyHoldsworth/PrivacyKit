/**
 * The JSON work behind the formatter: parse, sort, serialise, measure, locate
 * errors, and answer tree-view child requests. Pure functions over one piece
 * of module state (the last parsed value), so the same code runs in the Web
 * Worker and, if workers are unavailable, on the main thread.
 */

export type Mode = 'format' | 'minify' | 'validate';

export interface ProcessRequest {
  type: 'process';
  id: number;
  text: string;
  mode: Mode;
  indent: number | '\t';
  sort: boolean;
}

export interface ChildrenRequest {
  type: 'children';
  id: number;
  gen: number;
  path: (string | number)[];
  offset: number;
  limit: number;
}

export type Request = ProcessRequest | ChildrenRequest;

export interface ErrorInfo {
  message: string;
  pos: number;
  line: number;
  col: number;
  lineStart: number;
  lineEnd: number;
  /** Lines before, at and after the error; each already windowed for long lines. */
  excerpt: { num: number; text: string; caret: number | null }[];
}

export type ProcessResult =
  | {
      type: 'process';
      id: number;
      ok: true;
      gen: number;
      output: string | null;
      keys: number;
      depth: number;
      bytes: number;
      rootKind: Kind;
      rootCount: number;
      sortFailed: boolean;
    }
  | { type: 'process'; id: number; ok: false; error: ErrorInfo };

export type Kind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export interface Entry {
  key: string | number;
  kind: Kind;
  /** Rendered scalar, or the child count for containers. */
  preview: string;
  count: number;
}

export interface ChildrenResult {
  type: 'children';
  id: number;
  gen: number;
  entries: Entry[];
  total: number;
}

export type Response = ProcessResult | ChildrenResult;

let lastValue: unknown;
let gen = 0;

// ------------------------------------------------------------ error finding

const WS = new Set([32, 9, 10, 13]);
const NUMBER_RE = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

function describe(s: string, i: number): string {
  if (i >= s.length) return 'the end of the input';
  const c = s[i]!;
  if (c === '\n') return 'a line break';
  if (c === '\t') return 'a tab';
  return `“${c}”`;
}

/**
 * Walks the text with the RFC 8259 grammar and returns the first offending
 * offset. Native JSON.parse decides validity; this exists because browsers
 * disagree on whether (and how) they report a position, and Safari often
 * reports none.
 */
export function scanError(s: string): { pos: number; message: string } | null {
  const n = s.length;
  let i = 0;
  const stack: number[] = []; // 0 object, 1 array
  type State = 'value' | 'firstValue' | 'key' | 'firstKey' | 'colon' | 'after';
  let state: State = 'value';
  let lastComma = -1;
  let afterComma = false;
  const fail = (message: string, pos = i) => ({ pos: Math.min(pos, n), message });

  const skipWs = () => {
    while (i < n && WS.has(s.charCodeAt(i))) i++;
  };

  const scanString = (): { pos: number; message: string } | null => {
    const open = i;
    i++;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 34) {
        i++;
        return null;
      }
      if (c === 92) {
        const e = s[i + 1];
        if (e === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) return fail('A \\u escape needs exactly four hex digits.');
          i += 6;
          continue;
        }
        if (e !== undefined && '"\\/bfnrt'.includes(e)) {
          i += 2;
          continue;
        }
        return fail(`“\\${e ?? ''}” is not a valid escape. JSON allows \\" \\\\ \\/ \\b \\f \\n \\r \\t and \\uXXXX.`);
      }
      if (c < 0x20) {
        return fail(
          c === 10
            ? 'A string runs onto a new line. Close the quote first, or write the line break as \\n.'
            : 'Strings cannot contain raw control characters such as tabs; escape them (\\t).'
        );
      }
      i++;
    }
    return fail('This string is never closed: the closing double quote is missing.', open);
  };

  for (;;) {
    skipWs();
    const commaJustSeen = afterComma;
    afterComma = false;
    if (state === 'value' || state === 'firstValue') {
      if (i >= n) {
        return fail(stack.length ? 'The input ends where a value was expected.' : 'The input is empty or only whitespace.');
      }
      const c = s[i]!;
      if (c === ']' && state === 'firstValue') {
        stack.pop();
        i++;
        state = 'after';
        continue;
      }
      if (c === '{') {
        stack.push(0);
        i++;
        state = 'firstKey';
        continue;
      }
      if (c === '[') {
        stack.push(1);
        i++;
        state = 'firstValue';
        continue;
      }
      if (c === '"') {
        const e = scanString();
        if (e) return e;
        state = 'after';
        continue;
      }
      if (c === '-' || (c >= '0' && c <= '9')) {
        NUMBER_RE.lastIndex = i;
        const m = NUMBER_RE.exec(s);
        if (!m) return fail('This is not a valid number.');
        i += m[0].length;
        if (/^-?0$/.test(m[0]) && /[0-9]/.test(s[i] ?? '')) return fail('Numbers cannot have leading zeros.', i - 1);
        if (s[i] === '.' || /[eE]/.test(s[i] ?? '')) return fail('This number is incomplete: digits must follow “.” or “e”.');
        state = 'after';
        continue;
      }
      if (s.startsWith('true', i) || s.startsWith('null', i)) {
        i += 4;
        state = 'after';
        continue;
      }
      if (s.startsWith('false', i)) {
        i += 5;
        state = 'after';
        continue;
      }
      if ((c === ']' || c === '}') && commaJustSeen) return fail(`Trailing comma: remove the comma before this “${c}”.`, lastComma);
      if (c === "'") return fail('Strings must use double quotes, not single quotes.');
      if (c === '/') return fail('Comments are not allowed in JSON.');
      const word = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 20))?.[0];
      if (word) {
        const hint: Record<string, string> = {
          True: 'use lowercase true',
          False: 'use lowercase false',
          None: 'use null',
          undefined: 'use null',
          NaN: 'NaN has no JSON form; use null or a string',
          Infinity: 'Infinity has no JSON form; use null or a string',
        };
        return fail(`“${word}” is not a JSON value${hint[word] ? `: ${hint[word]}` : '. Strings need double quotes'}.`);
      }
      return fail(`Expected a value but found ${describe(s, i)}.`);
    }

    if (state === 'key' || state === 'firstKey') {
      if (i >= n) return fail('The input ends inside an object: a property name or “}” is missing.');
      const c = s[i]!;
      if (c === '}' && state === 'firstKey') {
        stack.pop();
        i++;
        state = 'after';
        continue;
      }
      if (c === '}' && commaJustSeen) return fail('Trailing comma: remove the comma before this “}”.', lastComma);
      if (c === "'") return fail('Property names must use double quotes, not single quotes.');
      if (c !== '"') {
        return fail(
          /[A-Za-z_$]/.test(c)
            ? 'Property names must be wrapped in double quotes.'
            : `Expected a double-quoted property name but found ${describe(s, i)}.`
        );
      }
      const e = scanString();
      if (e) return e;
      state = 'colon';
      continue;
    }

    if (state === 'colon') {
      if (s[i] !== ':') return fail(`Expected “:” after the property name but found ${describe(s, i)}.`);
      i++;
      state = 'value';
      continue;
    }

    // state === 'after'
    if (stack.length === 0) {
      if (i < n) return fail(`Unexpected ${describe(s, i)} after the end of the JSON value. Only one top-level value is allowed.`);
      return null;
    }
    const top = stack[stack.length - 1]!;
    const close = top === 0 ? '}' : ']';
    if (i >= n) return fail(`The input ends before the closing “${close}”.`);
    const c = s[i]!;
    if (c === ',') {
      lastComma = i;
      afterComma = true;
      i++;
      state = top === 0 ? 'key' : 'value';
      continue;
    }
    if (c === close) {
      stack.pop();
      i++;
      continue;
    }
    if (c === '"' || c === '{' || c === '[' || /[0-9tfn-]/.test(c)) {
      return fail(`A comma is missing before this value (expected “,” or “${close}”).`);
    }
    return fail(`Expected “,” or “${close}” but found ${describe(s, i)}.`);
  }
}

/** Fallback when the scanner and JSON.parse disagree: read the browser's own position. */
function positionFromMessage(message: string, text: string): number | null {
  let m = message.match(/line (\d+) column (\d+)/i);
  if (m) {
    const line = Number(m[1]);
    let at = 0;
    for (let l = 1; l < line; l++) {
      const nl = text.indexOf('\n', at);
      if (nl === -1) break;
      at = nl + 1;
    }
    return at + Number(m[2]) - 1;
  }
  m = message.match(/position (\d+)/i);
  return m ? Number(m[1]) : null;
}

const WINDOW = 36;

function windowLine(text: string, caret: number | null): { text: string; caret: number | null } {
  const plain = text.replace(/\t/g, ' ');
  if (plain.length <= WINDOW * 2) return { text: plain, caret };
  const centre = caret ?? 0;
  let start = Math.max(0, centre - WINDOW);
  const end = Math.min(plain.length, start + WINDOW * 2);
  start = Math.max(0, end - WINDOW * 2);
  const lead = start > 0 ? '…' : '';
  const tail = end < plain.length ? '…' : '';
  return { text: lead + plain.slice(start, end) + tail, caret: caret === null ? null : caret - start + lead.length };
}

export function locate(text: string, pos: number, message: string): ErrorInfo {
  let line = 1;
  let lineStart = 0;
  for (let i = text.indexOf('\n'); i !== -1 && i < pos; i = text.indexOf('\n', i + 1)) {
    line++;
    lineStart = i + 1;
  }
  let lineEnd = text.indexOf('\n', lineStart);
  if (lineEnd === -1) lineEnd = text.length;
  const col = pos - lineStart + 1;

  const excerpt: ErrorInfo['excerpt'] = [];
  // Two lines before, the bad line, one after.
  const starts: number[] = [lineStart];
  let s = lineStart;
  for (let k = 0; k < 2 && s > 0; k++) {
    s = text.lastIndexOf('\n', s - 2) + 1;
    starts.unshift(s);
  }
  const after = lineEnd < text.length ? lineEnd + 1 : -1;
  if (after !== -1) starts.push(after);
  const firstNum = line - starts.indexOf(lineStart);
  starts.forEach((st, idx) => {
    let en = text.indexOf('\n', st);
    if (en === -1) en = text.length;
    const raw = text.slice(st, Math.min(en, st + 4000)).replace(/\r$/, '');
    const isBad = st === lineStart;
    excerpt.push({ num: firstNum + idx, ...windowLine(raw, isBad ? pos - lineStart : null) });
  });
  return { message, pos, line, col, lineStart, lineEnd, excerpt };
}

// ------------------------------------------------------------ value helpers

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(src).sort()) out[k] = sortKeysDeep(src[k]);
    return out;
  }
  return value;
}

/** Iterative walk: survives pathologically deep nesting (100k+ levels). */
function statsOf(rootValue: unknown): { keys: number; depth: number } {
  let keys = 0;
  let maxDepth = 0;
  const stack: [unknown, number][] = [[rootValue, rootValue !== null && typeof rootValue === 'object' ? 1 : 0]];
  while (stack.length) {
    const [v, d] = stack.pop()!;
    if (d > maxDepth) maxDepth = d;
    if (Array.isArray(v)) {
      for (const item of v) if (item !== null && typeof item === 'object') stack.push([item, d + 1]);
    } else if (v !== null && typeof v === 'object') {
      const names = Object.keys(v as Record<string, unknown>);
      keys += names.length;
      for (const k of names) {
        const item = (v as Record<string, unknown>)[k];
        if (item !== null && typeof item === 'object') stack.push([item, d + 1]);
      }
    }
  }
  return { keys, depth: maxDepth };
}

function kindOf(v: unknown): Kind {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  const t = typeof v;
  return t === 'object' ? 'object' : t === 'string' ? 'string' : t === 'number' ? 'number' : 'boolean';
}

function countOf(v: unknown): number {
  if (Array.isArray(v)) return v.length;
  if (v !== null && typeof v === 'object') return Object.keys(v).length;
  return 0;
}

function utf8Length(s: string): number {
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

const PREVIEW_MAX = 240;

function entry(key: string | number, v: unknown): Entry {
  const kind = kindOf(v);
  let preview = '';
  if (kind === 'string') {
    const str = v as string;
    preview = JSON.stringify(str.length > PREVIEW_MAX ? str.slice(0, PREVIEW_MAX) : str);
    if (str.length > PREVIEW_MAX) preview = `${preview.slice(0, -1)}…" (${str.length.toLocaleString()} characters)`;
  } else if (kind === 'number' || kind === 'boolean' || kind === 'null') preview = String(v);
  return { key, kind, preview, count: countOf(v) };
}

// ------------------------------------------------------------ entry point

export function handle(req: Request): Response {
  if (req.type === 'children') {
    if (req.gen !== gen) return { type: 'children', id: req.id, gen: req.gen, entries: [], total: 0 };
    let node: unknown = lastValue;
    for (const p of req.path) node = (node as Record<string | number, unknown>)[p];
    const entries: Entry[] = [];
    let total = 0;
    if (Array.isArray(node)) {
      total = node.length;
      const end = Math.min(total, req.offset + req.limit);
      for (let i = req.offset; i < end; i++) entries.push(entry(i, node[i]));
    } else if (node !== null && typeof node === 'object') {
      const keys = Object.keys(node);
      total = keys.length;
      const end = Math.min(total, req.offset + req.limit);
      for (let i = req.offset; i < end; i++) entries.push(entry(keys[i]!, (node as Record<string, unknown>)[keys[i]!]));
    }
    return { type: 'children', id: req.id, gen: req.gen, entries, total };
  }

  const text = req.text;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    const native = err instanceof Error ? err.message : String(err);
    const found = scanError(text);
    if (found) return { type: 'process', id: req.id, ok: false, error: locate(text, found.pos, found.message) };
    const pos = positionFromMessage(native, text) ?? 0;
    return { type: 'process', id: req.id, ok: false, error: locate(text, pos, native.replace(/\s+/g, ' ').slice(0, 200)) };
  }

  let sortFailed = false;
  if (req.sort && req.mode !== 'validate') {
    try {
      value = sortKeysDeep(value);
    } catch {
      sortFailed = true; // deeper than the call stack allows: keep original order
    }
  }

  const { keys, depth } = statsOf(value);
  let output: string | null = null;
  if (req.mode === 'format') output = JSON.stringify(value, null, req.indent);
  else if (req.mode === 'minify') output = JSON.stringify(value);

  // Validate leaves the tree's value alone so open tree nodes keep working.
  if (req.mode !== 'validate') {
    lastValue = value;
    gen++;
  }
  return {
    type: 'process',
    id: req.id,
    ok: true,
    gen,
    output,
    keys,
    depth,
    bytes: utf8Length(output ?? text),
    rootKind: kindOf(value),
    rootCount: countOf(value),
    sortFailed,
  };
}
