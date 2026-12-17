import { $ } from '../../lib/dom';
import { randomBytes, randomChars } from '../../lib/random';
import { base64ToBytes, bytesToBase64 } from '../../lib/bytes';
import { downloadBlob, downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

/*
 * Storage model. Everything lives under one localStorage key on this origin:
 *
 *   plain:     {"v":1,"enc":false,"data":{notes,current}}
 *   encrypted: {"v":1,"enc":true,"iter":600000,"salt":b64,"iv":b64,"ct":b64}
 *
 * In the encrypted form, `ct` is AES-256-GCM over the same JSON `data`, keyed
 * by PBKDF2-HMAC-SHA-256(passphrase, salt, iter). Every save draws a fresh
 * 12-byte IV; the salt changes only when the passphrase is set or changed.
 * The header fields are bound in as additional authenticated data.
 */

const STORE_KEY = 'pk-notepad-v1';
const PREFS_KEY = 'pk-notepad-prefs';
const ITERATIONS = 600_000;
const SALT_LEN = 16;
const IV_LEN = 12;
const MIN_PASS = 8;
const SAVE_DELAY = 400;
const COUNT_DELAY = 250;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

interface Note {
  id: string;
  title: string;
  body: string;
  created: number;
  updated: number;
}

interface Data {
  notes: Note[];
  current: string;
}

interface Sealed {
  v: 1;
  enc: true;
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

type Stored = { kind: 'none' } | { kind: 'plain'; data: Data } | { kind: 'sealed'; sealed: Sealed } | { kind: 'corrupt' };

const utf8 = new TextEncoder();

// ------------------------------------------------------------------ helpers

function newNote(title = '', body = ''): Note {
  const now = Date.now();
  return { id: randomChars(ID_CHARS, 12), title, body, created: now, updated: now };
}

function isNote(x: unknown): x is Note {
  if (!x || typeof x !== 'object') return false;
  const n = x as Record<string, unknown>;
  return (
    typeof n.id === 'string' &&
    typeof n.title === 'string' &&
    typeof n.body === 'string' &&
    typeof n.created === 'number' &&
    typeof n.updated === 'number'
  );
}

function cleanData(x: unknown): Data | null {
  if (!x || typeof x !== 'object') return null;
  const d = x as Record<string, unknown>;
  if (!Array.isArray(d.notes)) return null;
  const notes = d.notes.filter(isNote);
  const current = typeof d.current === 'string' ? d.current : '';
  return { notes, current };
}

function parseStored(raw: string | null): Stored {
  if (raw === null) return { kind: 'none' };
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (obj.v !== 1) return { kind: 'corrupt' };
    if (obj.enc === true) {
      if (
        typeof obj.iter === 'number' &&
        typeof obj.salt === 'string' &&
        typeof obj.iv === 'string' &&
        typeof obj.ct === 'string'
      ) {
        return { kind: 'sealed', sealed: obj as unknown as Sealed };
      }
      return { kind: 'corrupt' };
    }
    const data = cleanData(obj.data);
    return data ? { kind: 'plain', data } : { kind: 'corrupt' };
  } catch {
    return { kind: 'corrupt' };
  }
}

function aad(iter: number, salt: string): Uint8Array {
  return utf8.encode(`pk-notepad:1:${iter}:${salt}`);
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    utf8.encode(passphrase.normalize('NFC')) as BufferSource,
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function seal(data: Data, key: CryptoKey, salt: string, iter: number): Promise<string> {
  const iv = randomBytes(IV_LEN);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(iter, salt) as BufferSource },
    key,
    utf8.encode(JSON.stringify(data)) as BufferSource
  );
  const sealed: Sealed = { v: 1, enc: true, iter, salt, iv: bytesToBase64(iv), ct: bytesToBase64(new Uint8Array(ct)) };
  return JSON.stringify(sealed);
}

/** Throws when the key is wrong or the stored bytes were altered. */
async function unseal(s: Sealed, key: CryptoKey): Promise<Data> {
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64ToBytes(s.iv) as BufferSource,
      additionalData: aad(s.iter, s.salt) as BufferSource,
    },
    key,
    base64ToBytes(s.ct) as BufferSource
  );
  const data = cleanData(JSON.parse(new TextDecoder().decode(plain)));
  if (!data) throw new Error('bad payload');
  return data;
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    return null;
  }
}

