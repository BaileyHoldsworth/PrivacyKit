import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

/*
 * Text <-> binary through UTF-8 bytes. Pure helpers are exported (Ui.astro
 * uses them to render the default example at build time); DOM wiring is at
 * the bottom and only runs in the browser.
 */

export const MAX_TEXT = 100_000;
export const MAX_BINARY = 1_000_000;
export const TABLE_LIMIT = 256;

export type Separator = 'space' | 'none' | 'comma' | 'line';

const JOINERS: Record<Separator, string> = { space: ' ', none: '', comma: ', ', line: '\n' };

/** One decoded unit of a byte array: a valid UTF-8 sequence or one bad byte. */
export interface Segment {
  start: number;
  len: number;
  /** Code point, or null when the byte at `start` is not valid UTF-8. */
  cp: number | null;
  reason?: string;
}

const hex2 = (b: number): string => b.toString(16).toUpperCase().padStart(2, '0');

/**
 * Walk a byte array as UTF-8. Valid sequences become one segment each; an
 * invalid byte becomes a one-byte segment with a reason, and decoding resumes
 * at the next byte. The second-byte ranges reject overlong forms, UTF-16
 * surrogates and anything above U+10FFFF, exactly as TextDecoder does.
 */
export function segmentUtf8(bytes: Uint8Array): Segment[] {
  const out: Segment[] = [];
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i]!;
    if (b < 0x80) {
      out.push({ start: i, len: 1, cp: b });
      i++;
      continue;
    }
    let need = 0;
    let lo = 0x80;
    let hi = 0xbf;
    if (b >= 0xc2 && b <= 0xdf) need = 1;
    else if (b >= 0xe0 && b <= 0xef) {
      need = 2;
      if (b === 0xe0) lo = 0xa0;
      if (b === 0xed) hi = 0x9f;
    } else if (b >= 0xf0 && b <= 0xf4) {
      need = 3;
      if (b === 0xf0) lo = 0x90;
      if (b === 0xf4) hi = 0x8f;
    } else {
      const reason =
        b <= 0xbf
          ? 'a continuation byte with no lead byte before it'
          : `0x${hex2(b)} never appears in UTF-8`;
      out.push({ start: i, len: 1, cp: null, reason });
      i++;
      continue;
    }
    let cp = b & (need === 1 ? 0x1f : need === 2 ? 0x0f : 0x07);
    let ok = true;
    for (let j = 1; j <= need; j++) {
      const c = bytes[i + j];
      const min = j === 1 ? lo : 0x80;
      const max = j === 1 ? hi : 0xbf;
      if (c === undefined || c < min || c > max) {
        ok = false;
        break;
      }
      cp = (cp << 6) | (c & 0x3f);
    }
    if (!ok) {
      const truncated = i + need >= bytes.length;
      out.push({
        start: i,
        len: 1,
        cp: null,
        reason: truncated
          ? `a lead byte for a ${need + 1}-byte character, but the input ends first`
          : `a lead byte for a ${need + 1}-byte character that is not followed by valid continuation bytes`,
      });
      i++;
      continue;
    }
    out.push({ start: i, len: need + 1, cp });
    i += need + 1;
  }
  return out;
}

export function segmentsToText(segs: Segment[]): string {
  let s = '';
  for (const g of segs) s += g.cp === null ? '�' : String.fromCodePoint(g.cp);
  return s;
}

export function byteToBinary(b: number, pad: boolean): string {
  const s = b.toString(2);
  return pad ? s.padStart(8, '0') : s;
}

export function bytesToBinary(bytes: Uint8Array, sep: Separator, pad: boolean): string {
  // Without a separator, unpadded bytes could not be split again.
  const padded = pad || sep === 'none';
  const parts: string[] = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) parts[i] = byteToBinary(bytes[i]!, padded);
  return parts.join(JOINERS[sep]);
}

export function textToBinary(text: string, sep: Separator = 'space', pad = true): string {
  return bytesToBinary(new TextEncoder().encode(text), sep, pad);
}

export type ParseResult =
  | { ok: true; bytes: Uint8Array; note?: string }
  | { ok: false; error: string };

const clip = (s: string, n = 24): string => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Tolerant binary parser. Accepts bytes separated by spaces, commas,
 * semicolons, pipes or newlines, an optional 0b prefix on each group,
 * underscores inside a group, unpadded groups (1 to 8 bits), and long runs
 * whose length is a multiple of 8. Groups that are all exactly 4 bits are
 * read as nibbles and paired back into bytes.
 */
