/**
 * Live filter for the tool index (home + /tools/). Rows carry a precomputed
 * lowercase haystack in data-q; every typed word must appear in it.
 * "/" focuses the filter from anywhere on the page; Enter opens the top hit.
 */
export function initFinder(): void {
  const input = document.querySelector<HTMLInputElement>('[data-finder]');
  const index = document.querySelector<HTMLElement>('[data-tool-index]');
  if (!input || !index) return;

  const rows = [...index.querySelectorAll<HTMLLIElement>('li[data-q]')];
  const groups = [...index.querySelectorAll<HTMLElement>('[data-index-group]')];
  const count = document.querySelector<HTMLElement>('[data-finder-count]');
  const empty = document.querySelector<HTMLElement>('[data-index-empty]');
  const total = rows.length;

  const apply = () => {
    const raw = input.value.trim();
    const terms = raw.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const li of rows) {
      const hit = terms.every((t) => li.dataset.q!.includes(t));
      li.hidden = !hit;
      if (hit) shown++;
    }
    for (const g of groups) g.hidden = !g.querySelector('li[data-q]:not([hidden])');
    if (count) count.textContent = terms.length ? `${shown} of ${total}` : `${total} tools`;
    if (empty) {
      empty.hidden = shown > 0;
      const echo = empty.querySelector('span');
      if (echo) echo.textContent = raw;
    }
    document.documentElement.toggleAttribute('data-searching', terms.length > 0);
  };

  input.addEventListener('input', apply);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!input.value.trim()) return;
      rows.find((r) => !r.hidden)?.querySelector<HTMLAnchorElement>('a')?.click();
    } else if (e.key === 'Escape' && input.value) {
      input.value = '';
      apply();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return;
    e.preventDefault();
    input.focus();
  });

  // Browsers restore typed values on back/forward navigation.
  if (input.value) apply();
  window.addEventListener('pageshow', () => apply());
}
