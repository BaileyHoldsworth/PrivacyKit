import { $, $$ } from '../../lib/dom';

// ------------------------------------------------------------------ model
//
// A Unix mode is 12 bits: three "special" bits (setuid 4000, setgid 2000,
// sticky 1000) followed by read/write/execute for owner, group and others.
// Everything below works on that integer (0 to 0o7777).

export type Who = 'u' | 'g' | 'o';
export type Perm = 'r' | 'w' | 'x';

export const WHO: readonly Who[] = ['u', 'g', 'o'];
export const PERM: readonly Perm[] = ['r', 'w', 'x'];

const PERM_VALUE: Record<Perm, number> = { r: 4, w: 2, x: 1 };
const SHIFT: Record<Who, number> = { u: 6, g: 3, o: 0 };
const SHIFT_POS: Record<Who, number> = { u: 0, g: 3, o: 6 };

export const SETUID = 0o4000;
export const SETGID = 0o2000;
export const STICKY = 0o1000;

export function bit(who: Who, perm: Perm): number {
  return PERM_VALUE[perm] << SHIFT[who];
}

export function has(mode: number, mask: number): boolean {
  return (mode & mask) !== 0;
}

/** The single octal digit for one class (0-7). */
export function classDigit(mode: number, who: Who): number {
  return (mode >> SHIFT[who]) & 7;
}

/** "755" when no special bit is set, "4755" when one is. */
export function toOctal(mode: number): string {
  const s = (mode & 0o7777).toString(8);
  return mode & 0o7000 ? s.padStart(4, '0') : s.padStart(3, '0');
}

/** Nine characters, as in the middle of `ls -l`: rwxr-sr-t and friends. */
export function toSymbolic(mode: number): string {
  let out = '';
  for (const who of WHO) {
    const d = classDigit(mode, who);
    out += d & 4 ? 'r' : '-';
    out += d & 2 ? 'w' : '-';
    const x = (d & 1) !== 0;
    const special =
      who === 'u' ? has(mode, SETUID) : who === 'g' ? has(mode, SETGID) : has(mode, STICKY);
    const letter = who === 'o' ? 't' : 's';
    out += special ? (x ? letter : letter.toUpperCase()) : x ? 'x' : '-';
  }
  return out;
}

export type ParseResult = { ok: true; mode: number; type?: string } | { ok: false; error: string };

/**
 * Numeric mode as chmod reads it: one to four octal digits, omitted digits
 * being leading zeros. Extra leading zeros (00755) are accepted.
 */
export function parseOctal(input: string): ParseResult {
  const s = input.trim();
  if (!s) return { ok: false, error: 'Type an octal mode such as 644 or 4755.' };
  if (/[89]/.test(s) && /^\d+$/.test(s)) {
    return { ok: false, error: `"${s}" is not octal: each digit must be 0 to 7, so 8 and 9 never appear.` };
  }
  if (!/^[0-7]+$/.test(s)) {
    return { ok: false, error: 'An octal mode uses only the digits 0 to 7, for example 750.' };
  }
  const trimmed = s.replace(/^0+(?=[0-7]{4})/, '');
  if (trimmed.length > 4) {
    return { ok: false, error: 'At most four octal digits: an optional special digit, then owner, group and others.' };
  }
  return { ok: true, mode: parseInt(trimmed, 8) };
}

const TYPE_CHARS = '-dlcbps';

/**
 * Symbolic string as printed by `ls -l`: nine characters, optionally with the
 * file-type letter in front (drwxr-xr-x) and an ACL/xattr marker (+ . @)
 * after it.
 */
