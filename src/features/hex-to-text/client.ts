import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

/*
 * Text <-> hexadecimal through UTF-8 bytes. Pure helpers are exported so
 * Ui.astro can render the default example at build time; DOM wiring at the
 * bottom runs only in the browser.
 */

export const MAX_TEXT = 200_000;
export const MAX_HEX = 1_500_000;
export const DUMP_LIMIT = 4096;

export type HexFormat = 'space' | 'none' | 'colon' | 'c' | 'escape';

export interface Segment {
  start: number;
  len: number;
  /** Code point, or null when the byte at `start` is not valid UTF-8. */
  cp: number | null;
  reason?: string;
}

const hex2 = (b: number): string => b.toString(16).padStart(2, '0');

/**
 * Walk bytes as UTF-8. Each valid sequence is one segment; an invalid byte is
 * a one-byte segment with a reason, and decoding resumes at the next byte.
 * The second-byte ranges reject overlong forms, surrogates and values above
 * U+10FFFF, matching what TextDecoder accepts.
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
      out.push({
        start: i,
        len: 1,
        cp: null,
        reason: b <= 0xbf ? 'a continuation byte with no lead byte before it' : `0x${hex2(b)} never appears in UTF-8`,
      });
      i++;
      continue;
    }
    let cp = b & (need === 1 ? 0x1f : need === 2 ? 0x0f : 0x07);
    let ok = true;
    for (let j = 1; j <= need; j++) {
      const c = bytes[i + j];
      if (c === undefined || c < (j === 1 ? lo : 0x80) || c > (j === 1 ? hi : 0xbf)) {
        ok = false;
        break;
      }
      cp = (cp << 6) | (c & 0x3f);
    }
    if (!ok) {
      out.push({
        start: i,
        len: 1,
        cp: null,
        reason:
          i + need >= bytes.length
            ? `it starts a ${need + 1}-byte character but the input ends first`
            : `it starts a ${need + 1}-byte character that the next bytes do not complete`,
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

export function bytesToHex(bytes: Uint8Array, format: HexFormat, upper: boolean): string {
  const parts: string[] = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const h = upper ? hex2(bytes[i]!).toUpperCase() : hex2(bytes[i]!);
    parts[i] = format === 'c' ? `0x${h}` : format === 'escape' ? `\\x${h}` : h;
  }
  switch (format) {
    case 'space':
      return parts.join(' ');
    case 'colon':
      return parts.join(':');
    case 'c':
      return parts.join(', ');
    default:
      return parts.join('');
  }
}

export function textToHex(text: string, format: HexFormat = 'space', upper = false): string {
  return bytesToHex(new TextEncoder().encode(text), format, upper);
}

export type ParseResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

const clip = (s: string, n = 20): string => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Tolerant hex parser. Accepts 0x prefixes, \x escapes, and spaces, commas,
 * colons, semicolons, hyphens, pipes, percent signs or line breaks between
 * bytes. A separated single digit (0x9) is one byte; longer runs must have an
 * even number of digits. Errors name the offending character's position.
 */
export function parseHex(input: string): ParseResult {
  const out: number[] = [];
  const re = /(0x|\\x)|([0-9a-f]+)|([\s,:;|%-]+)|([^])/giy;
  let m: RegExpExecArray | null;
  let group = 0;
  let prefixed = false;
  while ((m = re.exec(input)) !== null) {
    if (m[1]) {
      prefixed = true;
      continue;
    }
    if (m[3]) {
      prefixed = false;
      continue;
    }
    if (m[4] !== undefined) {
      const pos = m.index + 1;
      const ch = m[4];
      const shown = ch === '\n' ? 'a line break' : `“${ch}”`;
      return {
        ok: false,
        error: `${shown} at character ${pos.toLocaleString()} is not a hex digit. Hex uses the digits 0 to 9 and letters a to f; 0x, \\x, spaces, commas and colons may sit between bytes.`,
      };
    }
    const run = m[2]!;
    group++;
    if (run.length === 1) {
      out.push(parseInt(run, 16));
    } else if (run.length % 2 === 1) {
      const where = prefixed || group > 1 || re.lastIndex < input.length ? `Group ${group} (${clip(run)}) at character ${(m.index + 1).toLocaleString()}` : 'The input';
      return {
        ok: false,
        error: `${where} has ${run.length.toLocaleString()} hex digits, an odd number, so the last byte is missing a digit. Each byte is exactly two hex digits.`,
      };
    } else {
      for (let k = 0; k < run.length; k += 2) out.push(parseInt(run.slice(k, k + 2), 16));
    }
    prefixed = false;
  }
  return { ok: true, bytes: Uint8Array.from(out) };
}

