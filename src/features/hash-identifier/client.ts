import { $, onInput } from '../../lib/dom';
import { base64ToBytes } from '../../lib/bytes';
import { analyseText, mysql323, type Analysis, type Candidate, type Check, type DigestAlg } from './identify';

/*
 * Hash identifier UI. identify.ts does the pattern work synchronously; this
 * file renders the ranked candidates and, when the user supplies a known
 * plaintext, recomputes each checkable candidate to confirm which one it is.
 */

export const MAX_LINES = 200;
const MAX_PBKDF2_ITERATIONS = 5_000_000;
const MAX_BCRYPT_COST = 15;

type HashWasm = typeof import('hash-wasm');
let hwPromise: Promise<HashWasm> | null = null;
const loadHashWasm = () => (hwPromise ??= import('hash-wasm'));
let bcryptPromise: Promise<typeof import('bcryptjs')> | null = null;
const loadBcrypt = () => (bcryptPromise ??= import('bcryptjs'));

const enc = new TextEncoder();

function utf16le(s: string): Uint8Array {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i * 2] = c & 255;
    out[i * 2 + 1] = c >> 8;
  }
  return out;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Hex digest of `data` with any algorithm the identifier can confirm. */
async function digestHex(alg: DigestAlg, data: Uint8Array): Promise<string> {
  const hw = await loadHashWasm();
  switch (alg) {
    case 'md5': return hw.md5(data);
    case 'md4': return hw.md4(data);
    case 'ntlm': throw new Error('ntlm needs the password, not bytes');
    case 'sha1': return hw.sha1(data);
    case 'sha224': return hw.sha224(data);
    case 'sha256': return hw.sha256(data);
    case 'sha384': return hw.sha384(data);
    case 'sha512': return hw.sha512(data);
    case 'sha3-224': return hw.sha3(data, 224);
    case 'sha3-256': return hw.sha3(data, 256);
    case 'sha3-384': return hw.sha3(data, 384);
    case 'sha3-512': return hw.sha3(data, 512);
    case 'keccak-224': return hw.keccak(data, 224);
    case 'keccak-256': return hw.keccak(data, 256);
    case 'keccak-384': return hw.keccak(data, 384);
    case 'keccak-512': return hw.keccak(data, 512);
    case 'ripemd160': return hw.ripemd160(data);
    case 'whirlpool': return hw.whirlpool(data);
    case 'blake2b-512': return hw.blake2b(data, 512);
    case 'blake2s-256': return hw.blake2s(data, 256);
    case 'blake3': return hw.blake3(data);
    case 'crc32': return hw.crc32(data);
    case 'crc64': return hw.crc64(data);
  }
}

/**
 * Recompute one candidate from the plaintext. Resolves true or false, or a
 * string when the check is skipped (too slow to run here).
 */
export async function runCheck(check: Check, password: string): Promise<boolean | string> {
  const pw = enc.encode(password);
  switch (check.kind) {
    case 'digest': {
      const hex = check.alg === 'ntlm' ? await (await loadHashWasm()).md4(utf16le(password)) : await digestHex(check.alg, pw);
      if (check.encoding === 'hex') return hex === check.value;
      return sameBytes(hexBytes(hex), base64ToBytes(check.value));
    }
    case 'salted': {
      const salt = enc.encode(check.salt);
      const data = check.order === 'pass-salt' ? concat(pw, salt) : concat(salt, pw);
      return (await digestHex(check.alg, data)) === check.value;
    }
    case 'mysql41': {
      const hw = await loadHashWasm();
      const inner = hexBytes(await hw.sha1(pw));
      return (await hw.sha1(inner)) === check.value;
    }
    case 'mysql323':
      return mysql323(password) === check.value;
    case 'ldap': {
      const size = { sha1: 20, sha256: 32, sha512: 64, md5: 16 }[check.alg];
      const raw = base64ToBytes(check.value);
      const digest = raw.subarray(0, size);
      const salt = raw.subarray(size);
      const hex = await digestHex(check.alg, check.salted ? concat(pw, salt) : pw);
      return sameBytes(hexBytes(hex), digest);
    }
    case 'pbkdf2': {
      if (check.iterations > MAX_PBKDF2_ITERATIONS) return `skipped: ${check.iterations.toLocaleString('en-AU')} iterations is too slow to run here`;
      const key = await crypto.subtle.importKey('raw', pw as BufferSource, 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: check.hash, salt: check.salt as BufferSource, iterations: check.iterations },
        key,
        check.expected.length * 8
      );
      return sameBytes(new Uint8Array(bits), check.expected);
    }
    case 'bcrypt': {
      const cost = Number(check.value.slice(4, 6));
      if (cost > MAX_BCRYPT_COST) return `skipped: cost ${cost} is too slow to run here`;
      const bcrypt = (await loadBcrypt()).default;
      // bcryptjs only knows $2a$/$2b$/$2y$; $2x$ and bare $2$ are rare legacy tags.
      if (!/^\$2[aby]\$/.test(check.value)) return 'skipped: this bcrypt version tag cannot be checked here';
      return bcrypt.compare(password, check.value);
    }
  }
}

