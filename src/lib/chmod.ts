/**
 * Pure helpers for Unix permission modes, shared by the /chmod/ pages.
 * A mode is up to four octal digits: [special] owner group others.
 */
export type Who = 'owner' | 'group' | 'others';
export interface Perm {
  r: boolean;
  w: boolean;
  x: boolean;
}
export interface ParsedMode {
  /** Normalised 3 or 4 digit string, e.g. "755", "1777". */
  octal: string;
  bits: number;
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
  owner: Perm;
  group: Perm;
  others: Perm;
}

const perm = (d: number): Perm => ({ r: (d & 4) !== 0, w: (d & 2) !== 0, x: (d & 1) !== 0 });

export function parseMode(octal: string): ParsedMode {
  if (!/^[0-7]{3,4}$/.test(octal)) throw new Error(`Not an octal mode: ${octal}`);
  const bits = parseInt(octal, 8);
  return {
    octal,
    bits,
    setuid: (bits & 0o4000) !== 0,
    setgid: (bits & 0o2000) !== 0,
    sticky: (bits & 0o1000) !== 0,
    owner: perm((bits >> 6) & 7),
    group: perm((bits >> 3) & 7),
    others: perm(bits & 7),
  };
}

/** The 9-character rwx string ls prints (with s/S/t/T for special bits). */
export function rwx(m: ParsedMode): string {
  const tri = (p: Perm, special: boolean, ch: 's' | 't') =>
    (p.r ? 'r' : '-') + (p.w ? 'w' : '-') + (special ? (p.x ? ch : ch.toUpperCase()) : p.x ? 'x' : '-');
  return tri(m.owner, m.setuid, 's') + tri(m.group, m.setgid, 's') + tri(m.others, m.sticky, 't');
}

/** chmod's symbolic form, e.g. "u=rwx,g=rx,o=rx" (special bits appended). */
export function symbolic(m: ParsedMode): string {
  const s = (p: Perm) => (p.r ? 'r' : '') + (p.w ? 'w' : '') + (p.x ? 'x' : '');
  const parts = [`u=${s(m.owner)}${m.setuid ? 's' : ''}`, `g=${s(m.group)}${m.setgid ? 's' : ''}`, `o=${s(m.others)}${m.sticky ? 't' : ''}`];
  return parts.join(',');
}

/** "read, write and execute" style list; "no access" when empty. */
export function words(p: Perm): string {
  const list = [p.r && 'read', p.w && 'write', p.x && 'execute'].filter(Boolean) as string[];
  if (!list.length) return 'no access';
  if (list.length === 1) return list[0]!;
  return `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
}

/** What the rights mean on a directory rather than a file. */
export function dirWords(p: Perm): string {
  if (!p.r && !p.w && !p.x) return 'cannot list, enter or change it';
  const can: string[] = [];
  if (p.r && p.x) can.push('list and open what is inside');
  else if (p.r) can.push('see the names inside but not open anything');
  else if (p.x) can.push('pass through to a file whose exact name they know, without listing');
  if (p.w && p.x) can.push('create, rename and delete entries');
  else if (p.w) can.push('nothing more from write alone, since write needs execute to take effect');
  return can.join(', and ');
}

/** The umask that turns the usual creation modes into this one, if any. */
export function umaskFor(m: ParsedMode): { file?: string; dir?: string } {
  const perms = m.bits & 0o777;
  const out: { file?: string; dir?: string } = {};
  if ((perms & 0o111) === 0) out.file = (0o666 & ~perms).toString(8).padStart(3, '0');
  out.dir = (0o777 & ~perms).toString(8).padStart(3, '0');
  return out;
}

/** Digit-by-digit sum, e.g. 7 = 4 + 2 + 1. */
export function digitSum(d: number): string {
  const parts = [d & 4 && '4', d & 2 && '2', d & 1 && '1'].filter(Boolean);
  return parts.length ? `${d} = ${parts.join(' + ')}` : '0 = nothing';
}
