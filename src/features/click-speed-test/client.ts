/**
 * Click speed (CPS) test plus a mouse button check. Clicks are counted from
 * pointerdown on the target; Space presses on the focused target run the test
 * too but are tallied separately. Best scores live in localStorage.
 */

export const MODES = [1, 5, 10, 30, 60];
export const DEFAULT_MODE = 5;

/** Plain-language rating for a clicks-per-second score. */
export function rating(cps: number): string {
  if (cps < 4) return 'Relaxed';
  if (cps < 6) return 'Average';
  if (cps < 8) return 'Quick';
  if (cps < 10) return 'Fast';
  if (cps < 13) return 'Very fast';
  return 'Exceptional';
}

const STORE_KEY = 'privacykit-cps-best';
type Best = Record<string, { click?: number; key?: number }>;

/**
 * A release followed by a new press this quickly can't be a deliberate second
 * click (a finger needs about 50 ms to lift and come back down), so it points
 * to a bouncing switch.
 */
const CHATTER_MS = 35;

const BUTTONS = ['left', 'middle', 'right', 'back', 'forward'] as const;

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="click-speed-test"]');

if (root) {
  const q = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const modeBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-cps-mode]'));
  const target = q<HTMLButtonElement>('cps-target');
  const targetMain = q('cps-target-main');
  const targetSub = q('cps-target-sub');
  const statLeft = q('cps-left');
  const statClicks = q('cps-clicks');
  const statRate = q('cps-rate');
  const statBest = q('cps-best');
  const bestLabel = q('cps-best-label');
  const result = q('cps-result');
  const resetBtn = q<HTMLButtonElement>('cps-reset');
  const clearBtn = q<HTMLButtonElement>('cps-clear');
  const pad = q('cps-pad');
  const padReset = q<HTMLButtonElement>('cps-pad-reset');
  const dblOut = q('cps-dbl');
  const wheelOut = q('cps-wheel');
  const chatterOut = q('cps-chatter');

  let mode = DEFAULT_MODE;
  let state: 'idle' | 'running' | 'cooldown' = 'idle';
  let clicks = 0;
  let keys = 0;
  let startAt = 0;
  let endTimer = 0;
  let tick = 0;
  let cooldownTimer = 0;

  // ---------- Best scores ----------

  function loadBest(): Best {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Best) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveBest(best: Best): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(best));
    } catch {
      /* Private mode or storage blocked: bests last for this visit only. */
    }
  }

  let best = loadBest();
  const fmt = (n: number) => n.toLocaleString('en-AU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt2 = (n: number) => n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function showBest(): void {
    bestLabel.textContent = `Best for ${mode} s`;
    const b = best[mode];
    statBest.textContent = b?.click ? `${fmt2(b.click)} CPS` : '–';
  }

  // ---------- Test ----------

  function renderIdle(): void {
    targetMain.textContent = 'Click here to start';
    targetSub.textContent = `${mode} second test. The timer starts with your first click.`;
    statLeft.textContent = `${fmt(mode)} s`;
    statClicks.textContent = '0';
    statRate.textContent = '–';
    target.classList.remove('cps-running', 'cps-done');
  }

  function update(): void {
    if (state !== 'running') return;
    const elapsed = (performance.now() - startAt) / 1000;
    const left = Math.max(0, mode - elapsed);
    statLeft.textContent = `${fmt(left)} s`;
    statClicks.textContent = String(clicks);
    statRate.textContent = elapsed > 0.25 ? fmt2(clicks / elapsed) : '–';
    targetMain.textContent = String(clicks + keys);
    targetSub.textContent = `${fmt(left)} s left`;
    tick = requestAnimationFrame(update);
  }

  function start(t: number): void {
    state = 'running';
    clicks = 0;
    keys = 0;
    startAt = t;
    result.textContent = '';
    target.classList.add('cps-running');
    modeBtns.forEach((b) => (b.disabled = true));
    endTimer = window.setTimeout(finish, mode * 1000);
    tick = requestAnimationFrame(update);
  }

  function finish(): void {
    if (state !== 'running') return;
    window.clearTimeout(endTimer);
    cancelAnimationFrame(tick);
    state = 'cooldown';
    modeBtns.forEach((b) => (b.disabled = false));
    target.classList.remove('cps-running');
    target.classList.add('cps-done');
    const cps = clicks / mode;
    const kps = keys / mode;
    statLeft.textContent = '0.0 s';
    statClicks.textContent = String(clicks);

    const record = best[mode] ?? {};
    let line: string;
    if (clicks > 0) {
      statRate.textContent = fmt2(cps);
      const isBest = !record.click || cps > record.click;
      if (isBest) record.click = cps;
      line = `${fmt2(cps)} clicks per second: ${clicks} clicks in ${mode} s. Rating: ${rating(cps)}.${
        isBest ? ' New best for this length.' : ''
      }`;
      targetMain.textContent = `${fmt2(cps)} CPS`;
      if (keys > 0) line += ` Space was pressed ${keys} times as well; those count separately and are not in the score.`;
    } else if (keys > 0) {
      statRate.textContent = '–';
      const isBest = !record.key || kps > record.key;
      if (isBest) record.key = kps;
      line = `${fmt2(kps)} Space presses per second: ${keys} in ${mode} s. Rating: ${rating(kps)}. Keyboard runs are scored separately from clicks${
        isBest ? '; this is your best keyboard run for this length' : ''
      }.`;
      targetMain.textContent = `${fmt2(kps)} per second`;
    } else {
      line = 'No clicks were counted.';
      targetMain.textContent = '0 CPS';
    }
    best[mode] = record;
    saveBest(best);
    showBest();
    result.textContent = line;
    targetSub.textContent = 'Done. Click again in a moment to retry.';
    // A short pause stops the last frantic clicks from starting a new run.
    cooldownTimer = window.setTimeout(() => {
      state = 'idle';
      target.classList.remove('cps-done');
      targetSub.textContent = `Click to try the ${mode} second test again.`;
    }, 900);
  }

  function reset(): void {
    window.clearTimeout(endTimer);
    window.clearTimeout(cooldownTimer);
    cancelAnimationFrame(tick);
    state = 'idle';
    modeBtns.forEach((b) => (b.disabled = false));
    result.textContent = '';
    renderIdle();
  }

  function press(kind: 'click' | 'key', t: number): void {
    if (state === 'cooldown') return;
    if (state === 'idle') start(t);
    if (performance.now() - startAt > mode * 1000) return;
    if (kind === 'click') clicks++;
    else keys++;
  }

  target.addEventListener('pointerdown', (e) => {
    // Mouse: primary button only. Touch and pen report button 0 for contact.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); // no text selection, no focus flicker on rapid clicks
    press('click', performance.now());
  });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (!e.repeat) press('key', performance.now());
    } else if (e.key === 'Enter') {
      e.preventDefault();
    }
  });
  target.addEventListener('keyup', (e) => {
    if (e.key === ' ' || e.key === 'Spacebar') e.preventDefault();
  });

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state === 'running') return;
      mode = Number(btn.dataset.cpsMode) || DEFAULT_MODE;
      modeBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('btn-primary', on);
        b.setAttribute('aria-pressed', String(on));
      });
      reset();
      showBest();
    });
  });

  resetBtn.addEventListener('click', () => {
    reset();
    target.focus();
  });
  clearBtn.addEventListener('click', () => {
    best = {};
    saveBest(best);
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      /* ignore */
    }
    showBest();
    result.textContent = 'Best scores cleared.';
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') {
      reset();
      result.textContent = 'The run was cancelled because the tab was hidden. Start again when ready.';
    }
  });

  // ---------- Mouse button check ----------

  const counts = { left: 0, middle: 0, right: 0, back: 0, forward: 0 };
  const cells = new Map<string, HTMLElement>();
  const countEls = new Map<string, HTMLElement>();
  for (const b of BUTTONS) {
    cells.set(b, root.querySelector<HTMLElement>(`[data-cps-button="${b}"]`)!);
    countEls.set(b, root.querySelector<HTMLElement>(`[data-cps-count="${b}"]`)!);
  }
  const wheel = { up: 0, down: 0, left: 0, right: 0 };
  let dblCount = 0;
  let chatter = 0;
  let lastLeftDown = 0;
  let lastLeftUp = 0;
  let lastGap = 0;

  const nameOf = (button: number) => BUTTONS[button] ?? null;

  pad.addEventListener('mousedown', (e) => {
    const name = nameOf(e.button);
    // Stop middle-click autoscroll and back/forward navigation inside the pad.
    if (e.button !== 0) e.preventDefault();
    if (!name) return;
    counts[name]++;
    countEls.get(name)!.textContent = String(counts[name]);
    cells.get(name)!.classList.add('cps-held', 'cps-seen');
    if (name === 'left') {
      const now = e.timeStamp;
      if (lastLeftDown) lastGap = now - lastLeftDown;
      const sinceUp = lastLeftUp ? now - lastLeftUp : Infinity;
      if (sinceUp < CHATTER_MS) {
        chatter++;
        chatterOut.textContent = `Suspected double-click fault: ${chatter} time${chatter === 1 ? '' : 's'} the left button pressed again within ${CHATTER_MS} ms of letting go (last ${Math.round(sinceUp)} ms). One deliberate click registering twice points to a worn switch.`;
      }
      lastLeftDown = now;
    }
  });
  const release = (e: MouseEvent) => {
    const name = nameOf(e.button);
    if (e.button === 3 || e.button === 4) e.preventDefault();
    if (e.button === 0) lastLeftUp = e.timeStamp;
    if (name) cells.get(name)!.classList.remove('cps-held');
  };
  pad.addEventListener('mouseup', release);
  pad.addEventListener('mouseleave', () => cells.forEach((c) => c.classList.remove('cps-held')));
  pad.addEventListener('auxclick', (e) => e.preventDefault());
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  pad.addEventListener('dblclick', (e) => {
    e.preventDefault();
    dblCount++;
    dblOut.textContent = `Double-clicks detected: ${dblCount}${lastGap ? ` (last pair ${Math.round(lastGap)} ms apart)` : ''}.`;
  });
  pad.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (e.deltaY < 0) wheel.up++;
      else if (e.deltaY > 0) wheel.down++;
      if (e.deltaX < 0) wheel.left++;
      else if (e.deltaX > 0) wheel.right++;
      const unit = e.deltaMode === 1 ? 'lines' : e.deltaMode === 2 ? 'pages' : 'px';
      const dir = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? (e.deltaY < 0 ? 'up' : 'down') : e.deltaX < 0 ? 'left' : 'right';
      wheelOut.textContent = `Scroll: up ${wheel.up}, down ${wheel.down}, left ${wheel.left}, right ${wheel.right}. Last: ${dir}, ${Math.round(Math.abs(e.deltaY || e.deltaX) * 10) / 10} ${unit}.`;
    },
    { passive: false }
  );

  padReset.addEventListener('click', () => {
    for (const b of BUTTONS) {
      counts[b] = 0;
      countEls.get(b)!.textContent = '0';
      cells.get(b)!.classList.remove('cps-held', 'cps-seen');
    }
    Object.assign(wheel, { up: 0, down: 0, left: 0, right: 0 });
    dblCount = 0;
    chatter = 0;
    lastLeftDown = 0;
    lastLeftUp = 0;
    lastGap = 0;
    dblOut.textContent = 'Double-clicks detected: 0.';
    wheelOut.textContent = 'Scroll: nothing yet. Roll the wheel over the box.';
    chatterOut.textContent = '';
  });

  renderIdle();
  showBest();
  target.disabled = false;
  resetBtn.disabled = false;
  clearBtn.disabled = false;
  padReset.disabled = false;
}
