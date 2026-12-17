import { $ } from '../../lib/dom';
import { randomBytes } from '../../lib/random';
import { bytesToHex, hexToBytes, bytesToBase64, base64ToBytes } from '../../lib/bytes';
import { PRESETS } from './presets';
import type { Variant, WorkerRequest, WorkerResponse } from './worker';

/*
 * Argon2 hashing and verification. The memory-hard work happens in
 * ./worker.ts (hash-wasm's WebAssembly build); this file validates input,
 * draws salts through src/lib/random.ts and renders results. Pure helpers are
 * exported for testing.
 */

export const MAX_MEMORY_KIB = 1_048_576; // 1 GiB: hash-wasm cannot address a 2 GiB buffer
const LIVE_BUDGET = 131_072; // memory x passes (KiB) below which typing re-hashes live

export interface Params {
  variant: Variant;
  memory: number;
  iterations: number;
  parallelism: number;
  hashLength: number;
}

export interface ParsedArgon2 {
  variant: Variant;
  version: number;
  memory: number;
  iterations: number;
  parallelism: number;
  salt: Uint8Array;
  hash: Uint8Array;
}

const b64nopad = (b: Uint8Array): string => bytesToBase64(b).replace(/=+$/, '');

/** Human-readable size for a KiB count: 19456 -> "19 MiB", 2097152 -> "2 GiB". */
export function formatKiB(kib: number): string {
  if (kib >= 1_048_576) return `${+(kib / 1_048_576).toFixed(2)} GiB`;
  if (kib >= 1024) return `${+(kib / 1024).toFixed(kib % 1024 ? 1 : 0)} MiB`;
  return `${kib} KiB`;
}

/** Blocks Argon2 actually fills: memory rounded down to a multiple of 4 x lanes (RFC 9106 section 3.2). */
export function workingBlocks(memory: number, parallelism: number): number {
  return 4 * parallelism * Math.floor(memory / (4 * parallelism));
}

/** Validate numeric parameters; returns an error sentence or null. */
export function paramError(p: Params): string | null {
  const whole = (n: number) => Number.isInteger(n);
  if (!whole(p.parallelism) || p.parallelism < 1 || p.parallelism > 64) return 'Parallelism must be a whole number from 1 to 64.';
  if (!whole(p.memory) || p.memory < 8 * p.parallelism || p.memory > MAX_MEMORY_KIB) {
    return `Memory must be a whole number of KiB, at least 8 per lane (${8 * p.parallelism} here) and at most ${MAX_MEMORY_KIB.toLocaleString('en-AU')} (1 GiB).`;
  }
  if (!whole(p.iterations) || p.iterations < 1 || p.iterations > 1000) return 'Iterations must be a whole number from 1 to 1,000.';
  if (!whole(p.hashLength) || p.hashLength < 4 || p.hashLength > 1024) return 'Hash length must be a whole number of bytes from 4 to 1,024.';
  return null;
}

/** Decode a custom salt typed as text, hex or Base64. Returns bytes or an error sentence. */
export function decodeSalt(text: string, encoding: string): Uint8Array | string {
  let bytes: Uint8Array;
  try {
    if (encoding === 'hex') bytes = hexToBytes(text);
    else if (encoding === 'base64') bytes = base64ToBytes(text.trim());
    else bytes = new TextEncoder().encode(text);
  } catch {
    return encoding === 'hex'
      ? 'The salt is not valid hex: use pairs of 0-9 and a-f.'
      : 'The salt is not valid Base64.';
  }
  if (bytes.length < 8) return `A salt must be at least 8 bytes; this one is ${bytes.length}. RFC 9106 recommends 16.`;
  if (bytes.length > 1024) return 'Keep the salt to 1,024 bytes or fewer.';
  return bytes;
}

/**
 * Parse a PHC-format Argon2 string such as
 * $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>. Returns the fields or an
 * error sentence explaining what is wrong.
 */
