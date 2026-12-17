import { $, $$ } from '../../lib/dom';

/*
 * IP address notation conversions. IPv4 is a 32-bit unsigned integer and
 * IPv6 a 128-bit one (BigInt); every representation is printed from that one
 * value. Range data follows the IANA special-purpose address registries.
 * Pure helpers are exported for the build-time render in Ui.astro; DOM wiring
 * is at the bottom. Nothing here touches the network: there is no lookup.
 */

export type Mode = 'auto' | 'dotted' | 'int' | 'hex' | 'octal' | 'binary';

interface Range {
  base: bigint;
  prefix: number;
  name: string;
  rfc: number;
  global: boolean;
}

const v4 = (a: string, prefix: number, name: string, rfc: number, global = false): Range => ({
  base: BigInt(a.split('.').reduce((n, p) => n * 256 + Number(p), 0)),
  prefix,
  name,
  rfc,
  global,
});

/** Most specific first. */
const V4_RANGES: Range[] = [
  v4('255.255.255.255', 32, 'Limited broadcast', 919),
  v4('192.0.0.0', 24, 'IETF protocol assignments', 6890),
  v4('192.0.2.0', 24, 'Documentation (TEST-NET-1)', 5737),
  v4('198.51.100.0', 24, 'Documentation (TEST-NET-2)', 5737),
  v4('203.0.113.0', 24, 'Documentation (TEST-NET-3)', 5737),
  v4('192.88.99.0', 24, 'Former 6to4 relay anycast (deprecated)', 7526),
  v4('169.254.0.0', 16, 'Link-local (automatic private addressing)', 3927),
  v4('192.168.0.0', 16, 'Private network', 1918),
  v4('198.18.0.0', 15, 'Benchmarking', 2544),
  v4('172.16.0.0', 12, 'Private network', 1918),
  v4('100.64.0.0', 10, 'Shared address space (carrier-grade NAT)', 6598),
  v4('0.0.0.0', 8, '“This network” (source only)', 1122),
  v4('10.0.0.0', 8, 'Private network', 1918),
  v4('127.0.0.0', 8, 'Loopback', 1122),
  v4('224.0.0.0', 4, 'Multicast', 5771),
  v4('240.0.0.0', 4, 'Reserved for future use', 1112),
];

function v6base(s: string): bigint {
  return parseIPv6(s) as bigint;
}

/** Most specific first; filled lazily because it needs the IPv6 parser. */
let V6_RANGES: Range[] | null = null;
function v6Ranges(): Range[] {
  if (V6_RANGES) return V6_RANGES;
  const r = (a: string, prefix: number, name: string, rfc: number, global = false): Range => ({
    base: v6base(a),
    prefix,
    name,
    rfc,
    global,
  });
  V6_RANGES = [
    r('::', 128, 'Unspecified address', 4291),
    r('::1', 128, 'Loopback', 4291),
    r('::ffff:0:0', 96, 'IPv4-mapped address', 4291),
    r('64:ff9b::', 96, 'IPv4/IPv6 translation (NAT64)', 6052, true),
    r('64:ff9b:1::', 48, 'Local-use IPv4/IPv6 translation', 8215),
    r('100::', 64, 'Discard-only', 6666),
    r('2001:2::', 48, 'Benchmarking', 5180),
    r('2001::', 32, 'Teredo tunnelling', 4380),
    r('2001:db8::', 32, 'Documentation', 3849),
    r('3fff::', 20, 'Documentation', 9637),
    r('2002::', 16, '6to4', 3056),
    r('fe80::', 10, 'Link-local', 4291),
    r('fc00::', 7, 'Unique local address (private)', 4193),
    r('ff00::', 8, 'Multicast', 4291),
    r('2000::', 3, 'Global unicast', 4291, true),
  ];
  return V6_RANGES;
}

function classify(value: bigint, bits: 32 | 128): Range | null {
  const list = bits === 32 ? V4_RANGES : v6Ranges();
  for (const r of list) {
    const shift = BigInt(bits - r.prefix);
    if (value >> shift === r.base >> shift) return r;
  }
  return null;
}

// ------------------------------------------------------------- Parsing

export interface Parsed {
  version: 4 | 6;
  value: bigint;
  /** How the input was read, for the note under the field. */
  readAs: string;
  warning: string;
  zone: string;
}

