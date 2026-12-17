import { $, $$ } from '../../lib/dom';
import { randomItem } from '../../lib/random';
import { copyText } from '../../lib/clipboard';
import { downloadText } from '../../lib/download';

const WORDLIST_URL = '/data/eff-wordlist.json';
const WORDLIST_LENGTH = 7776; // EFF long list, the same file the passphrase generator uses
const MAX_QUESTIONS = 20;

let wordlist: string[] | null = null;
let pending: Promise<string[]> | null = null;

/** Fetch the EFF list once; keep only plain a-z words so answers type cleanly. */
function loadWordlist(): Promise<string[]> {
  if (wordlist) return Promise.resolve(wordlist);
  pending ??= fetch(WORDLIST_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<unknown>;
    })
    .then((data) => {
      if (!Array.isArray(data) || data.length !== WORDLIST_LENGTH || data.some((w) => typeof w !== 'string' || !w)) {
        throw new Error('unexpected wordlist format');
      }
      wordlist = (data as string[]).filter((w) => /^[a-z]+$/.test(w));
      return wordlist;
    })
    .catch((err: unknown) => {
      pending = null;
      throw err;
    });
  return pending;
}

function superscript(n: number): string {
  const map = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return String(n)
    .split('')
    .map((d) => map[Number(d)])
    .join('');
}

const root = document.querySelector<HTMLElement>('[data-tool="security-question-generator"]');