export function parseEncoded(input: string): ParsedArgon2 | string {
  const s = input.trim();
  if (!s) return 'Paste an encoded Argon2 hash.';
  if (s.startsWith('$2a$') || s.startsWith('$2b$') || s.startsWith('$2y$')) return 'That is a bcrypt hash, not Argon2.';
  const m = /^\$(argon2id|argon2i|argon2d)(?:\$v=(\d+))?\$([^$]+)\$([A-Za-z0-9+/]+={0,2})\$([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) {
    return 'That does not look like an encoded Argon2 hash. It should read $argon2id$v=19$m=…,t=…,p=…$salt$hash.';
  }
  const version = m[2] ? Number(m[2]) : 16;
  if (version !== 19) {
    return `This hash uses Argon2 version ${version === 16 ? '1.0 (v=16 or no v= field)' : version}; only version 1.3 (v=19) can be checked here.`;
  }
  const fields: Record<string, number> = {};
  for (const part of m[3]!.split(',')) {
    const [k, v] = part.split('=');
    if (k === 'm' || k === 't' || k === 'p') {
      if (!v || !/^\d+$/.test(v)) return `The ${k}= parameter is not a whole number.`;
      fields[k] = Number(v);
    } else {
      return `The parameter "${k}" (keyid or associated data) is not supported here.`;
    }
  }
  if (fields.m === undefined || fields.t === undefined || fields.p === undefined) return 'The hash must list m=, t= and p= parameters.';
  let salt: Uint8Array;
  let hash: Uint8Array;
  try {
    salt = base64ToBytes(m[4]!);
    hash = base64ToBytes(m[5]!);
  } catch {
    return 'The salt or hash part is not valid Base64.';
  }
  if (salt.length < 8) return `The salt is ${salt.length} bytes; Argon2 needs at least 8.`;
  if (hash.length < 4) return `The hash part is ${hash.length} bytes; Argon2 needs at least 4.`;
  const err = paramError({ variant: m[1] as Variant, memory: fields.m, iterations: fields.t, parallelism: fields.p, hashLength: Math.min(hash.length, 1024) });
  if (err) return `This hash's parameters are outside what the tool can run. ${err}`;
  return { variant: m[1] as Variant, version, memory: fields.m, iterations: fields.t, parallelism: fields.p, salt, hash };
}

/** Canonical encoding: fixed m,t,p order, unpadded Base64. */
export function encodeParsed(p: ParsedArgon2): string {
  return `$${p.variant}$v=19$m=${p.memory},t=${p.iterations},p=${p.parallelism}$${b64nopad(p.salt)}$${b64nopad(p.hash)}`;
}

/** Advisory notes for a parameter set (not errors). */
export function paramNotes(p: Params): string[] {
  const notes: string[] = [];
  if (p.variant === 'argon2i' && p.iterations < 3) {
    notes.push('Argon2i with fewer than 3 iterations is weakened by time-memory trade-off attacks; OWASP rules out its 1 and 2-pass settings for Argon2i.');
  }
  if (p.variant === 'argon2d') {
    notes.push("Argon2d's memory access depends on the password, which can leak through timing side channels. Use Argon2id for password storage.");
  }
  if (p.memory > 262_144) notes.push('Above 256 MiB the browser may refuse the allocation, especially on a phone.');
  const blocks = workingBlocks(p.memory, p.parallelism);
  if (Number.isInteger(p.memory) && blocks !== p.memory && blocks > 0) {
    notes.push(`Argon2 fills ${blocks.toLocaleString('en-AU')} KiB (a multiple of 4 × ${p.parallelism} lanes); the encoded string still records m=${p.memory}.`);
  }
  return notes;
}

// ------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="argon2-hash-generator"]');

if (root) {
  const tabHash = $<HTMLButtonElement>('#a2-tab-hash', root)!;
  const tabVerify = $<HTMLButtonElement>('#a2-tab-verify', root)!;
  const panelHash = $('#a2-panel-hash', root)!;
  const panelVerify = $('#a2-panel-verify', root)!;

  const pwIn = $<HTMLInputElement>('#a2-password', root)!;
  const presetSel = $<HTMLSelectElement>('#a2-preset', root)!;
  const variantSel = $<HTMLSelectElement>('#a2-variant', root)!;
  const memIn = $<HTMLInputElement>('#a2-memory', root)!;
  const memHint = $('#a2-memory-hint', root)!;
  const iterIn = $<HTMLInputElement>('#a2-iterations', root)!;
  const parIn = $<HTMLInputElement>('#a2-parallelism', root)!;
  const lenIn = $<HTMLInputElement>('#a2-length', root)!;
  const paramNote = $('#a2-param-note', root)!;
  const saltRandom = $<HTMLInputElement>('#a2-salt-random', root)!;
  const saltCustom = $<HTMLInputElement>('#a2-salt-custom', root)!;
  const saltIn = $<HTMLInputElement>('#a2-salt', root)!;
  const saltEnc = $<HTMLSelectElement>('#a2-salt-enc', root)!;
  const saltFields = $('#a2-salt-fields', root)!;
  const secretIn = $<HTMLInputElement>('#a2-secret', root)!;
  const hashBtn = $<HTMLButtonElement>('#a2-hash-btn', root)!;
  const cancelBtn = $<HTMLButtonElement>('#a2-cancel', root)!;
  const status = $('#a2-status', root)!;
  const error = $('#a2-error', root)!;
  const out = $('#a2-out', root)!;
  const encodedOut = $<HTMLTextAreaElement>('#a2-encoded', root)!;
  const hexOut = $<HTMLTextAreaElement>('#a2-hex', root)!;
  const saltHexOut = $<HTMLInputElement>('#a2-salt-hex', root)!;
  const statTime = $('#a2-stat-time', root)!;
  const statMem = $('#a2-stat-mem', root)!;
  const statBlocks = $('#a2-stat-blocks', root)!;
  const partsList = $<HTMLUListElement>('#a2-parts', root)!;

  const vPw = $<HTMLInputElement>('#a2-v-password', root)!;
  const vHash = $<HTMLTextAreaElement>('#a2-v-hash', root)!;
  const vSecret = $<HTMLInputElement>('#a2-v-secret', root)!;
  const vBtn = $<HTMLButtonElement>('#a2-verify-btn', root)!;
  const vError = $('#a2-v-error', root)!;
  const vResult = $('#a2-v-result', root)!;

  const enc = new TextEncoder();
  const fmtMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.max(1, Math.round(ms))} ms`);
  const VARIANT_NAME: Record<Variant, string> = { argon2id: 'Argon2id', argon2i: 'Argon2i', argon2d: 'Argon2d' };

  // ---------- Worker plumbing ----------

  let worker: Worker | null = null;
  let nextId = 1;
  const waiting = new Map<number, { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }>();

  function getWorker(): Worker {
    if (worker) return worker;
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const entry = waiting.get(e.data.id);
      if (!entry) return;
      waiting.delete(e.data.id);
      entry.resolve(e.data);
    };
    w.onerror = (e) => {
      e.preventDefault();
      killWorker('The hashing worker failed to start. Reload the page and try again.');
    };
    worker = w;
    return w;
  }

  function killWorker(reason: string): void {
    worker?.terminate();
    worker = null;
    for (const entry of waiting.values()) entry.reject(new Error(reason));
    waiting.clear();
  }

  // Requests omit `id`; it is added here. (Omit on a union keeps only common keys, so spell both out.)
  type HashReq = Omit<Extract<WorkerRequest, { op: 'hash' }>, 'id'>;
  type VerifyReq = Omit<Extract<WorkerRequest, { op: 'verify' }>, 'id'>;
  function call(req: HashReq | VerifyReq): Promise<WorkerResponse> {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      waiting.set(id, { resolve, reject });
      getWorker().postMessage({ ...req, id } as WorkerRequest);
    });
  }

  function friendlyError(message: string, memory?: number): string {
    if (/memory|grow|allocat|out of bounds|array length/i.test(message) && memory) {
      return `The browser could not set aside ${formatKiB(memory)} for this hash. Lower the memory setting or try a desktop browser.`;
    }
    return message;
  }

  // ---------- Tabs ----------

  function setMode(next: 'hash' | 'verify'): void {
    const h = next === 'hash';
    tabHash.classList.toggle('btn-primary', h);
    tabHash.setAttribute('aria-pressed', String(h));
    tabVerify.classList.toggle('btn-primary', !h);
    tabVerify.setAttribute('aria-pressed', String(!h));
    panelHash.hidden = !h;
    panelVerify.hidden = h;
  }
  tabHash.addEventListener('click', () => setMode('hash'));
  tabVerify.addEventListener('click', () => setMode('verify'));

  // ---------- Parameters ----------

  function readParams(): Params {
    return {
      variant: variantSel.value as Variant,
      memory: Number(memIn.value),
      iterations: Number(iterIn.value),
      parallelism: Number(parIn.value),
      hashLength: Number(lenIn.value),
    };
  }

  function syncPresetFromFields(): void {
    const p = readParams();
    const match = PRESETS.find((x) => x.memory === p.memory && x.iterations === p.iterations && x.parallelism === p.parallelism);
    presetSel.value = match ? match.id : 'custom';
  }

  function refreshParamUi(): void {
    const p = readParams();
    memHint.textContent = Number.isInteger(p.memory) && p.memory > 0 ? formatKiB(p.memory) : '';
    paramNote.textContent = paramError(p) ? '' : paramNotes(p).join(' ');
  }

  // ---------- Hashing ----------

  let busy = false;
  let queued = false;
  let liveTimer = 0;

  function setBusy(on: boolean): void {
    busy = on;
    hashBtn.disabled = on;
    cancelBtn.hidden = !on;
    out.setAttribute('aria-busy', String(on));
  }

  function renderParts(encoded: string, saltLen: number, hashLen: number): void {
    const [, variant, v, params, salt, hash] = encoded.split('$');
    const [m, t, p] = params!.split(',').map((x) => Number(x.split('=')[1]));
    const rows: [string, string][] = [
      [`$${variant}`, `Variant: ${VARIANT_NAME[variant as Variant]}`],
      [`$${v}`, 'Version 1.3 (19 is 0x13)'],
      [`$${params}`, `${formatKiB(m!)}, ${t} pass${t === 1 ? '' : 'es'}, ${p} lane${p === 1 ? '' : 's'}`],
      [`$${salt}`, `Salt: ${saltLen} bytes, Base64 without padding`],
      [`$${hash}`, `Hash: ${hashLen} bytes, Base64 without padding`],
    ];
    partsList.replaceChildren(
      ...rows.map(([code, text]) => {
        const li = document.createElement('li');
        const c = document.createElement('code');
        c.textContent = code;
        const s = document.createElement('span');
        s.textContent = text;
        li.append(c, s);
        return li;
      })
    );
  }

  async function runHash(): Promise<void> {
    if (busy) {
      queued = true;
      return;
    }
    error.textContent = '';
    const password = pwIn.value;
    if (!password) {
      error.textContent = 'Enter a password to hash.';
      return;
    }
    const p = readParams();
    const pErr = paramError(p);
    if (pErr) {
      error.textContent = pErr;
      return;
    }
    let salt: Uint8Array;
    if (saltCustom.checked) {
      const s = decodeSalt(saltIn.value, saltEnc.value);
      if (typeof s === 'string') {
        error.textContent = s;
        return;
      }
      salt = s;
    } else {
      salt = randomBytes(16);
    }

    setBusy(true);
    const label = 'Hash password';
    const t0 = performance.now();
    hashBtn.textContent = 'Hashing… 0.0 s';
    const tick = window.setInterval(() => {
      hashBtn.textContent = `Hashing… ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    }, 100);
    try {
      const res = await call({
        op: 'hash',
        variant: p.variant,
        password: enc.encode(password),
        salt,
        secret: enc.encode(secretIn.value),
        memory: p.memory,
        iterations: p.iterations,
        parallelism: p.parallelism,
        hashLength: p.hashLength,
      });
      if (!res.ok) {
        error.textContent = friendlyError(res.message, p.memory);
        status.textContent = '';
      } else if (res.op === 'hash') {
        encodedOut.value = res.encoded;
        hexOut.value = bytesToHex(res.raw);
        saltHexOut.value = bytesToHex(salt);
        statTime.textContent = fmtMs(res.ms);
        statMem.textContent = formatKiB(p.memory);
        statBlocks.textContent = (workingBlocks(p.memory, p.parallelism) * p.iterations).toLocaleString('en-AU');
        renderParts(res.encoded, salt.length, res.raw.length);
        out.classList.remove('a2-stale');
        status.textContent = `${VARIANT_NAME[p.variant]} hash ready in ${fmtMs(res.ms)}${secretIn.value ? ', keyed with your secret' : ''}.`;
      }
    } catch (e) {
      // Rejected only when the worker is killed (Cancel) or failed to start.
      const msg = e instanceof Error ? e.message : String(e);
      if (msg !== 'cancelled') error.textContent = msg;
    } finally {
      window.clearInterval(tick);
      hashBtn.textContent = label;
      setBusy(false);
    }
    if (queued) {
      queued = false;
      void runHash();
    }
  }

  /** Re-hash shortly after typing when the parameters are cheap; otherwise ask for a click. */
  function scheduleLive(): void {
    window.clearTimeout(liveTimer);
    const p = readParams();
    if (paramError(p)) {
      error.textContent = paramError(p)!;
      return;
    }
    error.textContent = '';
    if (p.memory * p.iterations <= LIVE_BUDGET) {
      liveTimer = window.setTimeout(() => void runHash(), 300);
    } else if (encodedOut.value) {
      out.classList.add('a2-stale');
      status.textContent = 'Settings changed. These parameters are heavy, so press Hash password to recompute.';
    }
  }

  function onParamInput(): void {
    syncPresetFromFields();
    refreshParamUi();
    scheduleLive();
  }

  presetSel.addEventListener('change', () => {
    const preset = PRESETS.find((x) => x.id === presetSel.value);
    if (preset) {
      memIn.value = String(preset.memory);
      iterIn.value = String(preset.iterations);
      parIn.value = String(preset.parallelism);
    }
    refreshParamUi();
    scheduleLive();
  });
  for (const el of [memIn, iterIn, parIn, lenIn]) el.addEventListener('input', onParamInput);
  variantSel.addEventListener('change', () => {
    refreshParamUi();
    scheduleLive();
  });
  for (const el of [pwIn, secretIn, saltIn]) el.addEventListener('input', scheduleLive);
  saltEnc.addEventListener('change', scheduleLive);
  for (const r of [saltRandom, saltCustom]) {
    r.addEventListener('change', () => {
      saltIn.disabled = !saltCustom.checked;
      saltEnc.disabled = !saltCustom.checked;
      saltFields.hidden = !saltCustom.checked;
      if (saltCustom.checked) saltIn.focus();
      scheduleLive();
    });
  }
  hashBtn.addEventListener('click', () => {
    window.clearTimeout(liveTimer);
    void runHash();
  });
  pwIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      window.clearTimeout(liveTimer);
      void runHash();
    }
  });
  cancelBtn.addEventListener('click', () => {
    queued = false;
    killWorker('cancelled');
    status.textContent = 'Cancelled. The previous result, if any, is unchanged.';
  });

  // ---------- Verify ----------

  function showVerifyHint(text: string): void {
    const s = document.createElement('span');
    s.className = 'field-hint';
    s.textContent = text;
    vResult.replaceChildren(s);
  }

  let verifying = false;

  async function runVerify(): Promise<void> {
    if (verifying) return;
    vError.textContent = '';
    if (!vPw.value) {
      vError.textContent = 'Enter the password you want to check.';
      return;
    }
    const parsed = parseEncoded(vHash.value);
    if (typeof parsed === 'string') {
      vError.textContent = parsed;
      showVerifyHint('Paste a password and an encoded hash, then press Verify.');
      return;
    }
    verifying = true;
    vBtn.disabled = true;
    showVerifyHint(`Checking: ${VARIANT_NAME[parsed.variant]} at ${formatKiB(parsed.memory)} and ${parsed.iterations} pass${parsed.iterations === 1 ? '' : 'es'}…`);
    try {
      const res = await call({ op: 'verify', password: enc.encode(vPw.value), encoded: encodeParsed(parsed), secret: enc.encode(vSecret.value) });
      if (!res.ok) {
        vError.textContent = friendlyError(res.message, parsed.memory);
        showVerifyHint('Paste a password and an encoded hash, then press Verify.');
      } else if (res.op === 'verify') {
        const badge = document.createElement('span');
        badge.className = res.match ? 'badge badge-ok' : 'badge badge-danger';
        badge.textContent = res.match ? 'Match' : 'No match';
        const detail = document.createElement('span');
        detail.className = 'field-hint';
        const params = `${VARIANT_NAME[parsed.variant]}, ${formatKiB(parsed.memory)}, t=${parsed.iterations}, p=${parsed.parallelism}, ${parsed.hash.length}-byte hash`;
        detail.textContent = res.match
          ? `The password produces this hash (${params}). Checked in ${fmtMs(res.ms)}.`
          : `The password does not produce this hash (${params}).${vSecret.value ? ' Check the secret key too.' : ' If the hash was made with a secret key, enter it above.'}`;
        vResult.replaceChildren(badge, detail);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg !== 'cancelled') vError.textContent = msg;
    } finally {
      verifying = false;
      vBtn.disabled = false;
    }
  }

  vBtn.addEventListener('click', () => void runVerify());
  for (const el of [vPw, vSecret]) {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void runVerify();
      }
    });
  }

  // ---------- Init ----------

  refreshParamUi();
  hashBtn.disabled = false;
  vBtn.disabled = false;
  void runHash();
}