// ------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="hash-identifier"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#hid-input', root)!;
  const plain = $<HTMLInputElement>('#hid-plain', root)!;
  const clearBtn = $<HTMLButtonElement>('#hid-clear', root)!;
  const results = $<HTMLOListElement>('#hid-results', root)!;
  const status = $('#hid-status', root)!;
  const statLines = $('#hid-stat-lines', root)!;
  const statCertain = $('#hid-stat-certain', root)!;
  const statAmbig = $('#hid-stat-ambig', root)!;
  const statUnknown = $('#hid-stat-unknown', root)!;
  const checkStatus = $('#hid-check-status', root)!;

  const CONF_LABEL = { certain: 'Certain', likely: 'Likely', possible: 'Possible' } as const;
  let renderId = 0;
  let checkId = 0;
  let rendering = false;
  let current: Analysis[] = [];

  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function shorten(s: string): string {
    return s.length > 90 ? `${s.slice(0, 60)}…${s.slice(-24)}` : s;
  }

  function renderCandidate(c: Candidate, i: number): HTMLLIElement {
    const li = el('li', 'hid-cand');
    li.dataset.index = String(i);
    const top = el('div', 'hid-cand-top');
    const conf = el('span', 'hid-conf', CONF_LABEL[c.confidence]);
    conf.dataset.label = CONF_LABEL[c.confidence];
    top.append(el('strong', 'hid-name', c.name), conf);
    if (c.hashcat !== undefined) top.append(el('code', 'hid-hc', `hashcat -m ${c.hashcat}`));
    const verdict = el('span', 'hid-verdict');
    verdict.setAttribute('aria-live', 'polite');
    top.append(verdict);
    li.append(top, el('p', 'hid-why', c.why));
    if (c.name.startsWith('Argon2')) {
      const p = el('p', 'hid-why');
      const link = el('a', undefined, 'Argon2 hash generator');
      link.href = '/tools/argon2-hash-generator/';
      p.append('To test a password against it, use the Verify tab of the ', link, '.');
      li.append(p);
    }
    return li;
  }

  function renderItem(a: Analysis): HTMLLIElement {
        const item = el('li', 'hid-item');
        const head = el('div', 'hid-head');
        head.append(el('span', 'hid-line', `Line ${a.line}`), el('code', 'hid-hash', shorten(a.input)));
        item.append(head);
        if (a.note) item.append(el('p', 'hid-note', a.note));
        if (a.known) item.append(el('p', 'hid-known', `Known value: this is the ${a.known}.`));
        if (a.notHash) {
          item.append(el('p', 'hid-note', a.notHash));
        } else if (a.candidates.length === 0) {
          item.append(
            el(
              'p',
              'hid-note',
              `Not recognised. It is ${a.hash.length} characters long${/^[0-9a-f]+$/i.test(a.hash) ? ' of hex, a length no common digest produces' : ''}. Check for stray spaces, quotes or a missing part.`
            )
          );
        } else {
          const ol = el('ol', 'hid-cands');
          a.candidates.forEach((c, i) => ol.append(renderCandidate(c, i)));
          item.append(ol);
        }
        return item;
  }

  const CHUNK = 25; // lines rendered per task, so a 200-line paste never blocks input for long

  /** Render in chunks; resolves false if a newer run superseded this one. */
  async function render(list: Analysis[], truncated: number, id: number): Promise<boolean> {
    results.replaceChildren(...list.slice(0, CHUNK).map(renderItem));
    for (let i = CHUNK; i < list.length; i += CHUNK) {
      await new Promise((r) => setTimeout(r, 0));
      if (id !== renderId) return false;
      results.append(...list.slice(i, i + CHUNK).map(renderItem));
    }
    const certainCount = list.filter((a) => a.candidates[0]?.confidence === 'certain').length;
    const unknown = list.filter((a) => a.candidates.length === 0).length;
    statLines.textContent = String(list.length);
    statCertain.textContent = String(certainCount);
    statAmbig.textContent = String(list.length - certainCount - unknown);
    statUnknown.textContent = String(unknown);
    status.textContent = list.length
      ? `${list.length} line${list.length === 1 ? '' : 's'} analysed${truncated ? `; ${truncated} more beyond the first ${MAX_LINES} were skipped` : ''}.`
      : 'Paste one or more hashes, one per line.';
    return true;
  }

  async function confirmAll(id: number): Promise<void> {
    const password = plain.value;
    // Clear old verdicts and restore the original confidence labels
    for (const v of results.querySelectorAll<HTMLElement>('.hid-verdict')) v.replaceChildren();
    for (const c of results.querySelectorAll<HTMLElement>('.hid-conf[data-label]')) c.textContent = c.dataset.label!;
    for (const ol of results.querySelectorAll<HTMLOListElement>('.hid-cands')) {
      const lis = Array.from(ol.children) as HTMLElement[];
      lis.sort((x, y) => Number(x.dataset.index) - Number(y.dataset.index));
      ol.append(...lis);
    }
    if (!password) {
      checkStatus.textContent = '';
      return;
    }
    let tested = 0;
    let matched = 0;
    checkStatus.textContent = 'Checking candidates against your plaintext…';
    const items = Array.from(results.children) as HTMLLIElement[];
    for (let ai = 0; ai < current.length; ai++) {
      const a = current[ai]!;
      const item = items[ai];
      if (!item) continue;
      for (let ci = 0; ci < a.candidates.length; ci++) {
        const c = a.candidates[ci]!;
        if (!c.check) continue;
        let r: boolean | string;
        try {
          r = await runCheck(c.check, password);
        } catch {
          r = 'skipped: could not compute this one';
        }
        if (id !== checkId) return;
        const verdict = item.querySelector<HTMLElement>(`.hid-cand[data-index="${ci}"] .hid-verdict`);
        if (!verdict) continue;
        if (r === true) {
          matched++;
          verdict.replaceChildren(el('span', 'badge badge-ok', 'Matches your plaintext'));
          const conf = verdict.parentElement?.querySelector('.hid-conf');
          if (conf) conf.textContent = 'Confirmed';
          // Float the confirmed candidate to the top of its list.
          const li = verdict.closest('li')!;
          li.parentElement!.prepend(li);
        } else if (r === false) {
          verdict.replaceChildren(el('span', 'hid-nomatch', 'No match'));
        } else {
          verdict.replaceChildren(el('span', 'hid-nomatch', r));
        }
        tested++;
      }
    }
    checkStatus.textContent = tested
      ? `${matched} of ${tested} checkable candidate${tested === 1 ? '' : 's'} matched the plaintext.`
      : 'None of these candidates can be recomputed here; salted crypt formats such as $6$ need their own tools.';
  }

  function update(): void {
    const id = ++renderId;
    checkId++; // stop any confirmation still running against the old list
    const { results: list, truncated } = analyseText(input.value, MAX_LINES);
    current = list;
    rendering = true;
    void render(list, truncated, id).then((finished) => {
      if (!finished) return;
      rendering = false;
      void confirmAll(++checkId);
    });
  }

  onInput(input, update, 200);
  onInput(plain, () => {
    // While a render is in progress, the confirmation that follows it reads the new plaintext.
    if (!rendering) void confirmAll(++checkId);
  }, 300);
  clearBtn.addEventListener('click', () => {
    input.value = '';
    plain.value = '';
    update();
    input.focus();
  });

  clearBtn.disabled = false;
  update();
}