const MAX32 = 0xffffffffn;
const MAX128 = (1n << 128n) - 1n;

function partsToV4(parts: bigint[]): bigint | string {
  for (const p of parts) if (p > 255n) return `Each of the four parts must be 0 to 255; ${p} is too big.`;
  return parts.reduce((n, p) => n * 256n + p, 0n);
}

export function parseIPv6(s: string): bigint | string {
  let text = s;
  let tail: bigint[] = [];
  const v4m = text.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4m) {
    const parts = v4m[2]!.split('.').map((p) => BigInt(p));
    const v = partsToV4(parts);
    if (typeof v === 'string') return v;
    tail = [v >> 16n, v & 0xffffn];
    text = v4m[1]!;
    if (text.endsWith(':') && !text.endsWith('::')) text = text.slice(0, -1);
  }
  const halves = text.split('::');
  if (halves.length > 2) return 'An IPv6 address can contain “::” only once.';
  const toGroups = (h: string): bigint[] | string => {
    if (h === '') return [];
    const gs = h.split(':');
    const out: bigint[] = [];
    for (const g of gs) {
      if (!/^[0-9a-f]{1,4}$/i.test(g)) return g === '' ? 'An IPv6 address cannot have an empty group outside “::”.' : `“${g}” is not a valid IPv6 group (1 to 4 hex digits).`;
      out.push(BigInt(`0x${g}`));
    }
    return out;
  };
  const head = toGroups(halves[0]!);
  if (typeof head === 'string') return head;
  let groups: bigint[];
  if (halves.length === 2) {
    const rest = toGroups(halves[1]!);
    if (typeof rest === 'string') return rest;
    const used = head.length + rest.length + tail.length;
    if (used > 7) return 'Too many groups for “::” to stand for anything.';
    groups = [...head, ...Array<bigint>(8 - used).fill(0n), ...rest, ...tail];
  } else {
    groups = [...head, ...tail];
    if (groups.length !== 8) return `An IPv6 address has 8 groups of hex digits; this has ${groups.length}. Use “::” for a run of zero groups.`;
  }
  return groups.reduce((n, g) => (n << 16n) | g, 0n);
}

function parseDottedParts(parts: string[], radix: 10 | 16 | 8 | 2): bigint | string {
  const re = { 10: /^\d{1,3}$/, 16: /^(0x)?[0-9a-f]{1,2}$/i, 8: /^[0-7]{1,4}$/, 2: /^[01]{1,8}$/ }[radix];
  const out: bigint[] = [];
  for (const p of parts) {
    if (!re.test(p)) {
      const name = { 10: 'decimal', 16: 'hex', 8: 'octal', 2: 'binary' }[radix];
      return `“${p}” is not a ${name} number from 0 to 255.`;
    }
    const clean = radix === 16 ? p.replace(/^0x/i, '') : p;
    out.push(BigInt(parseInt(clean, radix)));
  }
  return partsToV4(out);
}

function intToAddress(v: bigint, readAs: string): Parsed | string {
  if (v <= MAX32) return { version: 4, value: v, readAs, warning: '', zone: '' };
  if (v <= MAX128) return { version: 6, value: v, readAs: `${readAs}, too big for IPv4 so read as IPv6`, warning: '', zone: '' };
  return 'That number is bigger than any IPv6 address (2¹²⁸ − 1).';
}