export function parseSymbolic(input: string): ParseResult {
  let s = input.trim();
  if (!s) return { ok: false, error: 'Type nine permission characters such as rwxr-x---.' };
  let type: string | undefined;
  // ls appends + (ACL), . (SELinux context) or @ (macOS xattrs); none can end
  // a real permission string, so a trailing one is simply dropped.
  if ((s.length === 10 || s.length === 11) && /[+.@]$/.test(s)) s = s.slice(0, -1);
  if (s.length === 10) {
    if (!TYPE_CHARS.includes(s[0]!)) {
      return { ok: false, error: `"${s[0]}" is not a file-type letter. Use - for a file or d for a directory, or drop it.` };
    }
    type = s[0];
    s = s.slice(1);
  }
  if (s.length !== 9) {
    return {
      ok: false,
      error: `Symbolic mode needs exactly 9 characters (3 each for owner, group and others); this has ${s.length}.`,
    };
  }
  let mode = 0;
  const names = ['owner', 'group', 'others'];
  for (let i = 0; i < 3; i++) {
    const who = WHO[i]!;
    const [r, w, x] = [s[i * 3]!, s[i * 3 + 1]!, s[i * 3 + 2]!];
    if (r === 'r') mode |= bit(who, 'r');
    else if (r !== '-') return { ok: false, error: `Position ${i * 3 + 1} (${names[i]} read) must be r or -, not "${r}".` };
    if (w === 'w') mode |= bit(who, 'w');
    else if (w !== '-') return { ok: false, error: `Position ${i * 3 + 2} (${names[i]} write) must be w or -, not "${w}".` };
    const special = who === 'o' ? 't' : 's';
    const specialMask = who === 'u' ? SETUID : who === 'g' ? SETGID : STICKY;
    if (x === 'x') mode |= bit(who, 'x');
    else if (x === special) mode |= bit(who, 'x') | specialMask;
    else if (x === special.toUpperCase()) mode |= specialMask;
    else if (x !== '-') {
      return {
        ok: false,
        error: `Position ${i * 3 + 3} (${names[i]} execute) must be x, -, ${special} or ${special.toUpperCase()}, not "${x}".`,
      };
    }
  }
  return { ok: true, mode, type };
}

/** Letters for one class in a symbolic chmod argument, including s for set-id bits. */
function classLetters(mode: number, who: Who): string {
  const d = classDigit(mode, who);
  let s = (d & 4 ? 'r' : '') + (d & 2 ? 'w' : '') + (d & 1 ? 'x' : '');
  if (who === 'u' && has(mode, SETUID)) s += 's';
  if (who === 'g' && has(mode, SETGID)) s += 's';
  return s;
}

/**
 * Shortest absolute symbolic form: classes with identical letters are grouped
 * (u=rwx,go=rx), all three collapse to a=..., and the sticky bit is added as a
 * separate +t because BSD/macOS chmod ignores "t" when only "o" is named.
 */
export function symbolicArg(mode: number): string {
  const letters = WHO.map((w) => classLetters(mode, w));
  let parts: string[];
  if (letters[0] === letters[1] && letters[1] === letters[2]) {
    parts = [`a=${letters[0]}`];
  } else {
    const groups: { who: string; letters: string }[] = [];
    WHO.forEach((who, i) => {
      const g = groups.find((x) => x.letters === letters[i]);
      if (g) g.who += who;
      else groups.push({ who, letters: letters[i]! });
    });
    parts = groups.map((g) => `${g.who}=${g.letters}`);
  }
  if (has(mode, STICKY)) parts.push('+t');
  return parts.join(',');
}