/** Classic hex dump: offset, 16 bytes in two groups of 8, printable ASCII. */
export function hexDump(bytes: Uint8Array, upper: boolean, limit = DUMP_LIMIT): string {
  const rows: string[] = [];
  const n = Math.min(bytes.length, limit);
  for (let off = 0; off < n; off += 16) {
    const slice = bytes.subarray(off, Math.min(off + 16, n));
    let hex = '';
    let ascii = '';
    for (let i = 0; i < 16; i++) {
      if (i === 8) hex += ' ';
      if (i < slice.length) {
        const b = slice[i]!;
        hex += (upper ? hex2(b).toUpperCase() : hex2(b)) + ' ';
        ascii += b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.';
      } else {
        hex += '   ';
      }
    }
    const o = off.toString(16).padStart(8, '0');
    rows.push(`${upper ? o.toUpperCase() : o}  ${hex} |${ascii}|`);
  }
  return rows.join('\n');
}

const HAS_LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="hex-to-text"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const textEl = $<HTMLTextAreaElement>('#hxt-text', root)!;
  const hexEl = $<HTMLTextAreaElement>('#hxt-hex', root)!;
  const formatEl = $<HTMLSelectElement>('#hxt-format', root)!;
  const upperEl = $<HTMLInputElement>('#hxt-upper', root)!;
  const dumpToggle = $<HTMLInputElement>('#hxt-show-dump', root)!;
  const dumpWrap = $('#hxt-dump-wrap', root)!;
  const dumpEl = $('#hxt-dump', root)!;
  const dumpNote = $('#hxt-dump-note', root)!;
  const textErr = $('#hxt-text-error', root)!;
  const hexErr = $('#hxt-hex-error', root)!;
  const hexNote = $('#hxt-hex-note', root)!;
  const statChars = $('#hxt-stat-chars', root)!;
  const statBytes = $('#hxt-stat-bytes', root)!;
  const statNonAscii = $('#hxt-stat-nonascii', root)!;
  const clearBtn = $<HTMLButtonElement>('#hxt-clear', root)!;
  const downloadBtn = $<HTMLButtonElement>('#hxt-download', root)!;

  let bytes: Uint8Array = new TextEncoder().encode(textEl.value);
  let segments = segmentUtf8(bytes);
  let hexHasParseError = false;

  function renderStats(): void {
    statChars.textContent = segments.length.toLocaleString();
    statBytes.textContent = bytes.length.toLocaleString();
    let non = 0;
    for (let i = 0; i < bytes.length; i++) if (bytes[i]! > 0x7f) non++;
    statNonAscii.textContent = non.toLocaleString();
  }

  function renderDump(): void {
    dumpWrap.hidden = !dumpToggle.checked;
    if (!dumpToggle.checked) return;
    dumpEl.textContent = hexDump(bytes, upperEl.checked);
    dumpNote.textContent =
      bytes.length === 0
        ? 'Nothing to dump yet.'
        : bytes.length > DUMP_LIMIT
          ? `Showing the first ${DUMP_LIMIT.toLocaleString()} of ${bytes.length.toLocaleString()} bytes.`
          : `${bytes.length.toLocaleString()} ${bytes.length === 1 ? 'byte' : 'bytes'}; dots in the right-hand column stand for anything outside printable ASCII.`;
  }

  /** Mention invisible control characters, which a text box hides. */
  function controlNote(): string {
    let count = 0;
    let first = -1;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i]!;
      if ((b < 0x20 && b !== 0x0a && b !== 0x0d && b !== 0x09) || b === 0x7f) {
        if (first < 0) first = i;
        count++;
      }
    }
    if (!count) return '';
    return `${count === 1 ? 'One control character' : `${count.toLocaleString()} control characters`} (such as 0x${hex2(bytes[first]!)} at offset ${first.toLocaleString()}) ${count === 1 ? 'is' : 'are'} invisible in the text box; the hex dump shows ${count === 1 ? 'it' : 'them'}.`;
  }

  function fromText(): void {
    textErr.textContent = '';
    hexErr.textContent = '';
    hexNote.textContent = '';
    hexHasParseError = false;
    const text = textEl.value;
    if (text.length > MAX_TEXT) {
      textErr.textContent = `That is ${text.length.toLocaleString()} characters. Keep it under ${MAX_TEXT.toLocaleString()} so the hex stays a manageable size.`;
      return;
    }
    if (HAS_LONE_SURROGATE.test(text)) {
      textErr.textContent =
        'The text contains half of a surrogate pair (often a broken emoji from a bad paste). It is encoded as ef bf bd, the replacement character.';
    }
    bytes = new TextEncoder().encode(text);
    segments = segmentUtf8(bytes);
    hexEl.value = bytesToHex(bytes, formatEl.value as HexFormat, upperEl.checked);
    renderStats();
    renderDump();
  }

  function fromHex(): void {
    textErr.textContent = '';
    hexErr.textContent = '';
    hexNote.textContent = '';
    const raw = hexEl.value;
    if (raw.length > MAX_HEX) {
      hexHasParseError = true;
      hexErr.textContent = `That is ${raw.length.toLocaleString()} characters of hex. Keep it under ${MAX_HEX.toLocaleString()}.`;
      return;
    }
    const parsed = parseHex(raw);
    if (!parsed.ok) {
      hexHasParseError = true;
      hexErr.textContent = parsed.error;
      return;
    }
    hexHasParseError = false;
    bytes = parsed.bytes;
    segments = segmentUtf8(bytes);
    textEl.value = segmentsToText(segments);
    const bad = segments.filter((s) => s.cp === null);
    if (bad.length) {
      const first = bad[0]!;
      const offsets = bad.slice(0, 5).map((s) => s.start.toLocaleString());
      hexErr.textContent =
        bad.length === 1
          ? `The byte at offset ${first.start.toLocaleString()} (0x${hex2(bytes[first.start]!)}) is not valid UTF-8 because ${first.reason}. It shows as �.`
          : `${bad.length.toLocaleString()} bytes are not valid UTF-8 and show as �, at offsets ${offsets.join(', ')}${bad.length > 5 ? ' and more' : ''}. The first, 0x${hex2(bytes[first.start]!)}, fails because ${first.reason}.`;
    }
    hexNote.textContent = controlNote();
    renderStats();
    renderDump();
  }

  function live(el: HTMLTextAreaElement, fn: () => void): void {
    let t: ReturnType<typeof setTimeout> | undefined;
    el.addEventListener('input', () => {
      clearTimeout(t);
      if (el.value.length < 20_000) fn();
      else t = setTimeout(fn, 180);
    });
  }
  live(textEl, fromText);
  live(hexEl, fromHex);

  function reformat(): void {
    if (!hexHasParseError) hexEl.value = bytesToHex(bytes, formatEl.value as HexFormat, upperEl.checked);
    renderDump();
  }
  formatEl.addEventListener('change', reformat);
  upperEl.addEventListener('change', reformat);
  dumpToggle.addEventListener('change', renderDump);

  clearBtn.addEventListener('click', () => {
    textEl.value = '';
    fromText();
    textEl.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (!hexEl.value.trim()) {
      showToast('Nothing to download yet', 'error');
      return;
    }
    downloadText(hexEl.value, 'hex.txt');
  });

  fromText();
  for (const el of root.querySelectorAll<HTMLButtonElement>('button[disabled]')) el.disabled = false;
}