export function parseAddress(raw: string, mode: Mode): Parsed | string | null {
  let s = raw.trim().replace(/^\[|\]$/g, '');
  if (!s) return null;
  let zone = '';
  const z = s.match(/^([^%]+)%(.+)$/);
  if (z) {
    s = z[1]!;
    zone = z[2]!;
  }
  if (/\//.test(s)) return 'This converts a single address. For a block such as 192.168.1.0/24, use the subnet calculator.';
  if (s.length > 200) return 'That is far too long to be an IP address.';

  // IPv6 is unambiguous: it is the only form with colons.
  if (s.includes(':')) {
    if (mode !== 'auto' && mode !== 'hex') return 'This looks like an IPv6 address. Set “Read as” to Auto-detect.';
    const v = parseIPv6(s);
    if (typeof v === 'string') return v;
    return { version: 6, value: v, readAs: 'IPv6', warning: '', zone };
  }

  const compact = s.replace(/[\s_]/g, '');
  const dotted = compact.split('.');
  if (dotted.length > 1) {
    if (dotted.length !== 4) {
      return `A dotted IPv4 address has four parts; this has ${dotted.length}. Shorthand like 10.1 is not accepted because tools disagree on what it means.`;
    }
    let radix: 10 | 16 | 8 | 2;
    let readAs: string;
    let warning = '';
    if (mode === 'hex') radix = 16;
    else if (mode === 'octal') radix = 8;
    else if (mode === 'binary') radix = 2;
    else if (mode === 'int') return 'Integer mode expects a single number without dots.';
    else if (mode === 'dotted') radix = 10;
    else if (dotted.some((p) => /^0x/i.test(p) || /[a-f]/i.test(p))) radix = 16;
    else if (dotted.every((p) => /^[01]{1,8}$/.test(p)) && dotted.some((p) => Number(p) > 255)) radix = 2;
    else radix = 10;
    readAs = { 10: 'dotted decimal', 16: 'dotted hexadecimal', 8: 'dotted octal', 2: 'dotted binary' }[radix];
    if (radix === 10 && dotted.some((p) => /^0\d/.test(p))) {
      warning =
        'Some parts have leading zeros. Read here as decimal, but ping, inet_aton and web browsers read 010 as octal (8). Set “Read as” to Octal to see that reading.';
    }
    const v = parseDottedParts(dotted, radix);
    if (typeof v === 'string') return v;
    return { version: 4, value: v, readAs, warning, zone };
  }

  // A single number.
  const one = compact.toLowerCase();
  const pick = (): [string, number] | string => {
    if (mode === 'hex') return [one.replace(/^0x/, ''), 16];
    if (mode === 'octal') return [one.replace(/^0o/, ''), 8];
    if (mode === 'binary') return [one.replace(/^0b/, ''), 2];
    if (mode === 'int') return [one, 10];
    if (mode === 'dotted') return 'Dotted decimal mode expects four numbers separated by dots.';
    if (/^0x/.test(one)) return [one.slice(2), 16];
    if (/^0b/.test(one)) return [one.slice(2), 2];
    if (/^0o/.test(one)) return [one.slice(2), 8];
    if (/^[01]{32}$/.test(one)) return [one, 2];
    if (/^0[0-7]+$/.test(one)) return [one.slice(1), 8];
    if (/^\d+$/.test(one)) return [one, 10];
    if (/^[0-9a-f]+$/.test(one)) return [one, 16];
    return `“${s.slice(0, 40)}” is not an IP address in any supported format.`;
  };
  const p = pick();
  if (typeof p === 'string') return p;
  const [digits, radix] = p;
  const valid = { 16: /^[0-9a-f]+$/, 10: /^\d+$/, 8: /^[0-7]+$/, 2: /^[01]+$/ }[radix as 16 | 10 | 8 | 2];
  const name = { 16: 'hexadecimal', 10: 'decimal integer', 8: 'octal', 2: 'binary' }[radix as 16 | 10 | 8 | 2];
  if (!digits || !valid.test(digits)) return `“${s.slice(0, 40)}” is not a valid ${name} number.`;
  if (digits.length > 130) return 'That number is far too long to be an IP address.';
  const prefix = { 16: '0x', 10: '', 8: '0o', 2: '0b' }[radix as 16 | 10 | 8 | 2];
  const v = BigInt(radix === 10 ? digits : `${prefix}${digits}`);
  let readAs = name;
  let warning = '';
  if (mode === 'auto' && radix === 8 && !/^0o/.test(one)) {
    warning = 'Read as octal because of the leading 0. Set “Read as” to Integer to read it as decimal.';
  }
  if (mode === 'auto' && radix === 16 && !/^0x/.test(one)) readAs = 'hexadecimal (it contains a to f)';
  const out = intToAddress(v, readAs);
  if (typeof out === 'string') return out;
  out.warning = warning;
  return out;
}

// ------------------------------------------------------------- Formatting

export function v4Octets(v: bigint): number[] {
  return [24n, 16n, 8n, 0n].map((s) => Number((v >> s) & 255n));
}

export function v6Groups(v: bigint): number[] {
  return Array.from({ length: 8 }, (_, i) => Number((v >> BigInt((7 - i) * 16)) & 0xffffn));
}

/** RFC 5952 text form: lowercase, no leading zeros, longest zero run as "::". */
export function compressV6(v: bigint): string {
  const g = v6Groups(v);
  if (v >> 32n === 0xffffn) return `::ffff:${v4Octets(v & MAX32).join('.')}`;
  let best = -1;
  let bestLen = 1;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen) {
      best = i;
      bestLen = j - i;
    }
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(':');
  return `${hex.slice(0, best).join(':')}::${hex.slice(best + bestLen).join(':')}`;
}

