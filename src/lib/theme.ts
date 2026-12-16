/**
 * Theme toggle behavior. The no-flash inline script in BaseLayout sets the
 * initial data-theme before paint (light unless the visitor chose dark); this
 * module only handles the toggle button. Tools never touch theming.
 */

type Theme = 'light' | 'dark';

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export function initThemeToggle(): void {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Cross-fade the whole page between themes where supported.
    if ('startViewTransition' in document && !reduced) {
      const root = document.documentElement;
      root.dataset.themeSwitch = '';
      const vt = (
        document as Document & { startViewTransition: (cb: () => void) => { finished: Promise<void> } }
      ).startViewTransition(() => apply(next));
      void vt.finished.finally(() => delete root.dataset.themeSwitch);
    } else {
      apply(next);
    }
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* private mode — session-only toggle is fine */
    }
  });
}
