/**
 * Source-preserving XML pretty-printer and minifier.
 *
 * The input is tokenised (not round-tripped through the DOM), so entity
 * references, attribute quoting, comments, CDATA sections, processing
 * instructions and the DOCTYPE come out exactly as they went in; only the
 * whitespace between tags changes. Callers check well-formedness first with
 * DOMParser, so this tokeniser can trust the structure it is given.
 *
 * Whitespace rule: whitespace-only text inside an element that holds no other
 * character data is layout and may be re-indented or dropped. An element with
 * real text (or CDATA) among its children is mixed content, and so is any
 * element under xml:space="preserve"; those are written out inline, byte for
 * byte, because the spaces inside them can carry meaning.
 *
 * Every walk is iterative, so pathologically deep nesting cannot overflow the
 * call stack.
 */

export type XmlMode = 'format' | 'minify' | 'analyse';

export interface XmlOptions {
  mode: XmlMode;
  /** One level of indentation, e.g. '  ', '    ' or '\t'. */
  indent: string;
  stripComments: boolean;
}

export interface XmlStats {
  elements: number;
  attributes: number;
  depth: number;
  comments: number;
  cdata: number;
}

export interface XmlResult {
  output: string;
  stats: XmlStats;
  /** Encoding named in the XML declaration, if any (e.g. "ISO-8859-1"). */
  declaredEncoding: string | null;
}

const EL = 0;
const TEXT = 1;
const COMMENT = 2;
const CDATA = 3;
const PI = 4;
const DECL = 5;

interface ElNode {
  k: typeof EL;
  name: string;
  open: string;
  selfClosing: boolean;
  /** Holds non-whitespace text or CDATA: written inline, unchanged. */
  mixed: boolean;
  /** Under xml:space="preserve". */
  preserve: boolean;
  children: XNode[];
}

interface LeafNode {
  k: typeof TEXT | typeof COMMENT | typeof CDATA | typeof PI | typeof DECL;
  raw: string;
  /** Text nodes only: whitespace-only. */
  ws: boolean;
}

type XNode = ElNode | LeafNode;

export class XmlTokenError extends Error {}

function isWhitespace(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c !== 32 && c !== 10 && c !== 9 && c !== 13) return false;
  }
  return true;
}

/** Collapse whitespace outside quoted values and tighten it around "=". */
function normaliseSegment(seg: string): string {
  return seg.replace(/\s+/g, ' ').replace(/ ?= ?/g, '=');
}

interface StartTag {
  end: number;
  open: string;
  name: string;
  attrs: number;
  selfClosing: boolean;
}

function readStartTag(s: string, lt: number): StartTag {
  const n = s.length;
  const parts: string[] = [];
  let i = lt + 1;
  let segStart = i;
  let attrs = 0;
  while (i < n) {
    const c = s.charCodeAt(i);
    if (c === 34 || c === 39) {
      const close = s.indexOf(c === 34 ? '"' : "'", i + 1);
      if (close < 0) throw new XmlTokenError('An attribute value is missing its closing quote.');
      parts.push(normaliseSegment(s.slice(segStart, i)), s.slice(i, close + 1));
      i = close + 1;
      segStart = i;
      continue;
    }
    if (c === 61) attrs++;
    if (c === 62) {
      parts.push(normaliseSegment(s.slice(segStart, i)));
      // Whitespace before "/>" is kept as a single space if the source had any.
      const body = parts.join('').trimEnd();
      const selfClosing = body.endsWith('/');
      const name = /^[^\s/>]+/.exec(body)?.[0] ?? '';
      return { end: i + 1, open: `<${body}>`, name, attrs, selfClosing };
    }
    i++;
  }
  throw new XmlTokenError('A start tag is never closed with ">".');
}

