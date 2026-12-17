/**
 * Keyboard tester. A full-size ANSI layout (104 keys) is rendered at build
 * time from KEYBOARD below; this script lights keys from KeyboardEvent.code.
 * Keys are captured (preventDefault) only while the test area has focus, so
 * the rest of the page keeps its normal shortcuts.
 */

export interface KeyDef {
  /** KeyboardEvent.code for this physical key */
  code: string;
  /** Label printed on the key */
  label: string;
  /** Shorter label shown when the board is narrow */
  short?: string;
  /** Width in key units (default 1) */
  w?: number;
  /** Height in rows (default 1) */
  h?: number;
  /** Draw a chevron instead of text (arrow keys) */
  chevron?: 'up' | 'down' | 'left' | 'right';
}

/** A gap of the given width in key units. */
export interface Gap {
  gap: number;
}

export interface Block {
  id: string;
  /** Width in key units */
  width: number;
  /** Rows by grid row number (1 = function row, 2 = spacer, 3-7 = main rows) */
  rows: { r: number; cells: (KeyDef | Gap)[] }[];
}

const k = (code: string, label: string, w = 1, extra: Partial<KeyDef> = {}): KeyDef => ({ code, label, w, ...extra });
const g = (gap: number): Gap => ({ gap });
const letters = (codes: string): KeyDef[] => codes.split('').map((c) => k(`Key${c}`, c));

export const KEYBOARD: Block[] = [
  {
    id: 'main',
    width: 15,
    rows: [
      {
        r: 1,
        cells: [
          k('Escape', 'Esc'),
          g(1),
          ...[1, 2, 3, 4].map((n) => k(`F${n}`, `F${n}`)),
          g(0.5),
          ...[5, 6, 7, 8].map((n) => k(`F${n}`, `F${n}`)),
          g(0.5),
          ...[9, 10, 11, 12].map((n) => k(`F${n}`, `F${n}`)),
        ],
      },
      {
        r: 3,
        cells: [
          k('Backquote', '`'),
          ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => k(`Digit${n}`, String(n))),
          k('Minus', '-'),
          k('Equal', '='),
          k('Backspace', 'Backspace', 2, { short: 'Bksp' }),
        ],
      },
      {
        r: 4,
        cells: [
          k('Tab', 'Tab', 1.5),
          ...letters('QWERTYUIOP'),
          k('BracketLeft', '['),
          k('BracketRight', ']'),
          k('Backslash', '\\', 1.5),
        ],
      },
      {
        r: 5,
        cells: [
          k('CapsLock', 'Caps Lock', 1.75, { short: 'Caps' }),
          ...letters('ASDFGHJKL'),
          k('Semicolon', ';'),
          k('Quote', "'"),
          k('Enter', 'Enter', 2.25),
        ],
      },
      {
        r: 6,
        cells: [
          k('ShiftLeft', 'Shift', 2.25),
          ...letters('ZXCVBNM'),
          k('Comma', ','),
          k('Period', '.'),
          k('Slash', '/'),
          k('ShiftRight', 'Shift', 2.75),
        ],
      },
      {
        r: 7,
        cells: [
          k('ControlLeft', 'Ctrl', 1.25),
          k('MetaLeft', 'Win', 1.25),
          k('AltLeft', 'Alt', 1.25),
          k('Space', 'Space', 6.25),
          k('AltRight', 'Alt', 1.25),
          k('MetaRight', 'Win', 1.25),
          k('ContextMenu', 'Menu', 1.25),
          k('ControlRight', 'Ctrl', 1.25),
        ],
      },
    ],
  },
  {
    id: 'nav',
    width: 3,
    rows: [
      {
        r: 1,
        cells: [
          k('PrintScreen', 'PrtSc'),
          k('ScrollLock', 'ScrLk'),
          k('Pause', 'Pause'),
        ],
      },
      { r: 3, cells: [k('Insert', 'Ins'), k('Home', 'Home'), k('PageUp', 'PgUp')] },
      { r: 4, cells: [k('Delete', 'Del'), k('End', 'End'), k('PageDown', 'PgDn')] },
      { r: 6, cells: [g(1), k('ArrowUp', 'Up', 1, { chevron: 'up' })] },
      {
        r: 7,
        cells: [
          k('ArrowLeft', 'Left', 1, { chevron: 'left' }),
          k('ArrowDown', 'Down', 1, { chevron: 'down' }),
          k('ArrowRight', 'Right', 1, { chevron: 'right' }),
        ],
      },
    ],
  },
  {
    id: 'pad',
    width: 4,
    rows: [
      {
        r: 3,
        cells: [
          k('NumLock', 'Num'),
          k('NumpadDivide', '/'),
          k('NumpadMultiply', '*'),
          k('NumpadSubtract', '-'),
        ],
      },
      {
        r: 4,
        cells: [k('Numpad7', '7'), k('Numpad8', '8'), k('Numpad9', '9'), k('NumpadAdd', '+', 1, { h: 2 })],
      },
      { r: 5, cells: [k('Numpad4', '4'), k('Numpad5', '5'), k('Numpad6', '6')] },
      {
        r: 6,
        cells: [k('Numpad1', '1'), k('Numpad2', '2'), k('Numpad3', '3'), k('NumpadEnter', 'Enter', 1, { h: 2, short: 'Ent' })],
      },
      { r: 7, cells: [k('Numpad0', '0', 2), k('NumpadDecimal', '.')] },
    ],
  },
];