export function parseBinary(input: string): ParseResult {
  const tokens = input
    .trim()
    .split(/[\s,;|]+/)
    .filter(Boolean)
    .map((t) => t.replace(/^0b/i, '').replace(/_/g, ''));
  if (tokens.length === 0) return { ok: true, bytes: new Uint8Array(0) };

  for (let g = 0; g < tokens.length; g++) {
    const t = tokens[g]!;
    const bad = /[^01]/.exec(t);
    if (bad) {
      const where = tokens.length > 1 ? `Group ${g + 1} (${clip(t)}) contains` : 'The input contains';
      return {
        ok: false,
        error: `${where} “${bad[0]}”. Binary uses only the digits 0 and 1; spaces, commas and line breaks may separate bytes.`,
      };
    }
    if (t === '') {
      return { ok: false, error: `Group ${g + 1} is a bare 0b prefix with no digits after it.` };
    }
  }

  // Nibble-grouped input such as "0100 1000 0110 1001".
  if (tokens.length >= 2 && tokens.length % 2 === 0 && tokens.every((t) => t.length === 4)) {
    const bytes = new Uint8Array(tokens.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(tokens[2 * i]! + tokens[2 * i + 1]!, 2);
    }
    return { ok: true, bytes, note: 'Every group had exactly 4 bits, so pairs of groups were read as one byte each.' };
  }

  const out: number[] = [];
  for (let g = 0; g < tokens.length; g++) {
    const t = tokens[g]!;
    if (t.length <= 8) {
      out.push(parseInt(t, 2));
      continue;
    }
    if (t.length % 8 !== 0) {
      if (tokens.length === 1) {
        return {
          ok: false,
          error: `The ${t.length.toLocaleString()} digits do not split evenly into 8-bit bytes (${t.length} is not a multiple of 8). Check for a missing or extra digit, or put a space between bytes.`,
        };
      }
      return {
        ok: false,
        error: `Group ${g + 1} (${clip(t)}) has ${t.length} bits. A byte holds at most 8, and a longer run must be a multiple of 8 so it can be cut into whole bytes.`,
      };
    }
    for (let k = 0; k < t.length; k += 8) out.push(parseInt(t.slice(k, k + 8), 2));
  }
  return { ok: true, bytes: Uint8Array.from(out) };
}

/** Readable name for a code point in the byte table. */
export function describeChar(cp: number): string {
  const names: Record<number, string> = {
    0x09: 'tab',
    0x0a: 'line feed',
    0x0d: 'carriage return',
    0x20: 'space',
    0xa0: 'no-break space',
  };
  if (names[cp]) return names[cp]!;
  if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 'control';
  return String.fromCodePoint(cp);
}

