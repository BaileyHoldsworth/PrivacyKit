/** GitHub-flavoured Markdown table generation and parsing (no DOM). */

export type Align = 'none' | 'left' | 'center' | 'right';

export interface TableData {
  /** rows[0] is the header row; every row has the same length. */
  rows: string[][];
  align: Align[];
}

/** Monospace display width: wide East Asian characters and most emoji take two columns. */
export function displayWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x300 && cp <= 0x36f) || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) continue;
    const wide =
      (cp >= 0x1100 && cp <= 0x115f) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe30 && cp <= 0xfe4f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      (cp >= 0x1f300 && cp <= 0x1f64f) ||
      (cp >= 0x1f900 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd);
    w += wide ? 2 : 1;
  }
  return w;
}

/** Cell text as it must appear inside a table row. */
export function escapeCell(s: string): string {
  return s.trim().replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|');
}

export function toMarkdown(data: TableData, alignPipes: boolean): string {
  const cols = data.align.length;
  if (!cols || !data.rows.length) return '';
  const cells = data.rows.map((r) => r.map(escapeCell));
  const widths = Array.from({ length: cols }, (_, c) =>
    Math.max(3, ...cells.map((r) => displayWidth(r[c] ?? '')))
  );

  const pad = (text: string, c: number): string => {
    if (!alignPipes) return text;
    const gap = widths[c]! - displayWidth(text);
    if (gap <= 0) return text;
    const a = data.align[c];
    if (a === 'right') return ' '.repeat(gap) + text;
    if (a === 'center') {
      const left = Math.floor(gap / 2);
      return ' '.repeat(left) + text + ' '.repeat(gap - left);
    }
    return text + ' '.repeat(gap);
  };

  const line = (r: string[]) => `| ${r.map((t, c) => pad(t, c)).join(' | ')} |`;
  const rule = data.align
    .map((a, c) => {
      const n = alignPipes ? widths[c]! : 3;
      if (a === 'left') return `:${'-'.repeat(n - 1)}`;
      if (a === 'right') return `${'-'.repeat(n - 1)}:`;
      if (a === 'center') return `:${'-'.repeat(Math.max(1, n - 2))}:`;
      return '-'.repeat(n);
    })
    .join(' | ');

  const out = [line(cells[0]!), `| ${rule} |`];
  for (let r = 1; r < cells.length; r++) out.push(line(cells[r]!));
  return out.join('\n');
}

// ---------- parsing ----------

const DELIM_CELL = /^\s*:?-+:?\s*$/;

/**
 * Split one table row on unescaped pipes. As in GFM, this happens before any
 * inline parsing, so a pipe inside `code` must be escaped too.
 */
export function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function isDelimiterRow(line: string): boolean {
  if (!line.includes('-')) return false;
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((c) => DELIM_CELL.test(c));
}

/** Find and parse the first GFM table in some Markdown. Null if there is none. */
export function parseMarkdownTable(text: string): TableData | null {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i]!.includes('|') || !isDelimiterRow(lines[i + 1]!)) continue;
    const header = splitRow(lines[i]!);
    const delim = splitRow(lines[i + 1]!);
    if (delim.length !== header.length) continue;
    const align: Align[] = delim.map((d) => {
      const t = d.trim();
      const l = t.startsWith(':');
      const r = t.endsWith(':');
      return l && r ? 'center' : l ? 'left' : r ? 'right' : 'none';
    });
    const rows: string[][] = [header];
    for (let j = i + 2; j < lines.length; j++) {
      const ln = lines[j]!;
      if (!ln.trim() || !ln.includes('|')) break;
      const cells = splitRow(ln);
      // GFM: the header fixes the column count; short rows are padded, extra cells dropped.
      rows.push(Array.from({ length: header.length }, (_, c) => cells[c] ?? ''));
    }
    return { rows, align };
  }
  return null;
}

export function looksLikeMarkdownTable(text: string): boolean {
  return parseMarkdownTable(text) !== null;
}

/** Make every row the same length. */
export function normalise(rows: string[][]): string[][] {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  return rows.map((r) => Array.from({ length: cols }, (_, c) => (r[c] ?? '').replace(/\r?\n/g, '<br>')));
}