/** Every key on the drawn layout (104 for full-size ANSI). */
export const ALL_KEYS: KeyDef[] = KEYBOARD.flatMap((b) =>
  b.rows.flatMap((row) => row.cells.filter((c): c is KeyDef => 'code' in c))
);

/** Grid placement for each key, in quarter-unit columns. */
export function placeKeys(block: Block): { key: KeyDef; col: number; span: number; row: number; rowSpan: number }[] {
  const out: { key: KeyDef; col: number; span: number; row: number; rowSpan: number }[] = [];
  for (const row of block.rows) {
    let col = 1;
    for (const cell of row.cells) {
      if ('gap' in cell) {
        col += Math.round(cell.gap * 4);
        continue;
      }
      const span = Math.round((cell.w ?? 1) * 4);
      out.push({ key: cell, col, span, row: row.r, rowSpan: cell.h ?? 1 });
      col += span;
    }
  }
  return out;
}

const LOCATIONS = ['Standard', 'Left', 'Right', 'Numpad'];

export function locationName(loc: number): string {
  return `${loc} (${LOCATIONS[loc] ?? 'Other'})`;
}

/** Layout-aware relabelling only applies to character keys. */
const RELABEL = /^(Key[A-Z]|Digit\d|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="keyboard-tester"]');

if (root) {
  const area = root.querySelector<HTMLElement>('#kbt-area')!;
  const statusEl = root.querySelector<HTMLElement>('#kbt-status')!;
  const outKey = root.querySelector<HTMLElement>('#kbt-key')!;
  const outCode = root.querySelector<HTMLElement>('#kbt-code')!;
  const outKeyCode = root.querySelector<HTMLElement>('#kbt-keycode')!;
  const outLoc = root.querySelector<HTMLElement>('#kbt-location')!;
  const outRepeat = root.querySelector<HTMLElement>('#kbt-repeat')!;
  const outTested = root.querySelector<HTMLElement>('#kbt-tested')!;
  const outHeld = root.querySelector<HTMLElement>('#kbt-held')!;
  const outMax = root.querySelector<HTMLElement>('#kbt-max')!;
  const heldList = root.querySelector<HTMLElement>('#kbt-held-list')!;
  const locksEl = root.querySelector<HTMLElement>('#kbt-locks')!;
  const otherEl = root.querySelector<HTMLElement>('#kbt-other')!;
  const noteEl = root.querySelector<HTMLElement>('#kbt-note')!;
  const resetBtn = root.querySelector<HTMLButtonElement>('#kbt-reset')!;

  const keyEls = new Map<string, HTMLElement>();
  root.querySelectorAll<HTMLElement>('[data-code]').forEach((el) => keyEls.set(el.dataset.code!, el));
  const total = keyEls.size;

  const tested = new Set<string>();
  const held = new Set<string>();
  const others = new Set<string>();
  let maxHeld = 0;
  let repeats = 0;
  let lastDown = '';
  let lastDownAt = 0;

  const IDLE =
    'Click the keyboard below, or press Tab until it is outlined, then press any key. Keys are only captured while it has focus.';
  const ACTIVE =
    'Capturing keys, including Tab and shortcuts the browser allows. Press Esc twice in a row, or click elsewhere, to leave.';

  function setText(el: HTMLElement, text: string): void {
    if (el.textContent !== text) el.textContent = text;
  }

  function renderCounts(): void {
    setText(outTested, `${tested.size} / ${total}`);
    setText(outHeld, String(held.size));
    setText(outMax, String(maxHeld));
    setText(
      heldList,
      held.size ? `Holding: ${[...held].join(' + ')}` : 'Holding: nothing. Press and hold several keys to check rollover.'
    );
    setText(otherEl, others.size ? `Keys outside this layout: ${[...others].join(', ')}` : '');
  }

  function renderLocks(e: KeyboardEvent): void {
    const state = (name: string) => (e.getModifierState?.(name) ? 'on' : 'off');
    setText(locksEl, `Caps Lock ${state('CapsLock')}, Num Lock ${state('NumLock')}, Scroll Lock ${state('ScrollLock')}`);
  }

  function describeKey(key: string): string {
    if (key === ' ') return '" " (space)';
    if (key === '') return '(empty)';
    return key;
  }

  function showEvent(e: KeyboardEvent): void {
    setText(outKey, describeKey(e.key));
    setText(outCode, e.code || '(empty)');
    // keyCode is deprecated but still what older scripts and many tutorials use.
    setText(outKeyCode, String(e.keyCode ?? e.which ?? 0));
    setText(outLoc, locationName(e.location));
    setText(outRepeat, e.repeat ? `true (${repeats})` : 'false');
    renderLocks(e);
    if (!e.code) {
      setText(
        noteEl,
        e.key === 'Unidentified' || e.key === 'Process'
          ? 'That key arrived without a code, which is normal for phone on-screen keyboards and input-method editors. Use a physical keyboard for this test.'
          : 'That key arrived without a physical code, so it cannot be placed on the layout.'
      );
    } else if (!keyEls.has(e.code)) {
      setText(noteEl, `${e.code} is not on a 104-key ANSI layout, so it is listed under the keyboard instead.`);
    } else {
      setText(noteEl, '');
    }
  }

  function markTested(code: string): void {
    const el = keyEls.get(code);
    if (el) {
      el.classList.add('kbt-tested');
      tested.add(code);
    } else if (code) {
      others.add(code);
    }
  }

  function setDown(code: string, down: boolean): void {
    keyEls.get(code)?.classList.toggle('kbt-down', down);
  }

  function releaseAll(): void {
    for (const code of held) setDown(code, false);
    held.clear();
    renderCounts();
  }

  function flash(code: string): void {
    setDown(code, true);
    window.setTimeout(() => {
      if (!held.has(code)) setDown(code, false);
    }, 160);
  }

  area.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    e.preventDefault();
    const code = e.code;
    repeats = e.repeat ? repeats + 1 : 0;

    // Two presses of Esc in a row hand focus back to the page (no keyboard trap).
    if (code === 'Escape' && !e.repeat) {
      const now = performance.now();
      if (lastDown === 'Escape' && now - lastDownAt < 1500) {
        markTested(code);
        showEvent(e);
        lastDown = '';
        area.blur();
        resetBtn.focus();
        return;
      }
    }
    if (!e.repeat) {
      lastDown = code;
      lastDownAt = performance.now();
    }

    if (code) {
      held.add(code);
      maxHeld = Math.max(maxHeld, held.size);
      setDown(code, true);
      markTested(code);
    }
    showEvent(e);
    renderCounts();
  });

  area.addEventListener('keyup', (e) => {
    e.preventDefault();
    const code = e.code;
    if (!code) return;
    if (!held.has(code)) {
      // Some keys only ever send keyup (Print Screen on Windows).
      markTested(code);
      flash(code);
      showEvent(e);
    }
    held.delete(code);
    setDown(code, false);
    // macOS swallows keyup for keys pressed while Command is down.
    if (code === 'MetaLeft' || code === 'MetaRight') releaseAll();
    renderLocks(e);
    renderCounts();
  });

  area.addEventListener('focus', () => {
    area.classList.add('kbt-active');
    setText(statusEl, ACTIVE);
  });
  area.addEventListener('blur', () => {
    area.classList.remove('kbt-active');
    setText(statusEl, IDLE);
    releaseAll();
  });
  // Clicking any key face focuses the area (the keys themselves aren't focusable).
  area.addEventListener('pointerdown', () => {
    if (document.activeElement !== area) area.focus({ preventScroll: true });
  });

  resetBtn.addEventListener('click', () => {
    tested.clear();
    others.clear();
    releaseAll();
    maxHeld = 0;
    repeats = 0;
    keyEls.forEach((el) => el.classList.remove('kbt-tested', 'kbt-down'));
    for (const el of [outKey, outCode, outKeyCode, outLoc, outRepeat]) setText(el, '–');
    setText(locksEl, '');
    setText(noteEl, '');
    renderCounts();
    area.focus({ preventScroll: true });
  });

  // Platform names for the modifier keys.
  type NavUAData = Navigator & { userAgentData?: { platform?: string } };
  const platform = (navigator as NavUAData).userAgentData?.platform || navigator.platform || '';
  if (/mac|iphone|ipad/i.test(platform)) {
    for (const [code, label] of [
      ['MetaLeft', 'Cmd'],
      ['MetaRight', 'Cmd'],
      ['AltLeft', 'Opt'],
      ['AltRight', 'Opt'],
    ] as const) {
      const face = keyEls.get(code)?.querySelector('.kbt-l');
      if (face) face.textContent = label;
    }
  }

  // Where Chromium exposes the active layout, print the user's own characters.
  type KeyboardApi = { getLayoutMap?: () => Promise<Map<string, string>> };
  const kb = (navigator as Navigator & { keyboard?: KeyboardApi }).keyboard;
  if (kb && typeof kb.getLayoutMap === 'function') {
    kb.getLayoutMap()
      .then((map) => {
        map.forEach((char, code) => {
          if (!RELABEL.test(code) || !char) return;
          const face = keyEls.get(code)?.querySelector('.kbt-l');
          if (face) face.textContent = char.length === 1 ? char.toUpperCase() : char;
        });
      })
      .catch(() => {
        /* Blocked in iframes and some contexts; the US labels stay. */
      });
  }

  resetBtn.disabled = false;
  setText(statusEl, document.activeElement === area ? ACTIVE : IDLE);
  renderCounts();
}