function storageWorks(): boolean {
  try {
    const k = 'pk-notepad-probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function isQuotaError(e: unknown): boolean {
  return (
    e instanceof DOMException &&
    (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22)
  );
}

const WORD = /[\p{L}\p{N}\p{M}]+(?:['’\-.][\p{L}\p{N}\p{M}]+)*/gu;

/** Above this size a plain whitespace split stands in, to keep each update well under 50 ms. */
const FAST_COUNT_LIMIT = 1_000_000;

function countWords(text: string): number {
  if (text.length > FAST_COUNT_LIMIT) return text.split(/\s+/).filter(Boolean).length;
  let n = 0;
  WORD.lastIndex = 0;
  while (WORD.exec(text)) n++;
  return n;
}

/** Code points, so an emoji or a character outside the BMP counts once. */
function countChars(text: string): number {
  let surrogates = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xdc00 && c <= 0xdfff) surrogates++;
  }
  return text.length - surrogates;
}

function noteLabel(n: Note): string {
  const t = n.title.trim();
  if (t) return t.length > 60 ? `${t.slice(0, 59)}…` : t;
  const first = n.body.split('\n').find((l) => l.trim() !== '')?.trim() ?? '';
  if (first) return first.length > 40 ? `${first.slice(0, 39)}…` : first;
  return 'Untitled note';
}

function fileStem(n: Note): string {
  const base = (n.title.trim() || noteLabel(n))
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return base && base !== 'untitled-note' ? base : `note-${new Date(n.created).toISOString().slice(0, 10)}`;
}

function asMarkdown(n: Note): string {
  const title = n.title.trim();
  if (!title || /^#\s/.test(n.body.trimStart())) return n.body;
  return `# ${title}\n\n${n.body}`;
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
const nf = new Intl.NumberFormat();

// --------------------------------------------------------------------- DOM

const root = document.querySelector<HTMLElement>('[data-tool="online-notepad"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const storageError = $('#np-storage-error', root)!;
  const lockscreen = $<HTMLFormElement>('#np-lockscreen', root)!;
  const unlockPass = $<HTMLInputElement>('#np-unlock-pass', root)!;
  const unlockBtn = $<HTMLButtonElement>('#np-unlock', root)!;
  const unlockError = $('#np-unlock-error', root)!;
  const wipeBtn = $<HTMLButtonElement>('#np-wipe', root)!;
  const editor = $('#np-editor', root)!;
  const select = $<HTMLSelectElement>('#np-select', root)!;
  const newBtn = $<HTMLButtonElement>('#np-new', root)!;
  const openBtn = $<HTMLButtonElement>('#np-open', root)!;
  const deleteBtn = $<HTMLButtonElement>('#np-delete', root)!;
  const sheet = $('#np-sheet', root)!;
  const titleInput = $<HTMLInputElement>('#np-title', root)!;
  const body = $<HTMLTextAreaElement>('#np-body', root)!;
  const monoBox = $<HTMLInputElement>('#np-mono', root)!;
  const focusBtn = $<HTMLButtonElement>('#np-focus', root)!;
  const status = $('#np-status', root)!;
  const savedAt = $('#np-saved-at', root)!;
  const counts = $('#np-counts', root)!;
  const syncNote = $('#np-sync', root)!;
  const dlTxt = $<HTMLButtonElement>('#np-dl-txt', root)!;
  const dlMd = $<HTMLButtonElement>('#np-dl-md', root)!;
  const dlAll = $<HTMLButtonElement>('#np-dl-all', root)!;
  const fileError = $('#np-file-error', root)!;
  const fileInput = $<HTMLInputElement>('#np-file', root)!;
  const lockState = $('#np-lock-state', root)!;
  const lockIntro = $('#np-lock-intro', root)!;
  const lockActions = $('#np-lock-actions', root)!;
  const lockNowBtn = $<HTMLButtonElement>('#np-lock-now', root)!;
  const lockChangeBtn = $<HTMLButtonElement>('#np-lock-change', root)!;
  const lockRemoveBtn = $<HTMLButtonElement>('#np-lock-remove', root)!;
  const lockForm = $<HTMLFormElement>('#np-lock-form', root)!;
  const pass1 = $<HTMLInputElement>('#np-pass', root)!;
  const pass2 = $<HTMLInputElement>('#np-pass2', root)!;
  const lockSetBtn = $<HTMLButtonElement>('#np-lock-set', root)!;
  const lockError = $('#np-lock-error', root)!;

  const canStore = storageWorks();

  /** In-memory notes; null while locked. */
  let data: Data | null = null;
  /** Set while notes are encrypted at rest and unlocked in this tab. */
  let vault: { key: CryptoKey; salt: string; iter: number } | null = null;
  let sealedAtRest = false;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let countTimer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> | null = null;
  let saveAgain = false;
  let dirty = false;
  let busy = false;

  // ---------------------------------------------------------- status line

  type SaveState = 'idle' | 'saved' | 'full' | 'failed' | 'nostore';

  function setStatus(state: SaveState): void {
    const encrypted = !!vault;
    const text: Record<SaveState, string> = {
      idle: canStore ? 'Notes save to this browser as you type.' : 'Not saved: this browser is blocking site storage.',
      saved: encrypted ? 'Saved on this device, encrypted' : 'Saved on this device',
      full: "Not saved: this browser's storage for the site is full. Download your notes, then delete some.",
      failed: 'Not saved: the browser refused to write to storage. Download the note to keep it.',
      nostore: 'Not saved: this browser is blocking site storage.',
    };
    const isError = state === 'full' || state === 'failed' || state === 'nostore';
    if (status.textContent !== text[state]) status.textContent = text[state];
    status.className = isError ? 'field-error' : 'field-hint';
    savedAt.textContent = state === 'saved' ? `at ${timeFmt.format(new Date())}` : '';
  }

  // ------------------------------------------------------------ rendering

  function current(): Note | null {
    if (!data) return null;
    return data.notes.find((n) => n.id === data!.current) ?? data.notes[0] ?? null;
  }

  function renderList(): void {
    if (!data) return;
    const sorted = [...data.notes].sort((a, b) => b.updated - a.updated);
    select.replaceChildren(
      ...sorted.map((n) => {
        const o = document.createElement('option');
        o.value = n.id;
        o.textContent = noteLabel(n);
        return o;
      })
    );
    const cur = current();
    if (cur) select.value = cur.id;
    deleteBtn.disabled = false;
    dlAll.disabled = data.notes.length === 0;
  }

  function renderNote(): void {
    const cur = current();
    if (!cur) return;
    data!.current = cur.id;
    if (titleInput.value !== cur.title) titleInput.value = cur.title;
    if (body.value !== cur.body) body.value = cur.body;
    renderCounts();
  }

  function renderCounts(): void {
    const text = body.value;
    const w = countWords(text);
    const c = countChars(text);
    counts.textContent = `${nf.format(w)} word${w === 1 ? '' : 's'}, ${nf.format(c)} character${c === 1 ? '' : 's'}`;
  }

  function renderLock(): void {
    const on = sealedAtRest;
    lockState.textContent = on ? 'on' : 'off';
    lockActions.hidden = !on;
    lockIntro.hidden = on;
    lockForm.hidden = on;
    lockSetBtn.textContent = on ? 'Change passphrase' : 'Encrypt my notes';
    lockSetBtn.disabled = !canStore;
  }

  function showEditor(): void {
    lockscreen.hidden = true;
    editor.hidden = false;
    for (const b of [newBtn, openBtn, deleteBtn, dlTxt, dlMd, dlAll]) b.disabled = false;
    renderList();
    renderNote();
    renderLock();
  }

  function showLockscreen(message = ''): void {
    exitFocus();
    data = null;
    vault = null;
    sealedAtRest = true;
    titleInput.value = '';
    body.value = '';
    select.replaceChildren();
    editor.hidden = true;
    lockscreen.hidden = false;
    unlockPass.value = '';
    unlockError.textContent = message;
    unlockBtn.disabled = false;
  }

  // ---------------------------------------------------------------- saving

  async function writeNow(): Promise<void> {
    if (!data) return;
    if (!canStore) {
      setStatus('nostore');
      return;
    }
    try {
      const payload = vault
        ? await seal(data, vault.key, vault.salt, vault.iter)
        : JSON.stringify({ v: 1, enc: false, data });
      localStorage.setItem(STORE_KEY, payload);
      dirty = false;
      setStatus('saved');
    } catch (e) {
      setStatus(isQuotaError(e) ? 'full' : 'failed');
    }
  }

  /** Serialised save: a write requested mid-save runs once the first finishes. */
  function save(): Promise<void> {
    clearTimeout(saveTimer);
    if (saving) {
      saveAgain = true;
      return saving;
    }
    saving = (async () => {
      do {
        saveAgain = false;
        await writeNow();
      } while (saveAgain);
    })().finally(() => {
      saving = null;
    });
    return saving;
  }

  function scheduleSave(): void {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void save(), SAVE_DELAY);
  }

  async function flush(): Promise<void> {
    if (dirty) await save();
    else if (saving) await saving;
  }

  // ------------------------------------------------------------- loading

  function freshData(): Data {
    const n = newNote();
    return { notes: [n], current: n.id };
  }

  function loadPlain(d: Data): void {
    data = d.notes.length ? d : freshData();
    vault = null;
    sealedAtRest = false;
    showEditor();
  }

  function bootFromStorage(): void {
    if (!canStore) {
      storageError.hidden = false;
      loadPlain(freshData());
      setStatus('nostore');
      return;
    }
    const stored = parseStored(readRaw());
    if (stored.kind === 'sealed') {
      showLockscreen();
      return;
    }
    if (stored.kind === 'corrupt') {
      loadPlain(freshData());
      status.className = 'field-error';
      status.textContent =
        'Saved data for this notepad could not be read, so a blank note was opened. Typing here will replace the unreadable data.';
      return;
    }
    loadPlain(stored.kind === 'plain' ? stored.data : freshData());
    setStatus(stored.kind === 'plain' ? 'saved' : 'idle');
    savedAt.textContent = '';
  }

  /** Another tab wrote to the same key: follow it rather than overwrite it. */
  async function followOtherTab(raw: string | null): Promise<void> {
    const stored = parseStored(raw);
    const caretNote = data?.current;
    if (stored.kind === 'none') {
      data = freshData();
      vault = null;
      sealedAtRest = false;
      showEditor();
      setStatus('idle');
      syncNote.textContent = 'The notes were deleted in another tab.';
      syncNote.hidden = false;
      return;
    }
    if (stored.kind === 'plain') {
      data = stored.data.notes.length ? stored.data : freshData();
      if (caretNote && data.notes.some((n) => n.id === caretNote)) data.current = caretNote;
      vault = null;
      sealedAtRest = false;
      if (editor.hidden) showEditor();
      else {
        renderList();
        renderNote();
        renderLock();
      }
      setStatus('saved');
      syncNote.textContent = 'Updated from another tab where this notepad is open.';
      syncNote.hidden = false;
      return;
    }
    if (stored.kind === 'sealed') {
      if (vault && stored.sealed.salt === vault.salt && stored.sealed.iter === vault.iter) {
        try {
          const d = await unseal(stored.sealed, vault.key);
          data = d;
          if (caretNote && data.notes.some((n) => n.id === caretNote)) data.current = caretNote;
          renderList();
          renderNote();
          setStatus('saved');
          syncNote.textContent = 'Updated from another tab where this notepad is open.';
          syncNote.hidden = false;
          return;
        } catch {
          /* fall through to locking */
        }
      }
      if (!editor.hidden || data) showLockscreen('The notes were locked or re-keyed in another tab.');
    }
  }

  // ------------------------------------------------------------- actions

  function touch(): void {
    const cur = current();
    if (!cur) return;
    cur.updated = Date.now();
    const opt = select.querySelector<HTMLOptionElement>(`option[value="${cur.id}"]`);
    if (opt) opt.textContent = noteLabel(cur);
    syncNote.hidden = true;
    scheduleSave();
  }

  titleInput.addEventListener('input', () => {
    const cur = current();
    if (!cur) return;
    cur.title = titleInput.value;
    touch();
  });

  body.addEventListener('input', () => {
    const cur = current();
    if (!cur) return;
    cur.body = body.value;
    touch();
    clearTimeout(countTimer);
    countTimer = setTimeout(renderCounts, COUNT_DELAY);
  });

  select.addEventListener('change', () => {
    if (!data) return;
    data.current = select.value;
    renderNote();
    scheduleSave();
  });

  function addNote(n: Note): void {
    if (!data) return;
    data.notes.push(n);
    data.current = n.id;
    renderList();
    renderNote();
    void save();
  }

  newBtn.addEventListener('click', () => {
    addNote(newNote());
    titleInput.focus();
  });

  deleteBtn.addEventListener('click', () => {
    const cur = current();
    if (!data || !cur) return;
    const hasContent = cur.title.trim() !== '' || cur.body.trim() !== '';
    if (hasContent && !window.confirm(`Delete "${noteLabel(cur)}" from this browser? This can't be undone.`)) return;
    data.notes = data.notes.filter((n) => n.id !== cur.id);
    if (data.notes.length === 0) data.notes.push(newNote());
    data.current = [...data.notes].sort((a, b) => b.updated - a.updated)[0]!.id;
    renderList();
    renderNote();
    void save();
    showToast('Note deleted');
  });

  openBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    fileError.textContent = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      fileError.textContent = `${file.name} is ${(file.size / 1048576).toFixed(1)} MB. Notes are kept in browser storage, which holds about 5 MB for the whole site, so files over 2 MB aren't opened.`;
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      fileError.textContent = `${file.name} could not be read.`;
      return;
    }
    if (text.includes('\u0000')) {
      fileError.textContent = `${file.name} looks like a binary file, not plain text. Open a .txt or .md file.`;
      return;
    }
    const title = file.name.replace(/\.(txt|md|markdown|text)$/i, '').slice(0, 120);
    addNote(newNote(title, text.replace(/\r\n?/g, '\n')));
    showToast(`Opened ${file.name} as a new note`);
  });

  dlTxt.addEventListener('click', () => {
    const cur = current();
    if (cur) downloadText(cur.body, `${fileStem(cur)}.txt`);
  });

  dlMd.addEventListener('click', () => {
    const cur = current();
    if (cur) downloadText(asMarkdown(cur), `${fileStem(cur)}.md`, 'text/markdown');
  });

  dlAll.addEventListener('click', async () => {
    if (!data) return;
    dlAll.disabled = true;
    try {
      const { zipSync, strToU8 } = await import('fflate');
      const used = new Set<string>();
      const files: Record<string, Uint8Array> = {};
      for (const n of [...data.notes].sort((a, b) => a.created - b.created)) {
        const stem = fileStem(n);
        let name = `${stem}.md`;
        for (let i = 2; used.has(name); i++) name = `${stem}-${i}.md`;
        used.add(name);
        files[name] = strToU8(asMarkdown(n));
      }
      const zip = zipSync(files, { level: 6 });
      downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), `notes-${new Date().toISOString().slice(0, 10)}.zip`);
    } catch {
      fileError.textContent = 'The zip file could not be built. Download notes one at a time instead.';
    } finally {
      dlAll.disabled = false;
    }
  });

  // ------------------------------------------------------- mono and focus

  function readPrefs(): { mono: boolean } {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as { mono?: unknown };
      return { mono: p.mono === true };
    } catch {
      return { mono: false };
    }
  }

  monoBox.checked = readPrefs().mono;
  body.classList.toggle('np-is-mono', monoBox.checked);
  monoBox.addEventListener('change', () => {
    body.classList.toggle('np-is-mono', monoBox.checked);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ mono: monoBox.checked }));
    } catch {
      /* a convenience only */
    }
  });

  function enterFocus(): void {
    sheet.classList.add('np-focused');
    document.documentElement.style.overflow = 'hidden';
    focusBtn.setAttribute('aria-pressed', 'true');
    focusBtn.textContent = 'Exit focus mode';
    body.focus();
  }

  function exitFocus(): void {
    if (!sheet.classList.contains('np-focused')) return;
    sheet.classList.remove('np-focused');
    document.documentElement.style.overflow = '';
    focusBtn.setAttribute('aria-pressed', 'false');
    focusBtn.textContent = 'Focus mode';
  }

  focusBtn.addEventListener('click', () => {
    if (sheet.classList.contains('np-focused')) {
      exitFocus();
      focusBtn.focus();
    } else enterFocus();
  });

  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet.classList.contains('np-focused')) {
      e.preventDefault();
      exitFocus();
      focusBtn.focus();
    }
  });

  // ------------------------------------------------------- passphrase lock

  function validatePass(): string {
    if (pass1.value.length < MIN_PASS) return `Use at least ${MIN_PASS} characters.`;
    if (pass1.value !== pass2.value) return "The two passphrases don't match.";
    return '';
  }

  for (const el of [pass1, pass2]) {
    el.addEventListener('input', () => {
      lockError.textContent = '';
    });
  }

  lockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!data || busy) return;
    const problem = validatePass();
    if (problem) {
      lockError.textContent = problem;
      return;
    }
    busy = true;
    lockSetBtn.disabled = true;
    lockSetBtn.textContent = 'Deriving key…';
    try {
      await flush();
      const salt = bytesToBase64(randomBytes(SALT_LEN));
      const key = await deriveKey(pass1.value, base64ToBytes(salt), ITERATIONS);
      const wasLocked = sealedAtRest;
      vault = { key, salt, iter: ITERATIONS };
      sealedAtRest = true;
      await save();
      pass1.value = '';
      pass2.value = '';
      renderLock();
      showToast(wasLocked ? 'Passphrase changed' : 'Notes encrypted on this device');
    } catch {
      lockError.textContent = 'This browser could not derive the key. The notes were left as they were.';
    } finally {
      busy = false;
      renderLock();
    }
  });

  lockChangeBtn.addEventListener('click', () => {
    lockForm.hidden = false;
    pass1.focus();
  });

  lockNowBtn.addEventListener('click', async () => {
    if (busy) return;
    await flush();
    showLockscreen();
    unlockPass.focus();
  });

  lockRemoveBtn.addEventListener('click', async () => {
    if (!data || busy) return;
    if (!window.confirm('Remove the lock? Your notes will be stored on this device as readable text again.')) return;
    await flush();
    vault = null;
    sealedAtRest = false;
    await save();
    renderLock();
    showToast('Lock removed');
  });

  lockscreen.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const stored = parseStored(readRaw());
    if (stored.kind !== 'sealed') {
      bootFromStorage();
      return;
    }
    if (!unlockPass.value) {
      unlockError.textContent = 'Type the passphrase first.';
      return;
    }
    busy = true;
    unlockBtn.disabled = true;
    unlockBtn.textContent = 'Unlocking…';
    unlockError.textContent = '';
    try {
      const s = stored.sealed;
      const key = await deriveKey(unlockPass.value, base64ToBytes(s.salt), s.iter);
      const d = await unseal(s, key);
      vault = { key, salt: s.salt, iter: s.iter };
      sealedAtRest = true;
      unlockPass.value = '';
      data = d.notes.length ? d : freshData();
      showEditor();
      setStatus('saved');
      savedAt.textContent = '';
      body.focus();
    } catch {
      unlockError.textContent = "That passphrase didn't open the notes. Check caps lock and try again.";
      unlockPass.select();
    } finally {
      busy = false;
      unlockBtn.disabled = false;
      unlockBtn.textContent = 'Unlock notes';
    }
  });

  wipeBtn.addEventListener('click', () => {
    if (!window.confirm('Permanently delete every locked note in this browser? Nobody can undo this.')) return;
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      /* nothing stored to remove */
    }
    loadPlain(freshData());
    setStatus('idle');
    showToast('Locked notes deleted');
  });

  // ------------------------------------------------------------- lifecycle

  window.addEventListener('storage', (e) => {
    if (e.key === STORE_KEY || e.key === null) void followOtherTab(readRaw());
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && dirty) void save();
  });
  window.addEventListener('pagehide', () => {
    if (dirty) void save();
  });

  bootFromStorage();
}