/** End index (exclusive) of a <!DOCTYPE …> or other <!…> declaration. */
function readDeclaration(s: string, lt: number): number {
  const n = s.length;
  let depth = 0;
  let quote = 0;
  let i = lt + 2;
  while (i < n) {
    const c = s.charCodeAt(i);
    if (quote) {
      if (c === quote) quote = 0;
    } else if (c === 34 || c === 39) {
      quote = c;
    } else if (c === 91) {
      depth++;
    } else if (c === 93) {
      depth--;
    } else if (c === 60 && s.startsWith('<!--', i)) {
      const e = s.indexOf('-->', i + 4);
      if (e < 0) break;
      i = e + 3;
      continue;
    } else if (c === 62 && depth <= 0) {
      return i + 1;
    }
    i++;
  }
  throw new XmlTokenError('A <!DOCTYPE> declaration is never closed.');
}

function parse(s: string, stats: XmlStats): ElNode {
  const doc: ElNode = { k: EL, name: '', open: '', selfClosing: false, mixed: false, preserve: false, children: [] };
  const stack: ElNode[] = [doc];
  let cur = doc;
  const n = s.length;
  let pos = 0;

  const addText = (raw: string) => {
    const ws = isWhitespace(raw);
    if (!ws) cur.mixed = true;
    cur.children.push({ k: TEXT, raw, ws });
  };

  while (pos < n) {
    const lt = s.indexOf('<', pos);
    if (lt === -1) {
      addText(s.slice(pos));
      break;
    }
    if (lt > pos) addText(s.slice(pos, lt));
    const c1 = s.charCodeAt(lt + 1);

    if (c1 === 33) {
      // <!-- comment -->, <![CDATA[ … ]]> or <!DOCTYPE …>
      if (s.startsWith('<!--', lt)) {
        const end = s.indexOf('-->', lt + 4);
        if (end < 0) throw new XmlTokenError('A comment is never closed with "-->".');
        cur.children.push({ k: COMMENT, raw: s.slice(lt, end + 3), ws: false });
        stats.comments++;
        pos = end + 3;
      } else if (s.startsWith('<![CDATA[', lt)) {
        const end = s.indexOf(']]>', lt + 9);
        if (end < 0) throw new XmlTokenError('A CDATA section is never closed with "]]>".');
        cur.children.push({ k: CDATA, raw: s.slice(lt, end + 3), ws: false });
        cur.mixed = true;
        stats.cdata++;
        pos = end + 3;
      } else {
        const end = readDeclaration(s, lt);
        cur.children.push({ k: DECL, raw: s.slice(lt, end), ws: false });
        pos = end;
      }
      continue;
    }

    if (c1 === 63) {
      const end = s.indexOf('?>', lt + 2);
      if (end < 0) throw new XmlTokenError('A processing instruction is never closed with "?>".');
      cur.children.push({ k: PI, raw: s.slice(lt, end + 2), ws: false });
      pos = end + 2;
      continue;
    }

    if (c1 === 47) {
      const end = s.indexOf('>', lt + 2);
      if (end < 0) throw new XmlTokenError('An end tag is never closed with ">".');
      if (stack.length > 1) {
        stack.pop();
        cur = stack[stack.length - 1]!;
      }
      pos = end + 1;
      continue;
    }

    const tag = readStartTag(s, lt);
    const space = /\sxml:space=(["'])(preserve|default)\1/.exec(tag.open)?.[2];
    const el: ElNode = {
      k: EL,
      name: tag.name,
      open: tag.open,
      selfClosing: tag.selfClosing,
      mixed: false,
      preserve: space ? space === 'preserve' : cur.preserve,
      children: [],
    };
    stats.elements++;
    stats.attributes += tag.attrs;
    cur.children.push(el);
    if (!tag.selfClosing) {
      stack.push(el);
      cur = el;
      if (stack.length - 1 > stats.depth) stats.depth = stack.length - 1;
    } else if (stack.length > stats.depth) {
      stats.depth = stack.length;
    }
    pos = tag.end;
  }
  return doc;
}

const closeTag = (el: ElNode) => `</${el.name}>`;

/**
 * Append an element (or the document's children) with no added whitespace.
 * keepWs keeps whitespace-only text; it switches on for good once the walk
 * enters mixed content or an xml:space="preserve" element.
 */
function writeInline(start: ElNode, keepWs: boolean, strip: boolean, parts: string[], isDoc = false): void {
  if (!isDoc) {
    parts.push(start.open);
    if (start.selfClosing) return;
  }
  const frames: { el: ElNode; i: number; keep: boolean; doc: boolean }[] = [
    { el: start, i: 0, keep: keepWs || start.mixed || start.preserve, doc: isDoc },
  ];
  while (frames.length) {
    const f = frames[frames.length - 1]!;
    if (f.i >= f.el.children.length) {
      frames.pop();
      if (!f.doc) parts.push(closeTag(f.el));
      continue;
    }
    const c = f.el.children[f.i++]!;
    if (c.k === EL) {
      parts.push(c.open);
      if (!c.selfClosing) frames.push({ el: c, i: 0, keep: f.keep || c.mixed || c.preserve, doc: false });
    } else if (c.k === TEXT) {
      if (f.keep || !c.ws) parts.push(c.raw);
    } else if (!(strip && c.k === COMMENT)) {
      parts.push(c.raw);
    }
  }
}

function writePretty(doc: ElNode, unit: string, strip: boolean): string {
  const lines: string[] = [];
  const pads: string[] = [''];
  const pad = (d: number) => {
    while (pads.length <= d) pads.push(pads[pads.length - 1]! + unit);
    return pads[d]!;
  };
  // Indentation grows with depth x lines, so absurdly deep documents could
  // demand gigabytes of leading spaces. Stop well before that.
  let padChars = 0;
  const push = (ind: string, body: string) => {
    padChars += ind.length;
    if (padChars > 40_000_000) {
      throw new XmlTokenError('The nesting is too deep to indent: the output would run to hundreds of megabytes. Use Minify instead.');
    }
    lines.push(ind + body);
  };
  const frames: { el: ElNode; i: number; depth: number }[] = [{ el: doc, i: 0, depth: 0 }];
  while (frames.length) {
    const f = frames[frames.length - 1]!;
    if (f.i >= f.el.children.length) {
      frames.pop();
      if (f.el !== doc) push(pad(f.depth - 1), closeTag(f.el));
      continue;
    }
    const c = f.el.children[f.i++]!;
    const ind = pad(f.depth);
    if (c.k === TEXT) {
      // Only reachable for stray text outside the root element.
      if (!c.ws) push(ind, c.raw.trim());
    } else if (c.k !== EL) {
      if (!(strip && c.k === COMMENT)) push(ind, c.raw);
    } else if (c.selfClosing) {
      push(ind, c.open);
    } else if (c.children.length === 0) {
      push(ind, c.open + closeTag(c));
    } else if (c.mixed || c.preserve) {
      const parts: string[] = [];
      writeInline(c, true, strip, parts);
      push(ind, parts.join(''));
    } else {
      push(ind, c.open);
      frames.push({ el: c, i: 0, depth: f.depth + 1 });
    }
  }
  return lines.join('\n');
}

export function processXml(src: string, opts: XmlOptions): XmlResult {
  let s = src.replace(/\r\n?/g, '\n');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const stats: XmlStats = { elements: 0, attributes: 0, depth: 0, comments: 0, cdata: 0 };
  const doc = parse(s, stats);
  const decl = /^\s*<\?xml\s[^?]*?encoding\s*=\s*(["'])([A-Za-z0-9._-]+)\1/.exec(s);
  let output = '';
  if (opts.mode === 'format') {
    output = writePretty(doc, opts.indent, opts.stripComments);
  } else if (opts.mode === 'minify') {
    const parts: string[] = [];
    writeInline(doc, false, opts.stripComments, parts, true);
    output = parts.join('');
  }
  return { output, stats, declaredEncoding: decl ? decl[2]! : null };
}
