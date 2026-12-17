/**
 * XML <-> JSON mapping used by the converter. The rules, in one place:
 *
 *  - The root element becomes the single top-level key.
 *  - Attributes become keys prefixed with "@" ("@id"), in document order.
 *  - An element holding only text becomes a plain string; an empty element
 *    becomes "".
 *  - An element with attributes or children keeps its text under "#text".
 *    Text split by child elements (mixed content) becomes an array of strings.
 *  - Sibling elements with the same name become an array; with alwaysArray,
 *    every child element is wrapped in an array, even when it appears once.
 *  - CDATA is treated as text. Comments and processing instructions are dropped.
 *  - Text is trimmed; whitespace-only text between elements is ignored.
 *  - With detectTypes, values that are exactly "true"/"false" become booleans
 *    and plain decimal numbers become numbers (not "007", not past 2^53).
 *
 * JSON to XML applies the same rules in reverse.
 */

export interface XmlToJsonOptions {
  alwaysArray: boolean;
  detectTypes: boolean;
}

export interface JsonToXmlOptions {
  rootName: string;
  itemName: string;
  declaration: boolean;
  /** '' for no line breaks at all. */
  indent: string;
}

export interface Counts {
  elements: number;
  attributes: number;
}

const NUMBER_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

function coerce(s: string, detect: boolean): string | number | boolean {
  if (!detect) return s;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (NUMBER_RE.test(s)) {
    const n = Number(s);
    if (!Number.isFinite(n)) return s;
    if (/^-?\d+$/.test(s) && !Number.isSafeInteger(n)) return s;
    return n;
  }
  return s;
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export function xmlToJson(doc: Document, opts: XmlToJsonOptions, counts: Counts): Json {
  const rootEl = doc.documentElement;

  const convert = (el: Element): Json => {
    counts.elements++;
    const obj: { [k: string]: Json } = {};
    let keys = 0;
    for (const a of Array.from(el.attributes)) {
      obj[`@${a.name}`] = coerce(a.value, opts.detectTypes);
      counts.attributes++;
      keys++;
    }
    const segments: string[] = [];
    let seg = '';
    const groups = new Map<string, Json[]>();
    for (let n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1) {
        const t = seg.trim();
        if (t) segments.push(t);
        seg = '';
        const child = n as Element;
        let list = groups.get(child.tagName);
        if (!list) groups.set(child.tagName, (list = []));
        list.push(convert(child));
      } else if (n.nodeType === 3 || n.nodeType === 4) {
        seg += n.nodeValue ?? '';
      }
    }
    const tail = seg.trim();
    if (tail) segments.push(tail);

    if (keys === 0 && groups.size === 0) {
      return segments.length ? coerce(segments.join(' '), opts.detectTypes) : '';
    }
    if (segments.length === 1) obj['#text'] = coerce(segments[0]!, opts.detectTypes);
    else if (segments.length > 1) obj['#text'] = segments.map((s) => coerce(s, opts.detectTypes));
    for (const [name, list] of groups) {
      obj[name] = opts.alwaysArray || list.length > 1 ? list : list[0]!;
    }
    return obj;
  };

  return { [rootEl.tagName]: convert(rootEl) };
}

// ---------- JSON to XML ----------

const NAME_START = /[A-Za-z_:À-ÖØ-öø-˿Ͱ-ͽͿ-῿‌‍⁰-↏Ⰰ-⿯、-퟿豈-﷏ﷰ-�]/;
const NAME_CHAR = /[-.0-9·̀-ͯ‿⁀A-Za-z_:À-ÖØ-öø-˿Ͱ-ͽͿ-῿‌‍⁰-↏Ⰰ-⿯、-퟿豈-﷏ﷰ-�]/;

export interface JsonToXmlResult {
  xml: string;
  counts: Counts;
  /** Original key, and the XML name it was written as. */
  renamed: [string, string][];
  /** Control characters XML 1.0 cannot carry were replaced. */
  replacedChars: number;
}

