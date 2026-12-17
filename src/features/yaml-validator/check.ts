import { loadAll, Type, DEFAULT_SCHEMA, type Schema } from 'js-yaml';

/**
 * YAML validation in two passes: js-yaml parses the stream (every document)
 * and reports the first fatal error, and a line-based lint looks for valid
 * YAML that probably does not mean what its author intended.
 */

export interface LintWarning {
  line: number;
  col: number;
  kind: 'tab' | 'comment' | 'colon' | 'bool11' | 'bool11-key' | 'float' | 'zero' | 'base60' | 'duplicate';
  message: string;
}

export type ParseResult =
  | { ok: true; docs: unknown[]; parserWarnings: string[] }
  | { ok: false; reason: string; line: number | null; col: number | null };

// Unknown local tags (CloudFormation's !Ref, !Sub, !GetAtt …) load as
// { "!Tag": value } instead of failing.
const customTags = (['scalar', 'sequence', 'mapping'] as const).map(
  (kind) =>
    new Type('!', {
      kind,
      multi: true,
      construct: (data: unknown, tag?: string) => ({ [tag ?? '!']: data ?? null }),
    })
);
const LENIENT: Schema = DEFAULT_SCHEMA.extend(customTags);

export function parseYaml(text: string, allowCustomTags: boolean): ParseResult {
  const parserWarnings: string[] = [];
  try {
    const docs = loadAll(text, undefined, {
      schema: allowCustomTags ? LENIENT : DEFAULT_SCHEMA,
      onWarning: (w) => {
        const line = w.mark ? ` (line ${w.mark.line + 1})` : '';
        parserWarnings.push(`${w.reason}${line}`);
      },
    });
    return { ok: true, docs, parserWarnings };
  } catch (err) {
    const e = err as { reason?: string; message?: string; mark?: { line: number; column: number } };
    return {
      ok: false,
      reason: e.reason || e.message || 'Could not parse the document',
      line: e.mark ? e.mark.line + 1 : null,
      col: e.mark ? e.mark.column + 1 : null,
    };
  }
}

const BOOL11 = /^(?:y|Y|yes|Yes|YES|n|N|no|No|NO|on|On|ON|off|Off|OFF)$/;