export const codePointLabel = (cp: number): string =>
  `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

const HAS_LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="text-to-binary"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const textEl = $<HTMLTextAreaElement>('#bin-text', root)!;
  const binEl = $<HTMLTextAreaElement>('#bin-binary', root)!;
  const sepEl = $<HTMLSelectElement>('#bin-sep', root)!;
  const padEl = $<HTMLInputElement>('#bin-pad', root)!;
  const padHint = $('#bin-pad-hint', root)!;
  const tableToggle = $<HTMLInputElement>('#bin-show-table', root)!;
  const tableWrap = $('#bin-table-wrap', root)!;
  const tableBody = $('#bin-table-body', root)!;
  const tableNote = $('#bin-table-note', root)!;
  const textErr = $('#bin-text-error', root)!;
  const binErr = $('#bin-binary-error', root)!;
  const binNote = $('#bin-binary-note', root)!;
  const statChars = $('#bin-stat-chars', root)!;
  const statBytes = $('#bin-stat-bytes', root)!;
  const statBits = $('#bin-stat-bits', root)!;
  const clearBtn = $<HTMLButtonElement>('#bin-clear', root)!;
  const downloadBtn = $<HTMLButtonElement>('#bin-download', root)!;

  let bytes: Uint8Array = new TextEncoder().encode(textEl.value);
  let segments = segmentUtf8(bytes);

  const sep = (): Separator => sepEl.value as Separator;

  function syncPadControl(): void {
    const forced = sep() === 'none';
    padEl.disabled = forced;
    padHint.textContent = forced
      ? 'With no separator every byte must be 8 bits wide, or the bytes could not be told apart.'
      : 'Unpadded output drops leading zeros, so “H” is 1001000 instead of 01001000.';
  }

  function renderStats(): void {
    const chars = segments.length;
    statChars.textContent = chars.toLocaleString();
    statBytes.textContent = bytes.length.toLocaleString();
    statBits.textContent = (bytes.length * 8).toLocaleString();
  }

  function renderTable(): void {
    tableWrap.hidden = !tableToggle.checked;
    if (!tableToggle.checked) return;
    const frag = document.createDocumentFragment();
    let shown = 0;
    for (const seg of segments) {
      if (seg.start >= TABLE_LIMIT) break;
      for (let k = 0; k < seg.len; k++) {
        const idx = seg.start + k;
        const b = bytes[idx]!;
        const tr = document.createElement('tr');
        if (k === 0) {
          const th = document.createElement('th');
          th.scope = 'row';
          th.rowSpan = seg.len;
          if (seg.cp === null) {
            th.textContent = 'invalid';
            th.className = 'bin-bad';
          } else {
            const ch = document.createElement('span');
            ch.className = 'bin-char';
            ch.textContent = describeChar(seg.cp);
            const cp = document.createElement('span');
            cp.className = 'bin-cp';
            cp.textContent = codePointLabel(seg.cp);
            th.append(ch, cp);
          }
          tr.append(th);
        }
        for (const v of [String(idx + 1), byteToBinary(b, true), String(b), hex2(b)]) {
          const td = document.createElement('td');
          td.textContent = v;
          tr.append(td);
        }
        frag.append(tr);
        shown++;
      }
    }
    tableBody.replaceChildren(frag);
    tableNote.textContent =
      bytes.length === 0
        ? 'Type some text to fill the table.'
        : shown < bytes.length
          ? `Showing the first ${shown.toLocaleString()} of ${bytes.length.toLocaleString()} bytes.`
          : `${bytes.length.toLocaleString()} ${bytes.length === 1 ? 'byte' : 'bytes'}.`;
  }

  function fromText(): void {
    textErr.textContent = '';
    binErr.textContent = '';
    binNote.textContent = '';
    const text = textEl.value;
    if (text.length > MAX_TEXT) {
      textErr.textContent = `That is ${text.length.toLocaleString()} characters. Keep it under ${MAX_TEXT.toLocaleString()} so the binary stays a manageable size.`;
      return;
    }
    if (HAS_LONE_SURROGATE.test(text)) {
      textErr.textContent =
        'The text contains half of a surrogate pair (often a broken emoji from a bad paste). It is encoded as U+FFFD, the replacement character.';
    }
    bytes = new TextEncoder().encode(text);
    segments = segmentUtf8(bytes);
    binEl.value = bytesToBinary(bytes, sep(), padEl.checked);
    renderStats();
    renderTable();
  }

  function fromBinary(): void {
    textErr.textContent = '';
    binErr.textContent = '';
    binNote.textContent = '';
    const raw = binEl.value;
    if (raw.length > MAX_BINARY) {
      binErr.textContent = `That is ${raw.length.toLocaleString()} characters of binary. Keep it under ${MAX_BINARY.toLocaleString()}.`;
      return;
    }
    const parsed = parseBinary(raw);
    if (!parsed.ok) {
      binErr.textContent = parsed.error;
      return;
    }
    bytes = parsed.bytes;
    segments = segmentUtf8(bytes);
    textEl.value = segmentsToText(segments);
    if (parsed.note) binNote.textContent = parsed.note;
    const bad = segments.filter((s) => s.cp === null);
    if (bad.length) {
      const first = bad[0]!;
      const b = bytes[first.start]!;
      binErr.textContent =
        `${bad.length === 1 ? 'One byte is' : `${bad.length.toLocaleString()} bytes are`} not valid UTF-8 and ${bad.length === 1 ? 'shows' : 'show'} as �. ` +
        `${bad.length === 1 ? 'It is' : 'The first is'} byte ${(first.start + 1).toLocaleString()} (${byteToBinary(b, true)}, 0x${hex2(b)}): ${first.reason}.`;
    }
    renderStats();
    renderTable();
  }

  /** Debounce only when the input is big enough for the work to be noticeable. */
  function live(el: HTMLTextAreaElement, fn: () => void): void {
    let t: ReturnType<typeof setTimeout> | undefined;
    el.addEventListener('input', () => {
      clearTimeout(t);
      if (el.value.length < 20_000) fn();
      else t = setTimeout(fn, 180);
    });
  }

  live(textEl, fromText);
  live(binEl, fromBinary);

  function reformat(): void {
    syncPadControl();
    // Re-render the binary from the current bytes unless the binary box holds an error.
    if (binErr.textContent && !segments.some((s) => s.cp === null)) return;
    binEl.value = bytesToBinary(bytes, sep(), padEl.checked);
  }
  sepEl.addEventListener('change', reformat);
  padEl.addEventListener('change', reformat);
  tableToggle.addEventListener('change', renderTable);

  clearBtn.addEventListener('click', () => {
    textEl.value = '';
    fromText();
    textEl.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (!binEl.value.trim()) {
      showToast('Nothing to download yet', 'error');
      return;
    }
    downloadText(binEl.value, 'binary.txt');
  });

  syncPadControl();
  fromText();
  for (const el of root.querySelectorAll<HTMLButtonElement>('button[disabled]')) el.disabled = false;
}