export function jsonToXml(value: unknown, opts: JsonToXmlOptions): JsonToXmlResult {
  const counts: Counts = { elements: 0, attributes: 0 };
  const renamed = new Map<string, string>();
  let replacedChars = 0;
  const nl = opts.indent ? '\n' : '';
  const out: string[] = [];
  const pads: string[] = [''];
  const pad = (d: number) => {
    if (!opts.indent) return '';
    while (pads.length <= d) pads.push(pads[pads.length - 1]! + opts.indent);
    return pads[d]!;
  };

  const xmlName = (key: string): string => {
    let name = '';
    for (const ch of key) name += NAME_CHAR.test(ch) || NAME_START.test(ch) ? ch : '_';
    if (!name || !NAME_START.test(name[0]!)) name = `_${name}`;
    if (name !== key) renamed.set(key, name);
    return name;
  };

  const clean = (s: string): string =>
    // eslint-disable-next-line no-control-regex
    s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, () => {
      replacedChars++;
      return '�';
    });
  const escText = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escAttr = (s: string) =>
    clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');
  const scalar = (v: unknown): string => (typeof v === 'string' ? v : v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

  const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

  /** One element named `name` whose content is `v`. */
  const element = (name: string, v: unknown, depth: number): void => {
    counts.elements++;
    const ind = pad(depth);
    if (v === null || v === undefined || v === '') {
      out.push(`${ind}<${name}/>${nl}`);
      return;
    }
    if (Array.isArray(v)) {
      // An array that is itself an element's content: one <item> per entry.
      if (!v.length) {
        out.push(`${ind}<${name}/>${nl}`);
        return;
      }
      out.push(`${ind}<${name}>${nl}`);
      for (const item of v) element(opts.itemName, item, depth + 1);
      out.push(`${ind}</${name}>${nl}`);
      return;
    }
    if (!isObject(v)) {
      out.push(`${ind}<${name}>${escText(scalar(v))}</${name}>${nl}`);
      return;
    }
    let attrs = '';
    let text: string | null = null;
    const kids: [string, unknown][] = [];
    for (const [k, val] of Object.entries(v)) {
      if (k.startsWith('@') && k.length > 1) {
        attrs += ` ${xmlName(k.slice(1))}="${escAttr(scalar(val))}"`;
        counts.attributes++;
      } else if (k === '#text') {
        text = Array.isArray(val) ? val.map(scalar).join(' ') : scalar(val);
      } else {
        kids.push([k, val]);
      }
    }
    if (!kids.length) {
      out.push(text ? `${ind}<${name}${attrs}>${escText(text)}</${name}>${nl}` : `${ind}<${name}${attrs}/>${nl}`);
      return;
    }
    out.push(`${ind}<${name}${attrs}>${nl}`);
    if (text) out.push(`${pad(depth + 1)}${escText(text)}${nl}`);
    for (const [k, val] of kids) field(k, val, depth + 1);
    out.push(`${ind}</${name}>${nl}`);
  };

  /** A key/value pair: arrays repeat the element once per entry. */
  const field = (key: string, val: unknown, depth: number): void => {
    const name = xmlName(key);
    if (Array.isArray(val)) {
      for (const item of val) element(name, item, depth);
    } else {
      element(name, val, depth);
    }
  };

  if (opts.declaration) out.push(`<?xml version="1.0" encoding="UTF-8"?>${nl}`);
  const keys = isObject(value) ? Object.keys(value) : [];
  const single = keys.length === 1 ? keys[0]! : null;
  if (isObject(value) && single && !single.startsWith('@') && single !== '#text' && !Array.isArray(value[single])) {
    element(xmlName(single), value[single], 0);
  } else {
    element(xmlName(opts.rootName || 'root'), value, 0);
  }
  return {
    xml: out.join('').replace(/\n$/, ''),
    counts,
    renamed: [...renamed],
    replacedChars,
  };
}
