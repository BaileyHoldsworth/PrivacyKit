/**
 * Title morph for cross-document view transitions: when a tool link is
 * clicked, its name element (marked data-vt) takes the shared name
 * "tool-title", which the tool page's <h1> also carries, so the name flies
 * into place as the headline. Only one element may hold the name at a time.
 */
export function initTitleMorph(): void {
  if (!('startViewTransition' in document)) return;
  const clear = () =>
    document.querySelectorAll<HTMLElement>('[data-vt]').forEach((el) => {
      el.style.viewTransitionName = '';
    });

  document.addEventListener('click', (e) => {
    clear();
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="/tools/"]');
    const name = link?.querySelector<HTMLElement>('[data-vt]');
    if (!name || document.querySelector('h1[data-vt-title]')) return;
    name.style.viewTransitionName = 'tool-title';
  });

  // Coming back via the back/forward cache must not leave a stale name.
  window.addEventListener('pageshow', clear);
}
