import { $, $$ } from '../../lib/dom';
import { randomBytes, randomChars } from '../../lib/random';
import { downloadText } from '../../lib/download';
import { ITOA64 } from './apr1';
import type { Alg, Entry, HtRequest, HtResponse } from './worker';

/*
 * htpasswd generator. Validates the user rows, draws every salt through
 * src/lib/random.ts, and hands hashing to ./worker.ts (bcryptjs, hash-wasm
 * MD5/SHA-1 and the APR1 code in ./apr1.ts).
 */

export const MAX_USERS = 50;
const PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_.!';

export interface Row {
  user: string;
  password: string;
}

/** Validate rows; returns the usable entries (blank rows dropped) or an error sentence. */
export function validateRows(rows: Row[]): Row[] | string {
  const used = rows.filter((r) => r.user !== '' || r.password !== '');
  if (used.length === 0) return 'Enter at least one username and password.';
  const seen = new Set<string>();
  for (const r of used) {
    if (!r.user) return 'Every password needs a username.';
    if (r.user.includes(':')) return `"${r.user}" contains a colon, which .htpasswd uses to separate the name from the hash.`;
    if (/[\r\n]/.test(r.user)) return 'Usernames cannot contain line breaks.';
    if (new TextEncoder().encode(r.user).length > 255) return 'Usernames are limited to 255 bytes.';
    if (seen.has(r.user)) return `"${r.user}" appears twice. Each user can have only one line.`;
    seen.add(r.user);
    if (!r.password) return `Enter a password for "${r.user}".`;
  }
  return used;
}

/** Advisory notes for a format and set of rows. */
export function warnings(alg: Alg, rows: Row[], cost: number): string[] {
  const out: string[] = [];
  if (alg === 'apr1') {
    out.push('APR1 is 1,000 rounds of MD5, which a single graphics card tests at millions of guesses per second. Use it only for a server that cannot read bcrypt.');
  }
  if (alg === 'sha') {
    out.push('{SHA} is one unsalted SHA-1: identical passwords give identical lines and a graphics card tries billions of guesses per second. Avoid it except for very old software.');
  }
  if (alg === 'bcrypt') {
    const long = rows.filter((r) => new TextEncoder().encode(r.password).length > 72).map((r) => r.user);
    if (long.length) out.push(`bcrypt only uses the first 72 bytes of a password; the rest is ignored for ${long.join(', ')}.`);
    if (cost >= 13) out.push(`The server re-checks the password on every request, so cost ${cost} slows every page load behind the login. 10 to 12 is the usual range.`);
  }
  return out;
}

// ------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="htpasswd-generator"]');