export function expandV6(v: bigint): string {
  return v6Groups(v)
    .map((x) => x.toString(16).padStart(4, '0'))
    .join(':');
}

const rfcLink = (n: number) => `https://www.rfc-editor.org/rfc/rfc${n}`;

export interface Row {
  id: string;
  label: string;
  value: string;
}

export interface Analysis {
  error: string;
  note: string;
  warning: string;
  version: string;
  range: string;
  rangeRfc: number;
  scope: string;
  global: string;
  rows: Row[];
  embedded: string;
}

const EMPTY: Analysis = {
  error: '',
  note: '',
  warning: '',
  version: '–',
  range: '–',
  rangeRfc: 0,
  scope: '–',
  global: '–',
  rows: [],
  embedded: '',
};

function v4Class(first: number): string {
  if (first < 128) return 'A';
  if (first < 192) return 'B';
  if (first < 224) return 'C';
  if (first < 240) return 'D (multicast)';
  return 'E (reserved)';
}

export function analyse(raw: string, mode: Mode): Analysis {
  const p = parseAddress(raw, mode);
  if (p === null) return { ...EMPTY };
  if (typeof p === 'string') return { ...EMPTY, error: p };
  const a: Analysis = { ...EMPTY, warning: p.warning };
  a.note = `Read as ${p.readAs}.${p.zone ? ` The zone index %${p.zone} is ignored; it only names a local network interface.` : ''}`;

  if (p.version === 4) {
    const o = v4Octets(p.value);
    const r = classify(p.value, 32);
    a.version = 'IPv4';
    a.range = r ? r.name : 'Public (globally routable)';
    a.rangeRfc = r ? r.rfc : 0;
    a.scope = `Class ${v4Class(o[0]!)}`;
    a.global = r ? (r.global ? 'Yes' : 'No') : 'Yes';
    const hex8 = p.value.toString(16).toUpperCase().padStart(8, '0');
    a.rows = [
      { id: 'ipc-dotted', label: 'Dotted decimal', value: o.join('.') },
      { id: 'ipc-int', label: 'Decimal integer', value: p.value.toString() },
      { id: 'ipc-hex', label: 'Hexadecimal', value: `0x${hex8}` },
      { id: 'ipc-dhex', label: 'Dotted hex', value: o.map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join('.') },
      { id: 'ipc-oct', label: 'Octal', value: `0${p.value.toString(8)}` },
      { id: 'ipc-doct', label: 'Dotted octal', value: o.map((x) => `0${x.toString(8).padStart(3, '0')}`).join('.') },
      { id: 'ipc-bin', label: 'Binary', value: o.map((x) => x.toString(2).padStart(8, '0')).join('.') },
      { id: 'ipc-mapped', label: 'IPv4-mapped IPv6', value: `::ffff:${o.join('.')}` },
      { id: 'ipc-mapped-hex', label: 'IPv4-mapped, all hex', value: `::ffff:${hex8.slice(0, 4).replace(/^0+(?=.)/, '').toLowerCase()}:${hex8.slice(4).replace(/^0+(?=.)/, '').toLowerCase()}` },
      { id: 'ipc-rdns', label: 'Reverse DNS name', value: `${[...o].reverse().join('.')}.in-addr.arpa` },
    ];
    return a;
  }

  const r = classify(p.value, 128);
  a.version = 'IPv6';
  a.range = r ? r.name : 'Reserved by the IETF';
  a.rangeRfc = r ? r.rfc : 4291;
  a.global = r?.global ? 'Yes' : 'No';
  const first = v6Groups(p.value)[0]!;
  a.scope = first >> 8 === 0xff ? 'Multicast' : 'Unicast';
  const hex32 = p.value.toString(16).padStart(32, '0');
  a.rows = [
    { id: 'ipc-v6-short', label: 'Compressed (RFC 5952)', value: compressV6(p.value) },
    { id: 'ipc-v6-full', label: 'Expanded', value: expandV6(p.value) },
    { id: 'ipc-v6-int', label: 'Decimal integer', value: p.value.toString() },
    { id: 'ipc-v6-hex', label: 'Hexadecimal', value: `0x${hex32}` },
    {
      id: 'ipc-v6-bin',
      label: 'Binary',
      value: v6Groups(p.value)
        .map((g) => g.toString(2).padStart(16, '0'))
        .join(':'),
    },
    { id: 'ipc-v6-rdns', label: 'Reverse DNS name', value: `${[...hex32].reverse().join('.')}.ip6.arpa` },
  ];
  // IPv4 carried inside the IPv6 address.
  let embedded: bigint | null = null;
  let how = '';
  if (p.value >> 32n === 0xffffn) {
    embedded = p.value & MAX32;
    how = 'mapped into the last 32 bits';
  } else if (p.value >> 32n === v6base('64:ff9b::') >> 32n) {
    embedded = p.value & MAX32;
    how = 'carried in the last 32 bits by NAT64';
  } else if (p.value >> 112n === 0x2002n) {
    embedded = (p.value >> 80n) & MAX32;
    how = 'carried in bits 17 to 48 by 6to4';
  }
  if (embedded !== null) {
    const o = v4Octets(embedded);
    a.embedded = `${o.join('.')} (${how})`;
    a.rows.push({ id: 'ipc-v6-v4', label: 'Embedded IPv4', value: o.join('.') });
  }
  return a;
}

