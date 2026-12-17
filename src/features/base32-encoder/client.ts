import { $, onInput } from '../../lib/dom';
import { downloadBlob, downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  CodecError,
  B32_STD,
  B32_HEX,
  B58,
  Z85,
  VERSION_BYTES,
  base32Encode,
  base32Decode,
  base58Encode,
  base58Decode,
  base58CheckEncode,
  base58CheckDecode,
  ascii85Encode,
  ascii85Decode,
  z85Encode,
  z85Decode,
  parseHex,
  toHex,
} from './codecs';

const root = document.querySelector<HTMLElement>('[data-tool="base32-encoder"]');

if (root) {
  type Scheme = 'b32' | 'b32hex' | 'b58' | 'b58check' | 'a85' | 'z85';

  const scheme = $<HTMLSelectElement>('#b32-scheme', root)!;
  const mode = $<HTMLSelectElement>('#b32-mode', root)!;
  const bytesAs = $<HTMLSelectElement>('#b32-bytes', root)!;
  const bytesLabel = $('#b32-bytes-label', root)!;
  const swapBtn = $<HTMLButtonElement>('#b32-swap', root)!;
  const opts = $('#b32-opts', root)!;
  const padRow = $('#b32-pad-row', root)!;
  const pad = $<HTMLInputElement>('#b32-pad', root)!;
  const delimRow = $('#b32-delim-row', root)!;
  const delim = $<HTMLInputElement>('#b32-delim', root)!;
  const alpha = $('#b32-alpha', root)!;
  const input = $<HTMLTextAreaElement>('#b32-input', root)!;
  const inputLabel = $('#b32-input-label', root)!;
  const output = $<HTMLTextAreaElement>('#b32-output', root)!;
  const outputLabel = $('#b32-output-label', root)!;
  const note = $('#b32-note', root)!;
  const error = $('#b32-error', root)!;
  const sampleBtn = $<HTMLButtonElement>('#b32-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#b32-clear', root)!;
  const downloadBtn = $<HTMLButtonElement>('#b32-download', root)!;
  const statBytes = $('#b32-stat-bytes', root)!;
  const statChars = $('#b32-stat-chars', root)!;
  const statRatio = $('#b32-stat-ratio', root)!;
  const checkStat = $('#b32-check-stat', root)!;
  const statCheck = $('#b32-stat-check', root)!;

  const MAX_INPUT = 1024 * 1024;

  const NAMES: Record<Scheme, string> = {
    b32: 'Base32',
    b32hex: 'base32hex',
    b58: 'Base58',
    b58check: 'Base58Check',
    a85: 'Ascii85',
    z85: 'Z85',
  };

  const ALPHA: Record<Scheme, string> = {
    b32: `Alphabet (32 symbols, case-insensitive when decoding): <code>${B32_STD}</code>, padded with “=”.`,
    b32hex: `Alphabet (32 symbols, sorts in the same order as the bytes): <code>${B32_HEX}</code>, padded with “=”.`,
    b58: `Alphabet (58 symbols, no 0, O, I or l): <code>${B58}</code>. Each leading zero byte becomes a “1”.`,
    b58check: `Base58 alphabet <code>${B58}</code>, with the first 4 bytes of SHA-256(SHA-256(payload)) appended as a checksum.`,
    a85: 'Alphabet: the 85 ASCII characters from <code>!</code> (33) to <code>u</code> (117), plus <code>z</code> for four zero bytes.',
    z85: `Alphabet (85 symbols chosen to be safe in source code and XML): <code>${escapeHtml(Z85)}</code>. Input must be a multiple of 4 bytes.`,
  };

  // The sample is one 16-byte phrase (a multiple of 4, so Z85 can take it);
  // Base58Check gets the well-known example address payload instead.
  const SAMPLE_TEXT = 'Tasmanian devils';
  const SAMPLE_CHECK_HEX = '00 77 bf f2 0c 60 e5 22 df aa 33 50 c3 9b 03 0a 5d 00 4e 83 9a';

  function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  let lastBytes: Uint8Array | null = null;
  let runId = 0;

  function current(): Scheme {
    return scheme.value as Scheme;
  }

  async function encodeBytes(s: Scheme, bytes: Uint8Array): Promise<string> {
    switch (s) {
      case 'b32':
        return base32Encode(bytes, B32_STD, pad.checked);
      case 'b32hex':
        return base32Encode(bytes, B32_HEX, pad.checked);
      case 'b58':
        return base58Encode(bytes);
      case 'b58check':
        return base58CheckEncode(bytes);
      case 'a85':
        return ascii85Encode(bytes, delim.checked);
      case 'z85':
        return z85Encode(bytes);
    }
  }

  function setStats(raw: number | null, chars: number | null): void {
    statBytes.textContent = raw === null ? '–' : raw.toLocaleString();
    statChars.textContent = chars === null ? '–' : chars.toLocaleString();
    if (raw && chars !== null) {
      const pct = (chars / raw - 1) * 100;
      statRatio.textContent = `${pct >= 0 ? '+' : ''}${pct.toFixed(pct % 1 === 0 ? 0 : 1)}%`;
    } else {
      statRatio.textContent = '–';
    }
  }

  function fail(message: string): void {
    output.value = '';
    note.textContent = '';
    lastBytes = null;
    downloadBtn.disabled = true;
    error.textContent = message;
    setStats(null, null);
    statCheck.textContent = '–';
  }

  function countChars(s: string): number {
    let n = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c !== 32 && c !== 10 && c !== 13 && c !== 9) n++;
    }
    return n;
  }

  async function convert(): Promise<void> {
    const id = ++runId;
    const s = current();
    const raw = input.value;
    error.textContent = '';
    note.textContent = '';
    checkStat.hidden = s !== 'b58check';
    statCheck.textContent = '–';

    if (!raw.trim()) {
      output.value = '';
      lastBytes = null;
      downloadBtn.disabled = true;
      setStats(null, null);
      return;
    }
    if (raw.length > MAX_INPUT) {
      fail(
        `That is ${(raw.length / 1048576).toFixed(1)} million characters. This page converts up to 1 MB at a time; these encodings are meant for keys, tokens and short binary values, so split larger data first.`
      );
      return;
    }

    try {
      if (mode.value === 'encode') {
        const bytes = bytesAs.value === 'hex' ? parseHex(raw) : new TextEncoder().encode(raw);
        const encoded = await encodeBytes(s, bytes);
        if (id !== runId) return;
        output.value = encoded;
        lastBytes = null;
        downloadBtn.disabled = false;
        setStats(bytes.length, encoded.length);
        if (s === 'b58check') {
          const v = bytes[0];
          statCheck.textContent = encoded ? 'Appended' : '–';
          note.textContent =
            v === undefined
              ? ''
              : `The first byte, 0x${v.toString(16).padStart(2, '0')}, is treated as the version byte${VERSION_BYTES[v] ? ` (${VERSION_BYTES[v]})` : ''}. The 4 checksum bytes are added after the payload before encoding.`;
        }
        return;
      }

      let bytes: Uint8Array;
      if (s === 'b58check') {
        const res = await base58CheckDecode(raw);
        if (id !== runId) return;
        bytes = res.payload;
        const v = bytes[0]!;
        const versionNote = `Version byte 0x${v.toString(16).padStart(2, '0')}${VERSION_BYTES[v] ? `, which usually means ${VERSION_BYTES[v]}` : ''}, then ${bytes.length - 1} bytes of data.`;
        if (res.valid) {
          statCheck.innerHTML = '<span class="badge badge-ok">Valid</span>';
          note.textContent = `${versionNote} Checksum ${toHex(res.stored, false)} matches.`;
        } else {
          statCheck.innerHTML = '<span class="badge badge-danger">Mismatch</span>';
          error.textContent = `Checksum mismatch: the value carries ${toHex(res.stored, false)} but the payload hashes to ${toHex(res.computed, false)}. A character was probably mistyped, or this is plain Base58 rather than Base58Check.`;
          note.textContent = versionNote;
        }
      } else if (s === 'b32') {
        bytes = base32Decode(raw, B32_STD, 'Base32');
      } else if (s === 'b32hex') {
        bytes = base32Decode(raw, B32_HEX, 'base32hex');
      } else if (s === 'b58') {
        bytes = base58Decode(raw);
      } else if (s === 'a85') {
        bytes = ascii85Decode(raw);
      } else {
        bytes = z85Decode(raw);
      }

      lastBytes = bytes;
      downloadBtn.disabled = false;
      setStats(bytes.length, countChars(raw));
      let shownText: string | null = null;
      if (bytesAs.value === 'text') {
        try {
          shownText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch {
          shownText = null;
        }
        if (shownText === null) {
          const extra = `These ${bytes.length} bytes are not valid UTF-8 text, so they are shown as hex. Binary values such as keys, hashes and TOTP secrets usually look like this.`;
          note.textContent = note.textContent ? `${note.textContent} ${extra}` : extra;
        }
      }
      output.value = shownText ?? toHex(bytes);
      outputLabel.textContent = shownText === null ? 'Decoded bytes (hex)' : 'Decoded text';
    } catch (e) {
      if (id !== runId) return;
      if (e instanceof CodecError) fail(e.message);
      else fail(`${NAMES[s]} conversion failed: ${(e as Error).message}`);
    }
  }

  function applyLabels(): void {
    const s = current();
    const encoding = mode.value === 'encode';
    const hex = bytesAs.value === 'hex';
    bytesLabel.textContent = encoding ? 'Read input as' : 'Show decoded bytes as';
    inputLabel.textContent = encoding ? (hex ? 'Hex bytes to encode' : 'Text to encode') : `${NAMES[s]} to decode`;
    outputLabel.textContent = encoding ? `${NAMES[s]} output` : hex ? 'Decoded bytes (hex)' : 'Decoded text';
    input.placeholder = encoding
      ? hex
        ? 'Paste hex, e.g. 4b 65 61 or 0x4b6561'
        : 'Type or paste text to encode'
      : `Paste a ${NAMES[s]} value`;
    alpha.innerHTML = ALPHA[s];
    padRow.hidden = !(encoding && (s === 'b32' || s === 'b32hex'));
    delimRow.hidden = !(encoding && s === 'a85');
    opts.hidden = padRow.hidden && delimRow.hidden;
  }

  async function loadSample(): Promise<void> {
    const s = current();
    const isCheck = s === 'b58check';
    const bytes = isCheck ? parseHex(SAMPLE_CHECK_HEX) : new TextEncoder().encode(SAMPLE_TEXT);
    if (mode.value === 'encode') {
      bytesAs.value = isCheck ? 'hex' : 'text';
      input.value = isCheck ? SAMPLE_CHECK_HEX : SAMPLE_TEXT;
    } else {
      bytesAs.value = isCheck ? 'hex' : 'text';
      input.value = await encodeBytes(s, bytes);
    }
    applyLabels();
    await convert();
  }

  onInput(input, () => void convert(), 150);
  scheme.addEventListener('change', () => {
    applyLabels();
    void convert();
  });
  for (const el of [mode, bytesAs]) {
    el.addEventListener('change', () => {
      applyLabels();
      void convert();
    });
  }
  for (const box of [pad, delim]) box.addEventListener('change', () => void convert());

  swapBtn.addEventListener('click', () => {
    const toEncode = mode.value === 'decode';
    const out = output.value;
    // A decode shown as hex must be re-read as hex when encoding it back.
    if (toEncode && outputLabel.textContent?.includes('hex')) bytesAs.value = 'hex';
    mode.value = toEncode ? 'encode' : 'decode';
    if (out) input.value = out;
    applyLabels();
    void convert();
    input.focus();
  });

  sampleBtn.addEventListener('click', () => void loadSample());

  clearBtn.addEventListener('click', () => {
    input.value = '';
    void convert();
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (mode.value === 'encode') {
      if (!output.value) return showToast('Nothing to download yet', 'error');
      downloadText(output.value, `encoded-${current()}.txt`);
      return;
    }
    if (!lastBytes) return showToast('Nothing to download yet', 'error');
    downloadBlob(new Blob([lastBytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }), 'decoded.bin');
  });

  applyLabels();
  void convert();
}