/** Split "key: value" into its parts; null when the line holds no plain mapping key. */
function splitKey(rest: string): { key: string; quoted: boolean; value: string; valueAt: number } | null {
  const q = rest[0];
  if (q === '"' || q === "'") {
    let i = 1;
    while (i < rest.length) {
      if (q === '"' && rest[i] === '\\') {
        i += 2;
        continue;
      }
      if (rest[i] === q) {
        if (q === "'" && rest[i + 1] === "'") {
          i += 2;
          continue;
        }
        break;
      }
      i++;
    }
    const after = rest.slice(i + 1);
    const m = /^\s*:(\s|$)/.exec(after);
    if (!m) return null;
    const valueAt = i + 1 + m[0].length;
    return { key: rest.slice(1, i), quoted: true, value: rest.slice(valueAt).trimStart(), valueAt };
  }
  if (q === '{' || q === '[' || q === '?' || q === '#') return null;
  const colon = rest.search(/:(\s|$)/);
  if (colon <= 0) return null;
  const hash = rest.search(/\s#/);
  if (hash >= 0 && hash < colon) return null;
  const valueRaw = rest.slice(colon + 1);
  const lead = valueRaw.length - valueRaw.trimStart().length;
  return { key: rest.slice(0, colon).trimEnd(), quoted: false, value: valueRaw.trimStart(), valueAt: colon + 1 + lead };
}

export function lintYaml(text: string, limit = 500): LintWarning[] {
  const out: LintWarning[] = [];
  const lines = text.split('\n');
  let blockIndent = -1;
  // Keys seen per mapping, keyed by the column the mapping's keys start at.
  let scopes: { col: number; keys: Map<string, number> }[] = [];

  const warn = (w: LintWarning) => {
    if (out.length < limit) out.push(w);
  };

  for (let i = 0; i < lines.length && out.length < limit; i++) {
    const raw = lines[i]!.replace(/\r$/, '');
    const lineNo = i + 1;
    const indent = /^[ \t]*/.exec(raw)![0];
    const body = raw.slice(indent.length);

    if (blockIndent >= 0) {
      if (body === '' || indent.length > blockIndent) continue;
      blockIndent = -1;
    }
    if (body === '' || body.startsWith('#')) continue;
    if (/^(?:---|\.\.\.)(?:\s|$)/.test(body) || body.startsWith('%')) {
      scopes = [];
      continue;
    }

    const tab = indent.indexOf('\t');
    if (tab >= 0) {
      warn({ line: lineNo, col: tab + 1, kind: 'tab', message: 'A tab is used for indentation. YAML allows only spaces there, so most parsers reject the line.' });
    }

    let col = indent.length;
    let rest = body;
    let dashed = false;
    for (let m = /^-(?:[ \t]+|$)/.exec(rest); m; m = /^-(?:[ \t]+|$)/.exec(rest)) {
      dashed = true;
      col += m[0].length;
      rest = rest.slice(m[0].length);
    }
    if (rest === '') continue;

    const kv = splitKey(rest);
    let value: string;
    let valueCol: number;
    if (kv) {
      // Duplicate keys within one block mapping.
      scopes = scopes.filter((s) => s.col < col || (s.col === col && !dashed));
      let scope = scopes[scopes.length - 1];
      if (!scope || scope.col !== col) {
        scope = { col, keys: new Map() };
        scopes.push(scope);
      }
      const first = scope.keys.get(kv.key);
      if (first !== undefined) {
        warn({ line: lineNo, col: col + 1, kind: 'duplicate', message: `The key "${kv.key}" already appears on line ${first} of this mapping. The YAML spec forbids duplicates; parsers that accept them keep only one of the values.` });
      } else {
        scope.keys.set(kv.key, lineNo);
      }
      if (!kv.quoted && BOOL11.test(kv.key)) {
        warn({ line: lineNo, col: col + 1, kind: 'bool11-key', message: `The key ${kv.key} is a string in YAML 1.2, but ${/^[yn]$/i.test(kv.key) ? "strict YAML 1.1 parsers such as Go's yaml.v2" : 'YAML 1.1 parsers such as PyYAML'} read it as a boolean key (true or false). Quote it if older tools read this file.` });
      }
      value = kv.value;
      valueCol = col + kv.valueAt + 1;
    } else if (dashed) {
      value = rest;
      valueCol = col + 1;
    } else {
      continue; // continuation of a multi-line scalar, a flow collection, or a complex key
    }

    if (!value) continue;
    if (/^[|>][-+0-9]*\s*(?:#.*)?$/.test(value)) {
      blockIndent = kv ? col : indent.length;
      continue;
    }
    if (value.startsWith('#')) {
      warn({ line: lineNo, col: valueCol, kind: 'comment', message: `"${value.slice(0, 24)}" is read as a comment because # follows a space, so this value is empty (null). Put it in quotes, e.g. "${value.slice(0, 12)}".` });
      continue;
    }
    // Skip anchors and tags in front of the value; aliases, quotes and flow collections are not linted.
    value = value.replace(/^&\S+\s*/, '').replace(/^!\S*\s*/, '');
    if (!value || /^['"{[*]/.test(value)) continue;
    const hash = value.search(/\s#/);
    const plain = (hash >= 0 ? value.slice(0, hash) : value).trimEnd();
    if (!plain) continue;

    if (/:\s/.test(plain)) {
      warn({ line: lineNo, col: valueCol, kind: 'colon', message: 'This value contains a colon followed by a space, which YAML reads as the start of another key. Quote the whole value.' });
    } else if (BOOL11.test(plain)) {
      warn({ line: lineNo, col: valueCol, kind: 'bool11', message: `${plain} is the string "${plain}" under YAML 1.2, which this check follows, but ${/^[yn]$/i.test(plain) ? "the YAML 1.1 spec, and parsers that follow it closely such as Go's yaml.v2," : 'YAML 1.1 parsers such as PyYAML'} read it as ${/^(?:y|yes|on)$/i.test(plain) ? 'true' : 'false'}: the "Norway problem". Quote it to be safe.` });
    } else if (/^[-+]?\d+\.\d*0$/.test(plain)) {
      warn({ line: lineNo, col: valueCol, kind: 'float', message: `${plain} is a number, so it loads as ${Number(plain)} and the trailing zero is lost. Version numbers should be quoted: "${plain}".` });
    } else if (/^[-+]?0\d+$/.test(plain)) {
      const octal = /^[-+]?0[0-7]+$/.test(plain) ? parseInt(plain, 8) : null;
      warn({ line: lineNo, col: valueCol, kind: 'zero', message: `${plain} loads as the number ${Number(plain)}, dropping the leading zero${octal !== null ? `; YAML 1.1 parsers read it as octal, which is ${octal}` : ''}. Quote it if it is a code, a ZIP or postcode, or a file mode.` });
    } else if (/^[-+]?\d+(?::[0-5]?\d)+$/.test(plain)) {
      const parts = plain.replace(/^[-+]/, '').split(':').map(Number);
      const base60 = parts.reduce((acc, n) => acc * 60 + n, 0);
      warn({ line: lineNo, col: valueCol, kind: 'base60', message: `${plain} is a string here, but YAML 1.1 parsers read it as a base-60 number (${base60}), a classic trap with Docker port mappings. Quote it.` });
    }
  }
  return out;
}

export interface CheckJob {
  text: string;
  allowCustomTags: boolean;
}

export type CheckReport =
  | {
      ok: true;
      lint: LintWarning[];
      parserWarnings: string[];
      documents: number;
      keys: number;
      depth: number;
      /** The parsed data as pretty JSON, or null when JSON cannot represent it. */
      json: string | null;
    }
  | { ok: false; lint: LintWarning[]; reason: string; line: number | null; col: number | null };

function walkStats(docs: unknown[]): { keys: number; depth: number } {
  let keys = 0;
  let depth = 0;
  const stack: [unknown, number][] = docs.map((d) => [d, 1]);
  while (stack.length) {
    const [v, d] = stack.pop()!;
    if (v === null || typeof v !== 'object' || v instanceof Date) continue;
    if (d > depth) depth = d;
    const children = Array.isArray(v) ? v : Object.values(v as Record<string, unknown>);
    if (!Array.isArray(v)) keys += children.length;
    for (const c of children) stack.push([c, d + 1]);
  }
  return { keys, depth };
}

/** Everything the page shows, computed in one pass (inside a worker when possible). */
export function runCheck(job: CheckJob): CheckReport {
  const text = job.text.charCodeAt(0) === 0xfeff ? job.text.slice(1) : job.text;
  const lint = lintYaml(text);
  const parsed = parseYaml(text, job.allowCustomTags);
  if (!parsed.ok) return { ok: false, lint, reason: parsed.reason, line: parsed.line, col: parsed.col };
  const docs = parsed.docs;
  const { keys, depth } = walkStats(docs);
  let json: string | null;
  try {
    const shown = docs.length === 1 ? docs[0] : docs;
    json = JSON.stringify(shown === undefined ? null : shown, null, 2);
  } catch {
    json = null;
  }
  return { ok: true, lint, parserWarnings: parsed.parserWarnings, documents: docs.length, keys, depth, json };
}