export function rangeHtml(a: Analysis): string {
  if (!a.rangeRfc) return a.range;
  return `${a.range} <a href="${rfcLink(a.rangeRfc)}" rel="noopener">RFC ${a.rangeRfc}</a>`;
}

/** All row ids, so Ui.astro can render a fixed list that the client shows and hides. */
export const ROW_IDS = [
  ['ipc-dotted', 'Dotted decimal'],
  ['ipc-int', 'Decimal integer'],
  ['ipc-hex', 'Hexadecimal'],
  ['ipc-dhex', 'Dotted hex'],
  ['ipc-oct', 'Octal'],
  ['ipc-doct', 'Dotted octal'],
  ['ipc-bin', 'Binary'],
  ['ipc-mapped', 'IPv4-mapped IPv6'],
  ['ipc-mapped-hex', 'IPv4-mapped, all hex'],
  ['ipc-rdns', 'Reverse DNS name'],
  ['ipc-v6-short', 'Compressed (RFC 5952)'],
  ['ipc-v6-full', 'Expanded'],
  ['ipc-v6-int', 'Decimal integer'],
  ['ipc-v6-hex', 'Hexadecimal'],
  ['ipc-v6-bin', 'Binary'],
  ['ipc-v6-rdns', 'Reverse DNS name'],
  ['ipc-v6-v4', 'Embedded IPv4'],
] as const;

// ------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="ip-address-converter"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLInputElement>('#ipc-input', root)!;
  const mode = $<HTMLSelectElement>('#ipc-mode', root)!;
  const error = $('#ipc-error', root)!;
  const note = $('#ipc-note', root)!;
  const warning = $('#ipc-warning', root)!;
  const version = $('#ipc-version', root)!;
  const range = $('#ipc-range', root)!;
  const scope = $('#ipc-scope', root)!;
  const global = $('#ipc-global', root)!;
  const list = $('#ipc-rows', root)!;

  function render(): void {
    const a = analyse(input.value, mode.value as Mode);
    error.textContent = a.error;
    input.setAttribute('aria-invalid', a.error ? 'true' : 'false');
    note.textContent = a.note;
    warning.textContent = a.warning;
    version.textContent = a.version;
    range.innerHTML = rangeHtml(a);
    scope.textContent = a.scope;
    global.textContent = a.global;
    const values = new Map(a.rows.map((r) => [r.id, r.value]));
    for (const [id] of ROW_IDS) {
      const li = $(`#${id}-row`, list)!;
      const v = values.get(id);
      li.hidden = v === undefined;
      $(`#${id}`, list)!.textContent = v ?? '';
    }
    list.hidden = a.rows.length === 0;
  }

  input.addEventListener('input', render);
  mode.addEventListener('change', render);
  $$<HTMLButtonElement>('[data-ipc-example]', root).forEach((b) =>
    b.addEventListener('click', () => {
      input.value = b.dataset.ipcExample ?? '';
      mode.value = 'auto';
      render();
    }),
  );
  render();
}
