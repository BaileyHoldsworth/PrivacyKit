import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { DEFAULT_IDS, TEMPLATES, buildGitignore } from './templates';

const root = document.querySelector<HTMLElement>('[data-tool="gitignore-generator"]');

if (root) {
  const filterIn = $<HTMLInputElement>('#gig-filter', root)!;
  const noneBtn = $<HTMLButtonElement>('#gig-none', root)!;
  const resetBtn = $<HTMLButtonElement>('#gig-reset', root)!;
  const boxes = $$<HTMLInputElement>('.gig-option input[type="checkbox"]', root);
  const options = $$('.gig-option', root);
  const groups = $$('.gig-group', root);
  const noMatch = $('#gig-no-match', root)!;
  const customIn = $<HTMLTextAreaElement>('#gig-custom', root)!;
  const commentsIn = $<HTMLInputElement>('#gig-comments', root)!;
  const output = $<HTMLTextAreaElement>('#gig-output', root)!;
  const downloadBtn = $<HTMLButtonElement>('#gig-download', root)!;
  const statTemplates = $('#gig-stat-templates', root)!;
  const statPatterns = $('#gig-stat-patterns', root)!;
  const statDupes = $('#gig-stat-dupes', root)!;
  const status = $('#gig-status', root)!;
  const STATUS = status.textContent?.trim() ?? '';

  const STORE = 'pk-gitignore-selection';

  function selected(): string[] {
    return boxes.filter((b) => b.checked).map((b) => b.value);
  }

  function update(): void {
    const ids = selected();
    const built = buildGitignore(ids, customIn.value, commentsIn.checked);
    output.value = built.text;
    downloadBtn.disabled = !built.text;
    statTemplates.textContent = String(ids.length);
    statPatterns.textContent = String(built.patterns);
    statDupes.textContent = String(built.duplicates);
    const names = TEMPLATES.filter((t) => ids.includes(t.id)).map((t) => t.name);
    status.textContent = built.text
      ? `${names.length ? `Combined ${names.length > 6 ? `${names.length} templates` : names.join(', ')}. ` : ''}${STATUS}`
      : 'Tick at least one template or type a pattern of your own.';
    try {
      localStorage.setItem(STORE, JSON.stringify(ids));
    } catch {
      /* storage unavailable */
    }
  }

  function applyFilter(): void {
    const q = filterIn.value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    let shown = 0;
    options.forEach((o) => {
      const hay = o.dataset.search ?? '';
      const match = !words.length || words.every((w) => hay.includes(w));
      o.hidden = !match;
      if (match) shown++;
    });
    groups.forEach((g) => {
      g.hidden = !$$('.gig-option', g).some((o) => !o.hidden);
    });
    noMatch.hidden = shown > 0;
  }

  // Restore the last selection, if any.
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as unknown;
    if (Array.isArray(saved) && saved.every((s) => typeof s === 'string')) {
      boxes.forEach((b) => {
        b.checked = saved.includes(b.value);
      });
    }
  } catch {
    /* ignore */
  }

  boxes.forEach((b) => b.addEventListener('change', update));
  commentsIn.addEventListener('change', update);
  let timer: ReturnType<typeof setTimeout> | undefined;
  customIn.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(update, 120);
  });
  filterIn.addEventListener('input', applyFilter);

  noneBtn.addEventListener('click', () => {
    boxes.forEach((b) => {
      b.checked = false;
    });
    update();
  });
  resetBtn.addEventListener('click', () => {
    boxes.forEach((b) => {
      b.checked = DEFAULT_IDS.includes(b.value);
    });
    update();
  });

  downloadBtn.addEventListener('click', () => {
    // octet-stream stops browsers appending .txt; some still drop the leading dot.
    if (output.value) downloadText(output.value, '.gitignore', 'application/octet-stream');
  });

  update();
}