if (root) {
  const rowsBox = $('#htp-rows', root)!;
  const addBtn = $<HTMLButtonElement>('#htp-add', root)!;
  const algSel = $<HTMLSelectElement>('#htp-alg', root)!;
  const costField = $('#htp-cost-field', root)!;
  const cost = $<HTMLInputElement>('#htp-cost', root)!;
  const costValue = $('#htp-cost-value', root)!;
  const costRounds = $('#htp-cost-rounds', root)!;
  const warn = $('#htp-warn', root)!;
  const genBtn = $<HTMLButtonElement>('#htp-generate', root)!;
  const status = $('#htp-status', root)!;
  const error = $('#htp-error', root)!;
  const out = $<HTMLTextAreaElement>('#htp-out', root)!;
  const dlBtn = $<HTMLButtonElement>('#htp-download', root)!;

  let rowCounter = 1;
  const template = rowsBox.querySelector<HTMLElement>('.htp-row')!.cloneNode(true) as HTMLElement;

  // ---------- Worker ----------

  let worker: Worker | null = null;
  let nextId = 1;
  let latest = 0;
  let busy = false;
  let pending = false;
  let liveTimer = 0;

  function getWorker(): Worker {
    if (worker) return worker;
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<HtResponse>) => onResult(e.data);
    worker.onerror = (e) => {
      e.preventDefault();
      worker?.terminate();
      worker = null;
      busy = false;
      genBtn.disabled = false;
      error.textContent = 'The hashing worker failed to start. Reload the page and try again.';
    };
    return worker;
  }

  function onResult(res: HtResponse): void {
    busy = false;
    genBtn.disabled = false;
    if (res.id === latest) {
      if (!res.ok) {
        error.textContent = `Hashing failed: ${res.message}`;
        status.textContent = '';
      } else {
        out.value = res.lines.join('\n');
        out.rows = Math.min(10, Math.max(2, res.lines.length));
        dlBtn.disabled = false;
        const alg = algSel.value as Alg;
        const label = alg === 'bcrypt' ? `bcrypt cost ${cost.value}` : alg === 'apr1' ? 'APR1-MD5' : '{SHA}';
        status.textContent = `${res.lines.length} line${res.lines.length === 1 ? '' : 's'}, ${label}, hashed in ${Math.max(1, Math.round(res.ms))} ms.`;
      }
    }
    if (pending) {
      pending = false;
      generate();
    }
  }

  // ---------- Rows ----------

  function readRows(): Row[] {
    return $$<HTMLElement>('.htp-row', rowsBox).map((r) => ({
      user: r.querySelector<HTMLInputElement>('.htp-user')!.value.trim(),
      password: r.querySelector<HTMLInputElement>('.htp-pass')!.value,
    }));
  }

  function wireRow(row: HTMLElement): void {
    const pass = row.querySelector<HTMLInputElement>('.htp-pass')!;
    row.querySelector('.htp-random')!.addEventListener('click', () => {
      pass.value = randomChars(PASSWORD_CHARS, 20);
      schedule();
    });
    row.querySelector('.htp-remove')!.addEventListener('click', () => {
      if ($$('.htp-row', rowsBox).length === 1) {
        row.querySelectorAll('input').forEach((i) => (i.value = ''));
      } else {
        row.remove();
      }
      syncRowButtons();
      schedule();
    });
    row.querySelectorAll('input').forEach((i) => i.addEventListener('input', schedule));
    row.querySelectorAll('input').forEach((i) =>
      i.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          window.clearTimeout(liveTimer);
          generate();
        }
      })
    );
  }

  function addRow(): void {
    if ($$('.htp-row', rowsBox).length >= MAX_USERS) return;
    rowCounter++;
    const row = template.cloneNode(true) as HTMLElement;
    row.dataset.row = String(rowCounter);
    for (const [cls, prefix] of [['.htp-user', 'htp-user-'], ['.htp-pass', 'htp-pass-']] as const) {
      const input = row.querySelector<HTMLInputElement>(cls)!;
      const label = input.parentElement!.querySelector('label')!;
      input.id = `${prefix}${rowCounter}`;
      input.value = '';
      label.htmlFor = input.id;
    }
    rowsBox.append(row);
    wireRow(row);
    syncRowButtons();
    row.querySelector<HTMLInputElement>('.htp-user')!.focus();
  }

  function syncRowButtons(): void {
    addBtn.disabled = $$('.htp-row', rowsBox).length >= MAX_USERS;
  }

  // ---------- Generate ----------

  function updateCostUi(): void {
    const c = Number(cost.value);
    costValue.textContent = String(c);
    costRounds.textContent = (2 ** c).toLocaleString('en-AU');
    costField.hidden = algSel.value !== 'bcrypt';
  }

  function generate(): void {
    error.textContent = '';
    const alg = algSel.value as Alg;
    const c = Number(cost.value);
    const rows = readRows();
    warn.textContent = warnings(alg, rows, c).join(' ');
    const valid = validateRows(rows);
    if (typeof valid === 'string') {
      error.textContent = valid;
      return;
    }
    if (busy) {
      pending = true;
      return;
    }
    const entries: Entry[] = valid.map((r) => ({
      user: r.user,
      password: r.password,
      salt: alg === 'bcrypt' ? randomBytes(16) : alg === 'apr1' ? randomChars(ITOA64, 8) : '',
    }));
    busy = true;
    genBtn.disabled = true;
    latest = nextId++;
    status.textContent = alg === 'bcrypt' && c >= 12 ? `Hashing ${entries.length} password${entries.length === 1 ? '' : 's'} at cost ${c}…` : 'Hashing…';
    const req: HtRequest = { id: latest, alg, cost: c, entries };
    getWorker().postMessage(req);
  }

  function schedule(): void {
    // Advice reacts at once; the (possibly slow) hashing waits for typing to pause.
    warn.textContent = warnings(algSel.value as Alg, readRows(), Number(cost.value)).join(' ');
    window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(generate, 400);
  }

  $$<HTMLElement>('.htp-row', rowsBox).forEach(wireRow);
  addBtn.addEventListener('click', addRow);
  algSel.addEventListener('change', () => {
    updateCostUi();
    schedule();
  });
  cost.addEventListener('input', () => {
    updateCostUi();
    schedule();
  });
  genBtn.addEventListener('click', () => {
    window.clearTimeout(liveTimer);
    generate();
  });
  dlBtn.addEventListener('click', () => {
    // Browsers strip a leading dot from downloads (and Chrome would add .txt to
    // text/plain), so save as "htpasswd" and let the user rename it on upload.
    if (out.value) downloadText(`${out.value}\n`, 'htpasswd', 'application/octet-stream');
  });

  // Start with a working example: one user and a fresh random password.
  const firstPass = rowsBox.querySelector<HTMLInputElement>('.htp-pass')!;
  if (!firstPass.value) firstPass.value = randomChars(PASSWORD_CHARS, 20);
  updateCostUi();
  addBtn.disabled = false;
  genBtn.disabled = false;
  generate();
}
