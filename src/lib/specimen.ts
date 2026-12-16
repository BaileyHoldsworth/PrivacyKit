/**
 * The homepage specimen: a real 20-character password from the full printable
 * ASCII set (94 symbols), drawn with crypto.getRandomValues and rejection
 * sampling. The "decode" effect is cosmetic: the final string is fixed before
 * the animation starts, and nothing is sent anywhere.
 */
const POOL =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
const LENGTH = 20;

function randomIndex(n: number): number {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return buf[0]! % n;
  }
}

function generate(): string {
  let s = '';
  for (let i = 0; i < LENGTH; i++) s += POOL[randomIndex(POOL.length)];
  return s;
}

const esc = (c: string) =>
  c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : c;

export function initSpecimen(): void {
  const out = document.querySelector<HTMLElement>('[data-specimen-out]');
  const again = document.querySelector<HTMLButtonElement>('[data-specimen-new]');
  if (!out) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;

  const run = () => {
    const final = generate();
    cancelAnimationFrame(raf);
    if (reduced) {
      out.textContent = final;
      return;
    }
    const start = performance.now();
    const settleAt = (i: number) => 120 + (i / LENGTH) * 520;
    const frame = (now: number) => {
      const t = now - start;
      let html = '';
      let done = true;
      for (let i = 0; i < LENGTH; i++) {
        if (t >= settleAt(i)) {
          html += esc(final[i]!);
        } else {
          done = false;
          html += `<span class="scr">${esc(POOL[randomIndex(POOL.length)]!)}</span>`;
        }
      }
      out.innerHTML = html;
      if (!done) raf = requestAnimationFrame(frame);
      else out.textContent = final;
    };
    raf = requestAnimationFrame(frame);
  };

  again?.addEventListener('click', run);
  run();
}