/** Quote a path for a POSIX shell only when it needs it. */
export function shellQuote(path: string): string {
  // Globs (*, ?, [...]) and $VARIABLES stay live on purpose: someone typing
  // /var/www/*.php wants the shell to expand it.
  if (/^[A-Za-z0-9_@%+=:,./~*?[\]{}$-]+$/.test(path) && !path.includes('$(')) return path;
  return `'${path.replace(/'/g, `'\\''`)}'`;
}

export function buildCommand(arg: string, target: string, recursive: boolean): string {
  const t = target.trim() || 'file';
  const parts = ['chmod'];
  if (recursive) parts.push('-R');
  parts.push(arg);
  // A name that starts with "-" would be read as an option without "--".
  if (t.startsWith('-')) parts.push('--');
  parts.push(shellQuote(t));
  return parts.join(' ');
}

const PERM_WORDS_FILE: Record<Perm, string> = { r: 'read', w: 'write', x: 'run' };
const PERM_WORDS_DIR: Record<Perm, string> = {
  r: 'list its contents',
  w: 'create, rename and delete entries',
  x: 'pass through it to the files inside',
};

export const WHO_NAMES: Record<Who, string> = { u: 'Owner', g: 'Group', o: 'Others' };

function joinAnd(items: string[], sep: string): string {
  if (items.length < 2) return items.join('');
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  // Directory phrases contain commas themselves, so they are split by semicolons.
  return `${items.slice(0, -1).join(sep)}${sep === ', ' ? '' : ';'} and ${items[items.length - 1]}`;
}

/** Plain-English lines, one per class, plus notes on special bits. */
export function describe(mode: number, isDir: boolean): string[] {
  const words = isDir ? PERM_WORDS_DIR : PERM_WORDS_FILE;
  const lines = WHO.map((who) => {
    const granted = PERM.filter((p) => has(mode, bit(who, p))).map((p) => words[p]);
    const label = `${who === 'o' ? 'Everyone else' : WHO_NAMES[who]} (${toSymbolic(mode).slice(SHIFT_POS[who], SHIFT_POS[who] + 3)})`;
    if (!granted.length) return `${label}: no access at all.`;
    return isDir
      ? `${label}: can ${joinAnd(granted, '; ')}.`
      : `${label}: can ${joinAnd(granted, ', ')} the file.`;
  });
  if (isDir) {
    if (has(mode, SETUID)) lines.push('setuid: ignored on directories by Linux and macOS.');
    if (has(mode, SETGID)) lines.push('setgid: new files and folders created inside inherit the directory’s group.');
    if (has(mode, STICKY)) lines.push('sticky: only a file’s owner (or root) can delete or rename it, as in /tmp.');
  } else {
    if (has(mode, SETUID)) lines.push('setuid: the program runs with its owner’s privileges, whoever starts it.');
    if (has(mode, SETGID)) lines.push('setgid: the program runs with the file’s group privileges.');
    if (has(mode, STICKY)) lines.push('sticky: has no effect on regular files on Linux or macOS.');
  }
  return lines;
}

/** Things worth a second look before running the command. */
export function warnings(mode: number, isDir: boolean): string[] {
  const out: string[] = [];
  const ow = has(mode, bit('o', 'w'));
  if (ow && isDir && !has(mode, STICKY)) {
    out.push('Anyone can delete or rename other people’s files in this directory. Shared directories usually add the sticky bit (1777).');
  } else if (ow && !isDir) {
    out.push('Every account on the machine can change this file. That is rarely what you want outside a throwaway test.');
  }
  if (has(mode, SETUID) && !has(mode, bit('u', 'x'))) {
    out.push('Capital S: setuid is set but the owner cannot execute, so the bit does nothing. Usually a typo.');
  }
  if (has(mode, SETGID) && !has(mode, bit('g', 'x')) && !isDir) {
    out.push('Capital S in the group column: setgid is set without group execute, so the program does not gain the group. Usually a typo.');
  }
  if (has(mode, STICKY) && !has(mode, bit('o', 'x')) && isDir) {
    out.push('Capital T: sticky is set but others cannot enter the directory, so it protects nothing for them.');
  }
  if (has(mode, SETUID) && !isDir && (ow || has(mode, bit('g', 'w')))) {
    out.push('A setuid program that others can write to lets them run their own code with the owner’s privileges.');
  }
  if (isDir) {
    for (const who of WHO) {
      if (has(mode, bit(who, 'r')) && !has(mode, bit(who, 'x'))) {
        out.push(`${WHO_NAMES[who]} can list names but not open anything inside: directories need x to be usable.`);
        break;
      }
    }
  }
  return out;
}

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="chmod-calculator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const octalIn = $<HTMLInputElement>('#chm-octal', root)!;
  const symIn = $<HTMLInputElement>('#chm-symbolic', root)!;
  const errorEl = $('#chm-error', root)!;
  const targetIn = $<HTMLInputElement>('#chm-target', root)!;
  const recursiveBox = $<HTMLInputElement>('#chm-recursive', root)!;
  const typeRadios = $$<HTMLInputElement>('input[name="chm-type"]', root);
  const cmdNum = $('#chm-cmd-num', root)!;
  const cmdSym = $('#chm-cmd-sym', root)!;
  const statOctal = $('#chm-stat-octal', root)!;
  const statSym = $('#chm-stat-sym', root)!;
  const statLs = $('#chm-stat-ls', root)!;
  const explain = $('#chm-explain', root)!;
  const warnEl = $('#chm-warn', root)!;
  const boxes = $$<HTMLInputElement>('input[data-chm-bit]', root);

  let mode = 0o755;

  const isDir = (): boolean => typeRadios.find((r) => r.checked)?.value === 'dir';

  function render(skip?: HTMLInputElement): void {
    for (const b of boxes) b.checked = has(mode, parseInt(b.dataset.chmBit!, 8));
    for (const who of WHO) {
      const cell = $(`#chm-d-${who}`, root!);
      if (cell) cell.textContent = String(classDigit(mode, who));
    }
    const sp = $('#chm-d-s', root!);
    if (sp) sp.textContent = String((mode >> 9) & 7);

    const octal = toOctal(mode);
    const sym = toSymbolic(mode);
    if (skip !== octalIn) octalIn.value = octal;
    if (skip !== symIn) symIn.value = sym;

    const dir = isDir();
    statOctal.textContent = octal.padStart(4, '0');
    statSym.textContent = sym;
    statLs.textContent = (dir ? 'd' : '-') + sym;

    const target = targetIn.value;
    cmdNum.textContent = buildCommand(octal, target, recursiveBox.checked);
    cmdSym.textContent = buildCommand(symbolicArg(mode), target, recursiveBox.checked);

    explain.replaceChildren(
      ...describe(mode, dir).map((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        return li;
      })
    );
    const warns = warnings(mode, dir);
    warnEl.textContent = warns.join(' ');
    warnEl.hidden = warns.length === 0;
  }

  octalIn.addEventListener('input', () => {
    const r = parseOctal(octalIn.value);
    if (!r.ok) {
      errorEl.textContent = r.error;
      octalIn.setAttribute('aria-invalid', 'true');
      return;
    }
    errorEl.textContent = '';
    octalIn.removeAttribute('aria-invalid');
    symIn.removeAttribute('aria-invalid');
    mode = r.mode;
    render(octalIn);
  });

  symIn.addEventListener('input', () => {
    const r = parseSymbolic(symIn.value);
    if (!r.ok) {
      errorEl.textContent = r.error;
      symIn.setAttribute('aria-invalid', 'true');
      return;
    }
    errorEl.textContent = '';
    symIn.removeAttribute('aria-invalid');
    octalIn.removeAttribute('aria-invalid');
    mode = r.mode;
    if (r.type === 'd' || r.type === '-') {
      const want = r.type === 'd' ? 'dir' : 'file';
      for (const radio of typeRadios) radio.checked = radio.value === want;
    }
    render(symIn);
  });

  // Leaving a field with a half-typed value snaps it back to the current mode.
  for (const input of [octalIn, symIn]) {
    input.addEventListener('change', () => {
      if (input.getAttribute('aria-invalid') === 'true') {
        input.removeAttribute('aria-invalid');
        errorEl.textContent = '';
        render();
      }
    });
  }

  for (const b of boxes) {
    b.addEventListener('change', () => {
      const m = parseInt(b.dataset.chmBit!, 8);
      mode = b.checked ? mode | m : mode & ~m;
      errorEl.textContent = '';
      octalIn.removeAttribute('aria-invalid');
      symIn.removeAttribute('aria-invalid');
      render();
    });
  }

  for (const btn of $$<HTMLButtonElement>('[data-chm-preset]', root)) {
    btn.addEventListener('click', () => {
      const r = parseOctal(btn.dataset.chmPreset!);
      if (!r.ok) return;
      mode = r.mode;
      const t = btn.dataset.chmType;
      if (t) for (const radio of typeRadios) radio.checked = radio.value === t;
      errorEl.textContent = '';
      octalIn.removeAttribute('aria-invalid');
      symIn.removeAttribute('aria-invalid');
      render();
    });
  }

  for (const radio of typeRadios) radio.addEventListener('change', () => render());
  targetIn.addEventListener('input', () => render());
  recursiveBox.addEventListener('change', () => render());

  render();
}