if (root) {
  const siteIn = $<HTMLInputElement>('#sqa-site', root)!;
  const wordsSel = $<HTMLSelectElement>('#sqa-words', root)!;
  const sepSel = $<HTMLSelectElement>('#sqa-sep', root)!;
  const capBox = $<HTMLInputElement>('#sqa-cap', root)!;
  const errorEl = $('#sqa-error', root)!;
  const allBtn = $<HTMLButtonElement>('#sqa-all', root)!;
  const list = $<HTMLOListElement>('#sqa-list', root)!;
  const addCommon = $<HTMLSelectElement>('#sqa-add-common', root)!;
  const addOwn = $<HTMLInputElement>('#sqa-add-own', root)!;
  const addBtn = $<HTMLButtonElement>('#sqa-add', root)!;
  const bitsEl = $('#sqa-bits', root)!;
  const oddsEl = $('#sqa-odds', root)!;
  const note = $<HTMLTextAreaElement>('#sqa-note', root)!;
  const downloadBtn = $<HTMLButtonElement>('#sqa-download', root)!;
  const statusEl = $('#sqa-status', root)!;

  interface Item {
    question: string;
    words: string[];
  }
  let items: Item[] = $$<HTMLTextAreaElement>('.sqa-q', root).map((el) => ({ question: el.value, words: [] }));
  let ready = false;

  function format(words: string[]): string {
    const ws = capBox.checked ? words.map((w) => w[0]!.toUpperCase() + w.slice(1)) : words;
    return ws.join(sepSel.value);
  }

  function freshWords(list: string[], avoid: Set<string>): string[] {
    const n = Number(wordsSel.value) || 3;
    let words: string[];
    // Two answers matching would be vanishingly rare; rule it out anyway.
    do {
      words = Array.from({ length: n }, () => randomItem(list));
    } while (avoid.has(words.join(' ')));
    return words;
  }

  function updateStats(): void {
    const n = Number(wordsSel.value) || 3;
    const size = wordlist?.length ?? 7772;
    const bits = n * Math.log2(size);
    bitsEl.textContent = `${bits.toFixed(1)} bits`;
    const log10 = n * Math.log10(size);
    const exp = Math.floor(log10);
    oddsEl.textContent =
      log10 < 9
        ? `1 in ${Math.round(size ** n).toLocaleString('en-AU')}`
        : `1 in ${(10 ** (log10 - exp)).toFixed(1)} × 10${superscript(exp)}`;
  }

  function buildNote(): string {
    const site = siteIn.value.trim();
    const lines = [
      `Security questions${site ? `: ${site}` : ''}`,
      'Random answers, not real facts. Type each one exactly as written.',
      '',
    ];
    items.forEach((it, i) => {
      lines.push(`${i + 1}. ${it.question.trim() || `Question ${i + 1}`}`);
      lines.push(`   ${it.words.length ? format(it.words) : '(no answer yet)'}`);
    });
    return lines.join('\n');
  }

  function renderNote(): void {
    note.value = items.length ? buildNote() : '';
    downloadBtn.disabled = !items.length || !ready;
  }

  function rowFor(item: Item, index: number): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'sqa-row';
    const q = document.createElement('textarea');
    q.rows = 1;
    q.className = 'pane sqa-q';
    q.value = item.question;
    q.spellcheck = false;
    q.setAttribute('aria-label', `Question ${index + 1}`);
    q.addEventListener('input', () => {
      // A question is one line; pasted line breaks become spaces.
      if (/[\r\n]/.test(q.value)) q.value = q.value.replace(/[\r\n]+/g, ' ');
      item.question = q.value;
      renderNote();
    });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') e.preventDefault();
    });

    const answerRow = document.createElement('div');
    answerRow.className = 'sqa-answer-row';
    const a = document.createElement('input');
    a.type = 'text';
    a.readOnly = true;
    a.className = 'pane pane-mono sqa-a';
    a.value = item.words.length ? format(item.words) : '';
    a.placeholder = 'Answer appears here';
    a.setAttribute('aria-label', `Answer ${index + 1}`);

    const actions = document.createElement('div');
    actions.className = 'sqa-actions';
    const mk = (label: string, cls: string, aria: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.sqa = label === 'New answer' ? 'new' : label.toLowerCase();
      b.className = cls;
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      b.disabled = !ready;
      return b;
    };
    const again = mk('New answer', 'btn btn-sm', `New answer for question ${index + 1}`);
    const copy = mk('Copy', 'btn btn-ghost btn-sm', `Copy answer ${index + 1}`);
    const remove = mk('Remove', 'btn btn-ghost btn-sm', `Remove question ${index + 1}`);
    again.addEventListener('click', () => {
      if (!wordlist) return;
      item.words = freshWords(wordlist, new Set(items.map((x) => x.words.join(' '))));
      a.value = format(item.words);
      renderNote();
      statusEl.textContent = `New answer for question ${index + 1}. Update the note in your password manager if you had already saved it.`;
    });
    copy.addEventListener('click', () => void copyText(a.value));
    remove.addEventListener('click', () => {
      items.splice(items.indexOf(item), 1);
      render();
      const rows = $$<HTMLTextAreaElement>('.sqa-q', list);
      (rows[Math.min(index, rows.length - 1)] ?? addCommon).focus();
      statusEl.textContent = 'Question removed.';
    });
    actions.append(again, copy, remove);
    answerRow.append(a, actions);
    li.append(q, answerRow);
    return li;
  }

  function render(): void {
    list.replaceChildren(...items.map((it, i) => rowFor(it, i)));
    allBtn.disabled = !ready || !items.length;
    syncAdd();
    updateStats();
    renderNote();
  }

  function regenerateAll(): void {
    if (!wordlist) return;
    const used = new Set<string>();
    for (const it of items) {
      it.words = freshWords(wordlist, used);
      used.add(it.words.join(' '));
    }
    render();
  }

  function syncAdd(): void {
    const have = new Set(items.map((i) => i.question.trim().toLowerCase()));
    for (const opt of Array.from(addCommon.options)) {
      if (opt.value) opt.disabled = have.has(opt.value.toLowerCase());
    }
    addBtn.disabled = !ready || items.length >= MAX_QUESTIONS || (!addCommon.value && !addOwn.value.trim());
  }

  function addQuestion(): void {
    errorEl.textContent = '';
    const text = (addOwn.value.trim() || addCommon.value).trim();
    if (!text || !wordlist) return;
    if (items.length >= MAX_QUESTIONS) {
      errorEl.textContent = `Up to ${MAX_QUESTIONS} questions fit in one note.`;
      return;
    }
    if (items.some((i) => i.question.trim().toLowerCase() === text.toLowerCase())) {
      errorEl.textContent = 'That question is already in the list.';
      return;
    }
    items.push({ question: text, words: freshWords(wordlist, new Set(items.map((x) => x.words.join(' ')))) });
    addOwn.value = '';
    addCommon.value = '';
    render();
    statusEl.textContent = `Added question ${items.length} with a random answer.`;
  }

  async function start(): Promise<void> {
    try {
      await loadWordlist();
    } catch {
      errorEl.textContent = 'The word list could not be loaded, so no answers can be made. Check your connection and reload the page.';
      return;
    }
    ready = true;
    errorEl.textContent = '';
    regenerateAll();
  }

  allBtn.addEventListener('click', () => {
    regenerateAll();
    statusEl.textContent = 'Every answer replaced. If you had already set the old ones on a site, keep the old note until you have updated them there.';
  });
  wordsSel.addEventListener('change', () => {
    regenerateAll();
    statusEl.textContent = `Answers now use ${wordsSel.value} words each.`;
  });
  sepSel.addEventListener('change', render);
  capBox.addEventListener('change', render);
  siteIn.addEventListener('input', renderNote);
  addCommon.addEventListener('change', syncAdd);
  addOwn.addEventListener('input', syncAdd);
  addOwn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addQuestion();
    }
  });
  addBtn.addEventListener('click', addQuestion);
  downloadBtn.addEventListener('click', () => {
    if (!note.value) return;
    const site = siteIn.value.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    downloadText(note.value + '\n', `security-answers${site ? `-${site}` : ''}.txt`);
    statusEl.textContent =
      'Saved as a plain text file, which is not encrypted. Move its contents into your password manager, then delete the file.';
  });

  render();
  void start();
}
