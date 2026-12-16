/**
 * Scroll-linked page chrome: the header hairline and the article reading
 * progress bar. One passive listener, coalesced to one update per frame.
 */
export function initScrollChrome(): void {
  const header = document.querySelector<HTMLElement>('.site-header');
  const bar = document.querySelector<HTMLElement>('.read-progress');
  let queued = false;

  const update = () => {
    queued = false;
    const y = window.scrollY;
    header?.classList.toggle('is-scrolled', y > 8);
    if (bar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    }
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
  update();
}
