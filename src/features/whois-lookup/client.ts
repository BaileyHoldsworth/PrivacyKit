import { $, $$ } from '../../lib/dom';

/* ------------------------------------------------------------------ *
 * Types
 * ------------------------------------------------------------------ */

type Query =
  | { kind: 'domain'; name: string; labels: string[]; tld: string; converted: boolean }
  | { kind: 'ip'; version: 4 | 6; addr: string; prefix: number | null; value: bigint }
  | { kind: 'asn'; num: number };

type BootstrapFile = 'dns' | 'ipv4' | 'ipv6' | 'asn';

interface Bootstrap {
  publication?: string;
  services: [string[], string[]][];
}

interface RdapEvent {
  eventAction?: string;
  eventDate?: string;
}

interface RdapLink {
  rel?: string;
  href?: string;
  type?: string;
}

interface RdapRemark {
  title?: string;
  type?: string;
  description?: string[];
}

interface RdapEntity {
  handle?: string;
  roles?: string[];
  vcardArray?: [string, unknown[]];
  entities?: RdapEntity[];
  publicIds?: { type?: string; identifier?: string }[];
  remarks?: RdapRemark[];
  links?: RdapLink[];
}

interface RdapObject {
  objectClassName?: string;
  handle?: string;
  ldhName?: string;
  unicodeName?: string;
  name?: string;
  type?: string;
  country?: string;
  status?: string[];
  events?: RdapEvent[];
  entities?: RdapEntity[];
  nameservers?: { ldhName?: string; unicodeName?: string; ipAddresses?: { v4?: string[]; v6?: string[] } }[];
  secureDNS?: {
    delegationSigned?: boolean;
    zoneSigned?: boolean;
    dsData?: { keyTag?: number; algorithm?: number; digestType?: number }[];
    keyData?: { flags?: number; algorithm?: number }[];
  };
  links?: RdapLink[];
  remarks?: RdapRemark[];
  redacted?: { name?: { type?: string; description?: string }; method?: string }[];
  startAddress?: string;
  endAddress?: string;
  ipVersion?: string;
  parentHandle?: string;
  cidr0_cidrs?: { v4prefix?: string; v6prefix?: string; length?: number }[];
  startAutnum?: number;
  endAutnum?: number;
  auData_eligibility?: { name?: string; value?: string }[];
  auData_statusReasons?: { auData_status?: string; auData_statusReason?: string[] }[];
  errorCode?: number;
  title?: string;
}

interface Contact {
  roles: string[];
  handle?: string;
  name?: string;
  org?: string;
  kind?: string;
  emails: string[];
  phones: string[];
  address?: string;
  redactedFields: number;
  objectRedacted: boolean;
}

/* ------------------------------------------------------------------ *
 * Constants
 * ------------------------------------------------------------------ */

const IANA_BASE = 'https://data.iana.org/rdap/';
const TIMEOUT_MS = 15_000;
const DAY_MS = 86_400_000;

/** Friendly names for the RDAP hosts people meet most often. */
const REGISTRY_NAMES: Record<string, string> = {
  'rdap.verisign.com': 'Verisign',
  'rdap.cctld.au': 'auDA (.au registry)',
  'rdap.nominet.uk': 'Nominet',
  'pubapi.registry.google': 'Google Registry',
  'rdap.publicinterestregistry.org': 'Public Interest Registry',
  'rdap.identitydigital.services': 'Identity Digital',
  'rdap.centralnic.com': 'CentralNic',
  'rdap.nic.fr': 'AFNIC',
  'rdap.sidn.nl': 'SIDN',
  'rdap.registro.br': 'Registro.br',
  'rdap.ca.fury.ca': 'CIRA',
  'rdap.norid.no': 'Norid',
  'rdap.dns.pl': 'NASK',
  'rdap.arin.net': 'ARIN',
  'rdap.apnic.net': 'APNIC',
  'rdap.db.ripe.net': 'RIPE NCC',
  'rdap.lacnic.net': 'LACNIC',
  'rdap.afrinic.net': 'AFRINIC',
};

/** Each regional internet registry's own web lookup page. */
const RIR_LOOKUP: Record<string, string> = {
  'rdap.arin.net': 'https://search.arin.net/',
  'rdap.apnic.net': 'https://wq.apnic.net/',
  'rdap.db.ripe.net': 'https://apps.db.ripe.net/db-web-ui/query',
  'rdap.lacnic.net': 'https://query.milacnic.lacnic.net/',
  'rdap.afrinic.net': 'https://afrinic.net/whois',
};

/**
 * Plain-English meanings for EPP status codes (RFC 5731) and the RDAP
 * values they map to (RFC 8056). Keys are the status with everything but
 * letters stripped and lowercased, so "client transfer prohibited" and
 * "clientTransferProhibited" both land on the same entry.
 */
const STATUS_INFO: Record<string, { code: string; text: string }> = {
  ok: { code: 'ok', text: 'The normal state: no locks, holds or pending operations are set.' },
  active: { code: 'ok', text: 'The normal state: no locks, holds or pending operations are set.' },
  clienttransferprohibited: {
    code: 'clientTransferProhibited',
    text: 'The registrar has locked the domain so it cannot be moved to another registrar. This is the standard anti-hijacking lock; the owner lifts it in their registrar account before a transfer.',
  },
  servertransferprohibited: {
    code: 'serverTransferProhibited',
    text: 'The registry itself blocks transfers to another registrar. Usual reasons are a paid registry lock on a valuable name, a legal dispute, or a policy hold.',
  },
  clientupdateprohibited: {
    code: 'clientUpdateProhibited',
    text: 'The registrar has locked the record, so contacts and nameservers cannot be changed until the lock comes off.',
  },
  serverupdateprohibited: {
    code: 'serverUpdateProhibited',
    text: 'The registry has locked the record against changes to contacts and nameservers, typically as part of a registry lock service.',
  },
  clientdeleteprohibited: {
    code: 'clientDeleteProhibited',
    text: 'The registrar will refuse any request to delete the domain, which guards against accidental or malicious deletion.',
  },
  serverdeleteprohibited: {
    code: 'serverDeleteProhibited',
    text: 'The registry will refuse to delete the domain. Common on locked high-value names and while a dispute is open.',
  },
  clientrenewprohibited: {
    code: 'clientRenewProhibited',
    text: 'The registrar will not renew the domain, sometimes because of non-payment or a dispute.',
  },
  serverrenewprohibited: {
    code: 'serverRenewProhibited',
    text: 'The registry will not accept a renewal at the moment. On .au names this usually just means the renewal window has not opened yet.',
  },
  clienthold: {
    code: 'clientHold',
    text: 'The registrar has withdrawn the domain from DNS, so it does not resolve. Usually unpaid fees, failed contact verification or an abuse complaint.',
  },
  serverhold: {
    code: 'serverHold',
    text: 'The registry has withdrawn the domain from DNS, so it does not resolve. Typically a legal or policy action.',
  },
  inactive: {
    code: 'inactive',
    text: 'No nameservers are delegated, so the domain does not resolve anywhere.',
  },
  pendingcreate: { code: 'pendingCreate', text: 'A registration has been requested and is not yet complete.' },
  pendingdelete: {
    code: 'pendingDelete',
    text: 'The domain is queued for deletion and will be released, usually within five days, after which anyone can register it.',
  },
  pendingrenew: { code: 'pendingRenew', text: 'A renewal request is being processed.' },
  pendingrestore: {
    code: 'pendingRestore',
    text: 'A restore out of the redemption period has been requested and the registry is waiting for the registrar to complete it.',
  },
  pendingtransfer: {
    code: 'pendingTransfer',
    text: 'A move to another registrar is under way. The current registrar has five days to approve or reject it before it goes through automatically.',
  },
  pendingupdate: { code: 'pendingUpdate', text: 'A change to the record has been requested and is being processed.' },
  redemptionperiod: {
    code: 'redemptionPeriod',
    text: 'The domain has been deleted and sits in a 30-day redemption period. Only the previous registrant, through their registrar, can restore it, usually for an extra fee.',
  },
  renewperiod: {
    code: 'renewPeriod',
    text: 'Recently renewed. During this short grace period (usually five days) the registrar can cancel the renewal for a refund.',
  },
  autorenewperiod: {
    code: 'autoRenewPeriod',
    text: 'The registry renewed the domain automatically when it reached its expiry date. For up to 45 days the registrar can still delete it for a refund, so a lapsed name can look renewed here.',
  },
  addperiod: {
    code: 'addPeriod',
    text: 'Newly registered. For the first five days the registrar can delete it for a refund.',
  },
  transferperiod: {
    code: 'transferPeriod',
    text: 'Recently moved to a new registrar, which can delete it for a refund during the next five days.',
  },
  locked: { code: 'locked', text: 'Locked by the registry or registrar against changes.' },
  transferprohibited: { code: 'transfer prohibited', text: 'Transfers to another registrar are blocked.' },
  updateprohibited: { code: 'update prohibited', text: 'Changes to the record are blocked.' },
  deleteprohibited: { code: 'delete prohibited', text: 'Deletion is blocked.' },
  renewprohibited: { code: 'renew prohibited', text: 'Renewal is blocked for now.' },
  validated: { code: 'validated', text: 'The registry or registrar has validated the contact data.' },
  associated: { code: 'associated', text: 'Linked to another object, for example a nameserver in use by a domain.' },
  proxy: { code: 'proxy', text: 'The contact belongs to a privacy or proxy service rather than the real registrant.' },
  private: { code: 'private', text: 'The registry marks this object as private, so some details are withheld.' },
  obscured: { code: 'obscured', text: 'Some fields have been obscured by the registry.' },
  removed: { code: 'removed', text: 'Some data has been removed from this response.' },
  reserved: { code: 'reserved', text: 'Reserved by the registry; it cannot be registered or used normally.' },
  administrative: { code: 'administrative', text: 'Held by the registry for administrative purposes.' },
};

const DNSSEC_ALGORITHMS: Record<number, string> = {
  5: 'RSA/SHA-1',
  7: 'RSA/SHA-1 (NSEC3)',
  8: 'RSA/SHA-256',
  10: 'RSA/SHA-512',
  13: 'ECDSA P-256/SHA-256',
  14: 'ECDSA P-384/SHA-384',
  15: 'Ed25519',
  16: 'Ed448',
};

const DIGEST_TYPES: Record<number, string> = { 1: 'SHA-1', 2: 'SHA-256', 4: 'SHA-384' };

const REDACTION_RE =
  /redact|privacy|not disclosed|non-public|withheld|data protected|statutory masking|gdpr|please query the rdds/i;

/** Address space no registry records for anyone, checked before any request. */
const SPECIAL_V4: [string, number, string][] = [
  ['0.0.0.0', 8, 'part of 0.0.0.0/8, the "this network" block, which is never assigned'],
  ['10.0.0.0', 8, 'a private address (10.0.0.0/8, RFC 1918) that every organisation may reuse internally'],
  ['100.64.0.0', 10, 'shared carrier-grade NAT space (100.64.0.0/10, RFC 6598) used inside ISP networks'],
  ['127.0.0.0', 8, 'a loopback address (127.0.0.0/8) that always means "this device"'],
  ['169.254.0.0', 16, 'a link-local address (169.254.0.0/16) a device gives itself when DHCP fails'],
  ['172.16.0.0', 12, 'a private address (172.16.0.0/12, RFC 1918) that every organisation may reuse internally'],
  ['192.0.0.0', 24, 'in 192.0.0.0/24, reserved for IETF protocol assignments'],
  ['192.0.2.0', 24, 'documentation space (192.0.2.0/24, TEST-NET-1) reserved for examples'],
  ['192.168.0.0', 16, 'a private address (192.168.0.0/16, RFC 1918) used by most home routers'],
  ['198.18.0.0', 15, 'benchmarking space (198.18.0.0/15) reserved for network testing'],
  ['198.51.100.0', 24, 'documentation space (198.51.100.0/24, TEST-NET-2) reserved for examples'],
  ['203.0.113.0', 24, 'documentation space (203.0.113.0/24, TEST-NET-3) reserved for examples'],
  ['224.0.0.0', 4, 'a multicast address (224.0.0.0/4), which identifies a group, not a host'],
  ['240.0.0.0', 4, 'in 240.0.0.0/4, reserved and unusable on the public internet'],
];

const SPECIAL_V6: [string, number, string][] = [
  ['::', 128, 'the unspecified address (::)'],
  ['::1', 128, 'the IPv6 loopback address (::1), meaning "this device"'],
  ['::ffff:0:0', 96, 'an IPv4-mapped address; look up the IPv4 address in its last 32 bits instead'],
  ['2001:db8::', 32, 'documentation space (2001:db8::/32) reserved for examples'],
  ['fc00::', 7, 'a unique local address (fc00::/7), the IPv6 equivalent of private space'],
  ['fe80::', 10, 'a link-local address (fe80::/10) that only exists on the local network segment'],
  ['ff00::', 8, 'a multicast address (ff00::/8), which identifies a group, not a host'],
];

/* ------------------------------------------------------------------ *
 * Input parsing
 * ------------------------------------------------------------------ */

function parseIPv4(s: string): bigint | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  let v = 0n;
  for (let i = 1; i <= 4; i++) {
    const part = m[i]!;
    if (part.length > 1 && part.startsWith('0')) return null; // ambiguous octal-looking octet
    const o = Number(part);
    if (o > 255) return null;
    v = (v << 8n) | BigInt(o);
  }
  return v;
}

function parseIPv6(input: string): bigint | null {
  let s = input.toLowerCase();
  const v4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (v4) {
    const n = parseIPv4(v4[1]!);
    if (n === null) return null;
    s = `${s.slice(0, -v4[1]!.length)}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
  const groups = [...head, ...new Array<string>(halves.length === 2 ? fill : 0).fill('0'), ...tail];
  let v = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    v = (v << 16n) | BigInt(parseInt(g, 16));
  }
  return v;
}

function inPrefix(value: bigint, bits: number, base: bigint, len: number): boolean {
  const shift = BigInt(bits - len);
  return value >> shift === base >> shift;
}

function specialRange(version: 4 | 6, value: bigint): string | null {
  const table = version === 4 ? SPECIAL_V4 : SPECIAL_V6;
  const bits = version === 4 ? 32 : 128;
  for (const [base, len, why] of table) {
    const b = version === 4 ? parseIPv4(base) : parseIPv6(base);
    if (b !== null && inPrefix(value, bits, b, len)) return why;
  }
  return null;
}

function specialAsn(n: number): string | null {
  if (n === 0) return 'AS0 is reserved and never assigned to a network.';
  if (n === 23456) return 'AS23456 is AS_TRANS, a placeholder older routers see in place of a 4-byte AS number.';
  if ((n >= 64496 && n <= 64511) || (n >= 65536 && n <= 65551)) {
    return `AS${n} is reserved for documentation and examples, so no registry records it.`;
  }
  if ((n >= 64512 && n <= 65534) || (n >= 4200000000 && n <= 4294967294)) {
    return `AS${n} is a private AS number. Networks use these internally, much like private IP addresses, so no registry records an owner.`;
  }
  if (n === 65535 || n === 4294967295) return `AS${n} is reserved and never assigned.`;
  return null;
}

type Parsed = { query: Query } | { error: string };

/**
 * Turn whatever was typed or pasted into one of three query kinds. URLs lose
 * their scheme, path and a leading "www."; the URL parser lowercases the host
 * and converts internationalised names to punycode.
 */
function parseQuery(raw: string): Parsed {
  const s = raw.trim();
  if (!s) return { error: 'Enter a domain name, IP address or AS number, e.g. example.com, 1.1.1.1 or AS13335.' };

  const asn = /^(?:as|asn)?\s*(\d+)$/i.exec(s);
  if (asn) {
    const num = Number(asn[1]);
    if (!Number.isSafeInteger(num) || num > 4294967295) {
      return { error: 'AS numbers run from 0 to 4294967295.' };
    }
    return { query: { kind: 'asn', num } };
  }

  // A bare IPv6 address, optionally bracketed and with a prefix length.
  const v6 = /^\[?([0-9a-f:.]+)\]?(?:\/(\d{1,3}))?$/i.exec(s);
  if (v6 && v6[1]!.includes(':')) return ipQuery(6, v6[1]!, v6[2]);

  const v4 = /^(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?$/.exec(s);
  if (v4) return ipQuery(4, v4[1]!, v4[2]);

  let host: string;
  try {
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s);
    host = new URL(hasScheme ? s : `http://${s}`).hostname;
  } catch {
    return { error: 'That is not a valid domain name, IP address or AS number.' };
  }

  if (host.startsWith('[')) return ipQuery(6, host.slice(1, -1), undefined);
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return ipQuery(4, host, undefined);

  host = host.replace(/\.$/, '');
  if (host.startsWith('www.') && host.split('.').length > 2) host = host.slice(4);
  if (host.length > 253) return { error: 'Domain names are limited to 253 characters.' };

  const labels = host.split('.');
  if (labels.length < 2) {
    return { error: `Add the top-level domain: "${host}" on its own is not a registrable name. Try ${host}.com or ${host}.com.au.` };
  }
  for (const label of labels) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) {
      return { error: `"${label}" is not a valid label. Domain labels use letters, digits and hyphens, 1 to 63 characters, with no hyphen at either end.` };
    }
  }
  const tld = labels[labels.length - 1]!;
  if (/^\d+$/.test(tld)) return { error: 'That looks like a partial IP address. Enter all four parts, e.g. 1.1.1.1.' };

  return {
    query: { kind: 'domain', name: host, labels, tld, converted: host.includes('xn--') && /[^\x00-\x7f]/.test(s) },
  };
}

function ipQuery(version: 4 | 6, addrRaw: string, prefixRaw: string | undefined): Parsed {
  let addr = addrRaw;
  let value: bigint | null;
  if (version === 4) {
    value = parseIPv4(addr);
    if (value === null) return { error: 'That IPv4 address is not valid. Each of the four parts must be 0 to 255, without leading zeros.' };
  } else {
    try {
      addr = new URL(`http://[${addrRaw}]`).hostname.slice(1, -1);
    } catch {
      return { error: 'That IPv6 address is not valid.' };
    }
    value = parseIPv6(addr);
    if (value === null) return { error: 'That IPv6 address is not valid.' };
  }
  let prefix: number | null = null;
  if (prefixRaw !== undefined) {
    prefix = Number(prefixRaw);
    const max = version === 4 ? 32 : 128;
    if (prefix > max) return { error: `An IPv${version} prefix length must be between 0 and ${max}.` };
  }
  const why = specialRange(version, value);
  if (why) {
    return { error: `${addr} is ${why}. It is not registered to anyone, so there is nothing to look up and nothing was sent.` };
  }
  return { query: { kind: 'ip', version, addr, prefix, value } };
}

function queryLabel(q: Query): string {
  if (q.kind === 'domain') return q.name;
  if (q.kind === 'asn') return `AS${q.num}`;
  return q.prefix === null ? q.addr : `${q.addr}/${q.prefix}`;
}

/* ------------------------------------------------------------------ *
 * IANA bootstrap (RFC 9224), cached in memory for the life of the page
 * ------------------------------------------------------------------ */

const bootstrapCache = new Map<BootstrapFile, Promise<Bootstrap>>();

function loadBootstrap(file: BootstrapFile): Promise<Bootstrap> {
  const cached = bootstrapCache.get(file);
  if (cached) return cached;
  const p = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${IANA_BASE}${file}.json`, {
        signal: ctrl.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as Bootstrap;
      if (!Array.isArray(json.services)) throw new Error('Malformed bootstrap file');
      return json;
    } finally {
      clearTimeout(timer);
    }
  })();
  bootstrapCache.set(file, p);
  // A failed download must not poison later attempts.
  p.catch(() => bootstrapCache.delete(file));
  return p;
}

/** Pick a usable base URL: HTTPS only (a secure page cannot fetch plain HTTP). */
function pickBase(urls: string[]): { https: string | null; any: string | null } {
  const https = urls.find((u) => u.startsWith('https://')) ?? null;
  const norm = (u: string | null) => (u === null ? null : u.endsWith('/') ? u : `${u}/`);
  return { https: norm(https), any: norm(urls[0] ?? null) };
}

function bootstrapFileFor(q: Query): BootstrapFile {
  if (q.kind === 'domain') return 'dns';
  if (q.kind === 'asn') return 'asn';
  return q.version === 4 ? 'ipv4' : 'ipv6';
}

function matchBootstrap(q: Query, bs: Bootstrap): string[] | null {
  if (q.kind === 'domain') {
    // Longest matching suffix wins (entries may in principle span labels).
    const index = new Map<string, string[]>();
    for (const [keys, urls] of bs.services) for (const k of keys) index.set(k.toLowerCase(), urls);
    for (let i = 0; i < q.labels.length; i++) {
      const hit = index.get(q.labels.slice(i).join('.'));
      if (hit) return hit;
    }
    return null;
  }
  if (q.kind === 'asn') {
    for (const [ranges, urls] of bs.services) {
      for (const r of ranges) {
        const [a, b] = r.split('-').map(Number);
        if (a === undefined || Number.isNaN(a)) continue;
        const end = b === undefined || Number.isNaN(b) ? a : b;
        if (q.num >= a && q.num <= end) return urls;
      }
    }
    return null;
  }
  const bits = q.version === 4 ? 32 : 128;
  let best: { len: number; urls: string[] } | null = null;
  for (const [prefixes, urls] of bs.services) {
    for (const p of prefixes) {
      const [base, lenRaw] = p.split('/');
      const len = Number(lenRaw);
      const b = q.version === 4 ? parseIPv4(base ?? '') : parseIPv6(base ?? '');
      if (b === null || Number.isNaN(len)) continue;
      if (inPrefix(q.value, bits, b, len) && (!best || len > best.len)) best = { len, urls };
    }
  }
  return best?.urls ?? null;
}

function rdapPath(q: Query): string {
  if (q.kind === 'domain') return `domain/${q.name}`;
  if (q.kind === 'asn') return `autnum/${q.num}`;
  return q.prefix === null ? `ip/${q.addr}` : `ip/${q.addr}/${q.prefix}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function registryName(host: string): string {
  return REGISTRY_NAMES[host] ?? host;
}

/* ------------------------------------------------------------------ *
 * RDAP response helpers
 * ------------------------------------------------------------------ */

function eventDate(obj: RdapObject, action: string): Date | null {
  const ev = obj.events?.find((e) => e.eventAction?.toLowerCase() === action);
  if (!ev?.eventDate) return null;
  const d = new Date(ev.eventDate);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Whole calendar days from today to the date, both taken in UTC. */
function calendarDaysUntil(d: Date, now: number): number {
  const n = new Date(now);
  const a = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  const b = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.round((b - a) / DAY_MS);
}

function ago(d: Date, now: number): string {
  const days = Math.floor((now - d.getTime()) / DAY_MS);
  if (days < 0) return 'in the future';
  if (days === 0) return 'today';
  if (days < 60) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `${months} months ago`;
  return `${Math.floor(days / 365.25)} years ago`;
}

function statusKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '');
}

function vcardValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.flat().filter((x) => typeof x === 'string' && x !== '').join(', ');
  return '';
}

function isRedactedValue(v: string): boolean {
  return v.trim() === '' || REDACTION_RE.test(v);
}

function parseContact(e: RdapEntity, extraRoles: string[] = []): Contact {
  const c: Contact = {
    roles: [...(e.roles ?? []), ...extraRoles],
    handle: e.handle,
    emails: [],
    phones: [],
    redactedFields: 0,
    objectRedacted: (e.remarks ?? []).some((r) => REDACTION_RE.test(`${r.title ?? ''} ${r.type ?? ''}`)),
  };
  const props = Array.isArray(e.vcardArray?.[1]) ? (e.vcardArray![1] as unknown[]) : [];
  for (const p of props) {
    if (!Array.isArray(p) || typeof p[0] !== 'string') continue;
    const [key, params, , value] = p as [string, Record<string, unknown>, string, unknown];
    if (key === 'version') continue;
    let text = vcardValue(value);
    if (key === 'adr') {
      const label = typeof params?.label === 'string' ? params.label : '';
      text = (label || text).replace(/\s*\n\s*/g, ', ');
      const cc = typeof params?.cc === 'string' ? params.cc : '';
      if (cc && !text.includes(cc)) text = text ? `${text} (${cc})` : cc;
    }
    if (key === 'tel') text = text.replace(/^tel:/i, '');
    if (key === 'email') text = text.replace(/^mailto:/i, '');
    if (['fn', 'org', 'email', 'tel', 'adr'].includes(key)) {
      if (isRedactedValue(text)) {
        c.redactedFields++;
        continue;
      }
    }
    if (key === 'fn') c.name = text;
    else if (key === 'org') c.org = text;
    else if (key === 'kind') c.kind = text;
    else if (key === 'email' && !c.emails.includes(text)) c.emails.push(text);
    else if (key === 'tel' && !c.phones.includes(text)) c.phones.push(text);
    else if (key === 'adr') c.address = text;
  }
  return c;
}

/** Flatten nested entities, merging duplicates that share a handle. */
function flattenContacts(entities: RdapEntity[] | undefined, skipRoles: string[] = []): Contact[] {
  const out: Contact[] = [];
  const byHandle = new Map<string, Contact>();
  const walk = (list: RdapEntity[] | undefined) => {
    for (const e of list ?? []) {
      const roles = e.roles ?? [];
      if (!roles.some((r) => skipRoles.includes(r))) {
        const c = parseContact(e);
        const existing = c.handle ? byHandle.get(c.handle) : undefined;
        if (existing) {
          for (const r of c.roles) if (!existing.roles.includes(r)) existing.roles.push(r);
        } else {
          out.push(c);
          if (c.handle) byHandle.set(c.handle, c);
        }
      }
      walk(e.entities);
    }
  };
  walk(entities);
  return out;
}

function hasContent(c: Contact): boolean {
  return !!(c.name || c.org || c.emails.length || c.phones.length || c.address);
}

/* ------------------------------------------------------------------ *
 * DOM building
 * ------------------------------------------------------------------ */

type Child = Node | string | null | undefined | false;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c);
  }
  return node;
}

function extLink(href: string, text: string): HTMLAnchorElement {
  return h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
}

let sectionSeq = 0;

function section(title: string, ...body: Child[]): HTMLElement {
  const id = `who-sec-${++sectionSeq}`;
  return h(
    'section',
    { class: 'pane-group', 'aria-labelledby': id },
    h('div', { class: 'pane-toolbar' }, h('span', { class: 'pane-label', id }, title)),
    ...body
  );
}

/** A two-column list: a short key on the left, the value on the right. */
function rows(items: [Child, ...Child[]][]): HTMLUListElement {
  const list = h('ul', { class: 'result-list who-rows' });
  for (const [key, ...value] of items) {
    list.append(h('li', {}, h('span', { class: 'who-k' }, key), h('span', { class: 'who-v' }, ...value)));
  }
  return list;
}

function stat(label: string, value: Child, hint?: Child, valueId?: string): HTMLElement {
  const attrs: Record<string, string> = { class: 'stat-value' };
  if (valueId) attrs.id = valueId;
  return h(
    'div',
    { class: 'stat' },
    h('div', { class: 'stat-label' }, label),
    h('div', attrs, value),
    hint ? h('div', { class: 'field-hint who-stat-hint' }, hint) : null
  );
}

function note(...children: Child[]): HTMLParagraphElement {
  return h('p', { class: 'field-hint' }, ...children);
}

function renderStatuses(obj: RdapObject): HTMLElement | null {
  const statuses = obj.status ?? [];
  if (statuses.length === 0) return null;
  const reasons = new Map<string, string>();
  for (const r of obj.auData_statusReasons ?? []) {
    if (r.auData_status && r.auData_statusReason?.length) {
      reasons.set(statusKey(r.auData_status), r.auData_statusReason.join('; '));
    }
  }
  const items: [Child, ...Child[]][] = statuses.map((s) => {
    const key = statusKey(s);
    const info = STATUS_INFO[key];
    const reason = reasons.get(key);
    return [
      h('code', {}, info?.code ?? s),
      info?.text ?? 'A registry-specific status with no standard definition. The raw value is shown on the left.',
      reason ? h('span', { class: 'who-sub' }, `Reason given by the registry: ${reason}.`) : null,
    ];
  });
  return section(`Status codes (${statuses.length})`, rows(items));
}

function renderContacts(contacts: Contact[]): HTMLElement {
  const list = h('ul', { class: 'result-list who-rows' });
  for (const c of contacts) {
    const roleText = c.roles.length ? c.roles.join(', ') : 'contact';
    const lines: Child[] = [];
    if (c.name) lines.push(h('strong', {}, c.name));
    if (c.org && c.org !== c.name) lines.push(h('span', { class: 'who-sub' }, c.org));
    for (const e of c.emails) lines.push(h('span', { class: 'who-sub' }, h('code', {}, e)));
    for (const p of c.phones) lines.push(h('span', { class: 'who-sub' }, h('code', {}, p)));
    if (c.address) lines.push(h('span', { class: 'who-sub' }, c.address));
    if (c.handle) lines.push(h('span', { class: 'who-sub who-faint' }, `Handle ${c.handle}`));
    if (c.objectRedacted || c.redactedFields > 0) {
      lines.push(
        h(
          'span',
          { class: 'who-sub' },
          h('span', { class: 'badge badge-warn' }, 'Redacted'),
          ' ',
          hasContent(c)
            ? `${c.redactedFields || 'Some'} field${c.redactedFields === 1 ? '' : 's'} withheld for privacy`
            : 'All personal details withheld for privacy'
        )
      );
    }
    if (lines.length === 0) lines.push(h('span', { class: 'who-faint' }, 'No details published'));
    list.append(h('li', {}, h('span', { class: 'who-k who-role' }, roleText), h('span', { class: 'who-v' }, ...lines)));
  }
  return list;
}

const GDPR_NOTE =
  'Personal details are hidden on purpose. Since the EU’s General Data Protection Regulation took effect in May 2018, registries and registrars have withheld registrants’ names, emails, phone numbers and street addresses from public lookups, and most apply the same redaction to every registrant wherever they live. People with a legitimate need, such as police or a trademark lawyer, can request the data from the registrar; anyone else can usually reach the owner through a contact form or relay address the registrar provides.';

function renderRedactedList(obj: RdapObject): HTMLElement | null {
  const red = obj.redacted ?? [];
  if (red.length === 0) return null;
  const methods: Record<string, string> = {
    removal: 'removed',
    emptyvalue: 'emptied',
    partialvalue: 'partly masked',
    replacementvalue: 'replaced',
  };
  const items: [Child, ...Child[]][] = red.map((r) => [
    methods[(r.method ?? 'removal').toLowerCase()] ?? r.method ?? 'withheld',
    r.name?.type ?? r.name?.description ?? 'Unnamed field',
  ]);
  return section(
    'Withheld by the registry',
    note(
      'The registry lists these fields as redacted (RFC 9537). They exist in its database but are left out of public responses.'
    ),
    rows(items)
  );
}

function renderRemarks(obj: RdapObject): HTMLElement | null {
  const remarks = (obj.remarks ?? []).filter((r) => r.description?.some((d) => d.trim() !== ''));
  if (remarks.length === 0) return null;
  const items: [Child, ...Child[]][] = remarks.map((r) => [
    r.title ?? 'Remark',
    ...r.description!.filter((d) => !/^-+$/.test(d.trim())).map((d) => h('span', { class: 'who-sub' }, d)),
  ]);
  return section('Registry remarks', rows(items));
}

function renderDnssec(obj: RdapObject): HTMLElement {
  const sd = obj.secureDNS;
  const items: [Child, ...Child[]][] = [];
  if (!sd || sd.delegationSigned === undefined) {
    items.push(['DNSSEC', h('span', { class: 'badge' }, 'Not reported'), ' The registry did not say whether the delegation is signed.']);
  } else if (sd.delegationSigned) {
    items.push([
      'DNSSEC',
      h('span', { class: 'badge badge-ok' }, 'Signed'),
      ' The registry publishes DS records, so validating resolvers can check this domain’s DNS answers.',
    ]);
    for (const ds of sd.dsData ?? []) {
      const alg = ds.algorithm !== undefined ? DNSSEC_ALGORITHMS[ds.algorithm] ?? `algorithm ${ds.algorithm}` : 'unknown algorithm';
      const dig = ds.digestType !== undefined ? DIGEST_TYPES[ds.digestType] ?? `digest type ${ds.digestType}` : 'unknown digest';
      items.push(['DS record', h('code', {}, `key tag ${ds.keyTag ?? '?'}`), ` · ${alg} · ${dig} digest`]);
    }
    for (const k of sd.keyData ?? []) {
      const alg = k.algorithm !== undefined ? DNSSEC_ALGORITHMS[k.algorithm] ?? `algorithm ${k.algorithm}` : 'unknown algorithm';
      items.push(['DNSKEY', `flags ${k.flags ?? '?'} · ${alg}`]);
    }
  } else {
    items.push([
      'DNSSEC',
      h('span', { class: 'badge' }, 'Unsigned'),
      ' No DS records at the registry, so DNS answers for this domain cannot be cryptographically validated.',
    ]);
  }
  return section('DNSSEC', rows(items));
}

function header(title: string, host: string): HTMLElement {
  return h(
    'div',
    { class: 'pane-toolbar who-head' },
    h('span', { class: 'pane-label who-title' }, title),
    h('span', { class: 'badge' }, `via ${host}`)
  );
}

function renderDomain(q: Extract<Query, { kind: 'domain' }>, obj: RdapObject, host: string, now: number): DocumentFragment {
  const frag = document.createDocumentFragment();
  const shown = obj.unicodeName && obj.unicodeName.toLowerCase() !== q.name ? `${obj.unicodeName} (${q.name})` : q.name;
  frag.append(header(shown, host));

  const regd = eventDate(obj, 'registration');
  const exp = eventDate(obj, 'expiration');
  const changed = eventDate(obj, 'last changed');
  const removed = new Set((obj.redacted ?? []).map((r) => (r.name?.type ?? '').toLowerCase()));
  const withheld = (field: string) =>
    removed.has(`registry domain ${field} date`) ? 'Withheld by the registry' : 'Not published';

  let daysValue: Child = '–';
  let daysHint: Child = exp ? null : withheld('expiration');
  if (exp) {
    const days = calendarDaysUntil(exp, now);
    if (days < 0) {
      daysValue = 'Expired';
      daysHint = h('span', { class: 'badge badge-danger' }, `${-days} day${days === -1 ? '' : 's'} ago`);
    } else if (days === 0) {
      daysValue = '0';
      daysHint = h('span', { class: 'badge badge-danger' }, 'Expires today');
    } else {
      daysValue = String(days);
      daysHint =
        days <= 30
          ? h('span', { class: 'badge badge-warn' }, 'Renew soon')
          : days <= 90
            ? h('span', { class: 'badge badge-warn' }, 'Under 90 days')
            : `about ${(days / 365.25).toFixed(1)} years`;
    }
  }

  frag.append(
    h(
      'div',
      { class: 'stat-row' },
      stat('Registered', regd ? isoDay(regd) : '–', regd ? ago(regd, now) : withheld('registration')),
      stat('Expires', exp ? isoDay(exp) : '–', exp ? `${exp.toISOString().slice(11, 16)} UTC` : withheld('expiration')),
      stat('Days until expiry', daysValue, daysHint, 'who-days'),
      stat('Last changed', changed ? isoDay(changed) : '–', changed ? ago(changed, now) : 'Not published')
    )
  );

  // Registrar and registry
  const registrarEntity = obj.entities?.find((e) => e.roles?.includes('registrar'));
  const regItems: [Child, ...Child[]][] = [];
  if (registrarEntity) {
    const r = parseContact(registrarEntity);
    const id = registrarEntity.publicIds?.find((p) => p.identifier)?.identifier;
    regItems.push(['Registrar', h('strong', { id: 'who-registrar' }, r.name ?? r.org ?? registrarEntity.handle ?? 'Unnamed'), id ? ` (ID ${id})` : '']);
    const abuse = flattenContacts(registrarEntity.entities).find((c) => c.roles.includes('abuse'));
    if (abuse && (abuse.emails.length || abuse.phones.length)) {
      regItems.push([
        'Abuse contact',
        ...abuse.emails.map((e) => h('code', {}, e)),
        abuse.emails.length && abuse.phones.length ? ' · ' : '',
        ...abuse.phones.map((p) => h('code', {}, p)),
      ]);
    }
  } else {
    regItems.push(['Registrar', h('span', { class: 'who-faint', id: 'who-registrar' }, 'Not named in the registry’s record')]);
  }
  regItems.push(['Registry', `${registryName(host)} `, h('code', {}, host)]);
  if (obj.handle) regItems.push(['Domain ID', h('code', {}, obj.handle)]);
  frag.append(section('Registration', rows(regItems)));

  const statuses = renderStatuses(obj);
  if (statuses) frag.append(statuses);

  const ns = obj.nameservers ?? [];
  frag.append(
    section(
      `Nameservers (${ns.length})`,
      ns.length
        ? h(
            'ul',
            { class: 'result-list', id: 'who-ns' },
            ...ns.map((n) => {
              const name = (n.ldhName ?? n.unicodeName ?? '').toLowerCase();
              const ips = [...(n.ipAddresses?.v4 ?? []), ...(n.ipAddresses?.v6 ?? [])];
              return h('li', {}, h('code', {}, name), ips.length ? h('span', { class: 'field-hint' }, ips.join(', ')) : null);
            })
          )
        : note('No nameservers are listed, so the domain does not currently resolve.')
    )
  );

  frag.append(renderDnssec(obj));

  // .au: auDA publishes the registrant's name and eligibility, not contacts.
  const elig = (obj.auData_eligibility ?? []).filter((e) => e.name && e.value);
  if (elig.length) {
    frag.append(
      section(
        'Registrant eligibility (.au)',
        note('auDA publishes who holds a .au licence and the basis on which they qualify, even though contact details are withheld.'),
        rows(elig.map((e) => [e.name!.replace(/^./, (c) => c.toUpperCase()), e.value!]))
      )
    );
  }

  const contacts = flattenContacts(
    obj.entities?.filter((e) => !e.roles?.includes('registrar')),
    ['registrar']
  );
  const related = (obj.links ?? []).find(
    (l) => l.rel === 'related' && l.href && /rdap/i.test(`${l.type ?? ''} ${l.href}`) && hostOf(l.href) !== host
  );
  const contactParts: Child[] = [];
  if (contacts.length) contactParts.push(renderContacts(contacts));
  const anyRedacted =
    contacts.some((c) => c.objectRedacted || c.redactedFields > 0) ||
    (obj.redacted ?? []).some((r) => /registrant|contact|name|email|phone|address/i.test(`${r.name?.type ?? ''} ${r.name?.description ?? ''}`));
  if (!contacts.some((c) => c.roles.includes('registrant'))) {
    contactParts.push(
      note(
        elig.length
          ? 'No registrant contact details are published. '
          : `${registryName(host)} publishes no registrant contact for this name. For most generic TLDs, including .com and .net, the registry keeps only the registrar’s details, and the registrant’s contact data lives with the registrar. `,
        related?.href
          ? h('span', {}, 'The registrar’s own RDAP record is at ', extLink(related.href, hostOf(related.href)), ' (opens the raw JSON in a new tab; this page does not fetch it).')
          : null
      )
    );
  }
  if (anyRedacted || contacts.length === 0) contactParts.push(note(GDPR_NOTE));
  frag.append(section('Registrant and contacts', ...contactParts));

  const red = renderRedactedList(obj);
  if (red) frag.append(red);
  const rem = renderRemarks(obj);
  if (rem) frag.append(rem);
  return frag;
}

function renderNetwork(q: Extract<Query, { kind: 'ip' }>, obj: RdapObject, host: string, now: number): DocumentFragment {
  const frag = document.createDocumentFragment();
  frag.append(header(queryLabel(q), host));

  const cidrs = (obj.cidr0_cidrs ?? [])
    .map((c) => (c.v4prefix ?? c.v6prefix ? `${c.v4prefix ?? c.v6prefix}/${c.length}` : ''))
    .filter(Boolean);
  const regd = eventDate(obj, 'registration');
  const changed = eventDate(obj, 'last changed');

  frag.append(
    h(
      'div',
      { class: 'stat-row' },
      stat('Network name', h('span', { id: 'who-netname' }, obj.name ?? '–')),
      stat('Block', cidrs[0] ?? '–', cidrs.length > 1 ? `plus ${cidrs.slice(1).join(', ')}` : null),
      stat('Country', obj.country ?? '–', obj.country ? 'as registered, not geolocated' : null),
      stat('Registered', regd ? isoDay(regd) : '–', regd ? ago(regd, now) : 'Not published')
    )
  );

  const items: [Child, ...Child[]][] = [];
  if (obj.startAddress && obj.endAddress) items.push(['Range', h('code', {}, obj.startAddress), ' to ', h('code', {}, obj.endAddress)]);
  // APNIC uses the range itself as the handle; don't print it twice.
  const handleIsRange = obj.handle?.replace(/\s/g, '') === `${obj.startAddress}-${obj.endAddress}`;
  if (obj.handle && !handleIsRange) items.push(['Handle', h('code', {}, obj.handle)]);
  if (obj.type) items.push(['Allocation type', obj.type]);
  if (obj.parentHandle) items.push(['Parent block', h('code', {}, obj.parentHandle)]);
  if (obj.status?.length) items.push(['Status', obj.status.join(', ')]);
  if (changed) items.push(['Last changed', `${isoDay(changed)} (${ago(changed, now)})`]);
  items.push(['Registry', `${registryName(host)} `, h('code', {}, host)]);
  frag.append(section('Network', rows(items)));

  const contacts = flattenContacts(obj.entities);
  frag.append(
    section(
      'Holder and contacts',
      contacts.length ? renderContacts(contacts) : note('The registry lists no contacts for this block.'),
      note('Regional internet registries publish organisation contacts for address space openly, because network operators need them to report abuse and fix routing problems.')
    )
  );
  const rem = renderRemarks(obj);
  if (rem) frag.append(rem);
  return frag;
}

function renderAutnum(q: Extract<Query, { kind: 'asn' }>, obj: RdapObject, host: string, now: number): DocumentFragment {
  const frag = document.createDocumentFragment();
  frag.append(header(queryLabel(q), host));
  const regd = eventDate(obj, 'registration');
  const changed = eventDate(obj, 'last changed');
  const holder = flattenContacts(obj.entities).find((c) => c.roles.includes('registrant'));

  frag.append(
    h(
      'div',
      { class: 'stat-row' },
      stat('AS name', h('span', { id: 'who-asname' }, obj.name ?? '–')),
      stat('Holder', holder?.name ?? holder?.org ?? '–'),
      stat('Registered', regd ? isoDay(regd) : '–', regd ? ago(regd, now) : 'Not published'),
      stat('Last changed', changed ? isoDay(changed) : '–', changed ? ago(changed, now) : 'Not published')
    )
  );

  const items: [Child, ...Child[]][] = [];
  if (obj.startAutnum !== undefined) {
    items.push([
      'Number',
      obj.endAutnum !== undefined && obj.endAutnum !== obj.startAutnum
        ? `AS${obj.startAutnum} to AS${obj.endAutnum} (a block of ${obj.endAutnum - obj.startAutnum + 1})`
        : `AS${obj.startAutnum}`,
    ]);
  }
  if (obj.handle) items.push(['Handle', h('code', {}, obj.handle)]);
  if (obj.type) items.push(['Type', obj.type]);
  if (obj.country) items.push(['Country', obj.country]);
  if (obj.status?.length) items.push(['Status', obj.status.join(', ')]);
  items.push(['Registry', `${registryName(host)} `, h('code', {}, host)]);
  frag.append(section('Autonomous system', rows(items)));

  const contacts = flattenContacts(obj.entities);
  frag.append(
    section('Holder and contacts', contacts.length ? renderContacts(contacts) : note('The registry lists no contacts for this AS number.'))
  );
  const rem = renderRemarks(obj);
  if (rem) frag.append(rem);
  return frag;
}

/* ------------------------------------------------------------------ *
 * Wiring
 * ------------------------------------------------------------------ */

const root = document.querySelector<HTMLElement>('[data-tool="whois-lookup"]');

if (root) {
  const input = $<HTMLInputElement>('#who-query', root)!;
  const goBtn = $<HTMLButtonElement>('#who-go', root)!;
  const clearBtn = $<HTMLButtonElement>('#who-clear', root)!;
  const errorEl = $('#who-error', root)!;
  const statusEl = $('#who-status', root)!;
  const output = $('#who-output', root)!;
  const rawWrap = $<HTMLDetailsElement>('#who-raw-wrap', root)!;
  const rawPre = $('#who-raw', root)!;
  const rawLabel = $('#who-raw-label', root)!;
  const samples = $$<HTMLButtonElement>('[data-who-sample]', root);
  const placeholder = output.innerHTML;

  let current: AbortController | null = null;

  const setBusy = (busy: boolean) => {
    goBtn.disabled = busy;
    goBtn.textContent = busy ? 'Looking up…' : 'Look up';
  };

  const showError = (...children: Child[]) => {
    errorEl.textContent = '';
    for (const c of children) if (c) errorEl.append(c);
  };

  const resetOutput = () => {
    output.innerHTML = placeholder;
    rawWrap.hidden = true;
    rawWrap.open = false;
    rawPre.textContent = '';
    clearBtn.disabled = true;
  };

  /** Offer the registered name when a subdomain returns 404. */
  const parentSuggestion = (q: Query): Child => {
    if (q.kind !== 'domain' || q.labels.length < 3) return null;
    const parent = q.labels.slice(1).join('.');
    const btn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, `Look up ${parent}`);
    btn.addEventListener('click', () => {
      input.value = parent;
      void lookup();
    });
    return h(
      'span',
      { class: 'who-err-extra' },
      ' RDAP only knows registered names, not hostnames beneath them. If this is a subdomain, try its parent: ',
      btn
    );
  };

  const directLinks = (q: Query, rdapUrl: string, host: string): Child => {
    const parts: Child[] = [' Try the registry directly: ', extLink(rdapUrl, 'open the RDAP record'), ' (raw JSON)'];
    if (q.kind === 'domain') {
      parts.push(', or ', extLink(`https://www.iana.org/domains/root/db/${q.tld}.html`, `IANA’s page for .${q.tld}`), ', which names the registry and its lookup service.');
    } else if (RIR_LOOKUP[host]) {
      parts.push(', or use ', extLink(RIR_LOOKUP[host]!, `${registryName(host)}’s own lookup page`), '.');
    } else {
      parts.push('.');
    }
    return h('span', {}, ...parts);
  };

  async function lookup(): Promise<void> {
    showError();
    const parsed = parseQuery(input.value);
    if ('error' in parsed) {
      showError(parsed.error);
      statusEl.textContent = '';
      input.focus();
      return;
    }
    const q = parsed.query;
    if (q.kind === 'asn') {
      const why = specialAsn(q.num);
      if (why) {
        showError(`${why} Nothing was sent.`);
        statusEl.textContent = '';
        return;
      }
    }
    if (!navigator.onLine) {
      showError('You appear to be offline. A lookup needs a connection to download IANA’s registry list and to reach the registry.');
      return;
    }

    current?.abort();
    const ctrl = new AbortController();
    current = ctrl;
    const label = queryLabel(q);
    setBusy(true);
    resetOutput();
    statusEl.textContent = q.kind === 'domain' && q.converted ? `Converted to punycode: ${q.name}. Finding the registry…` : `Finding the registry for ${label}…`;

    const finish = () => {
      if (current === ctrl) {
        current = null;
        setBusy(false);
      }
    };

    // 1. Which server is authoritative? Ask IANA's bootstrap file.
    const file = bootstrapFileFor(q);
    let urls: string[] | null;
    try {
      urls = matchBootstrap(q, await loadBootstrap(file));
    } catch {
      if (current !== ctrl) return;
      finish();
      statusEl.textContent = '';
      showError(
        `Could not download IANA’s registry list (data.iana.org/rdap/${file}.json), so there is no way to tell which registry holds this record. Check your connection, or whether an extension or firewall blocks data.iana.org.`
      );
      return;
    }
    if (current !== ctrl) return;

    if (!urls) {
      finish();
      statusEl.textContent = '';
      if (q.kind === 'domain') {
        showError(
          `IANA’s bootstrap file lists no RDAP server for .${q.tld}. Either that TLD does not exist, or its registry still runs only the older WHOIS protocol, which a web page cannot query. `,
          extLink(`https://www.iana.org/domains/root/db/${q.tld}.html`, `IANA’s page for .${q.tld}`),
          ' names the registry and its own lookup service. You can still check the domain’s live records with ',
          h('a', { href: '/tools/dns-lookup/' }, 'DNS Lookup'),
          '.'
        );
      } else if (q.kind === 'asn') {
        showError(`No regional internet registry lists AS${q.num} in IANA’s bootstrap file, so it has not been handed out yet.`);
      } else {
        showError(`No regional internet registry lists ${q.addr} in IANA’s bootstrap file. The block may be unallocated or reserved.`);
      }
      return;
    }
    const base = pickBase(urls);
    if (!base.https) {
      finish();
      statusEl.textContent = '';
      showError(`The registry for this lookup only offers RDAP over plain HTTP (${base.any ?? 'no URL'}), which browsers block on a secure page.`);
      return;
    }

    // 2. Ask that server directly. No proxy, no cookies, no referrer.
    const rdapUrl = `${base.https}${rdapPath(q)}`;
    let host = hostOf(rdapUrl);
    const name = registryName(host);
    statusEl.textContent = `Asking ${name === host ? host : `${name} (${host})`} about ${label}…`;
    const started = performance.now();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(rdapUrl, {
        headers: { accept: 'application/rdap+json, application/json' },
        signal: ctrl.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        mode: 'cors',
      });
    } catch {
      clearTimeout(timer);
      if (current !== ctrl) return;
      finish();
      statusEl.textContent = '';
      if (timedOut) {
        showError(`${name} (${host}) did not answer within ${TIMEOUT_MS / 1000} seconds. It may be overloaded or down; try again shortly.`, directLinks(q, rdapUrl, host));
      } else {
        showError(
          `Your browser could not read a response from ${name} (${host}). The registry may not allow lookups from web pages (CORS), it may be down or rate-limiting you, or something on your network blocked the request. This page does not route lookups through a proxy.`,
          directLinks(q, rdapUrl, host)
        );
      }
      return;
    }
    clearTimeout(timer);
    if (current !== ctrl) return;
    if (res.url) host = hostOf(res.url); // a redirect to another registry is followed

    if (!res.ok) {
      finish();
      statusEl.textContent = '';
      const where = `${registryName(host)} (${host})`;
      if (res.status === 404) {
        showError(
          q.kind === 'domain'
            ? `${q.name} has no record at ${where}. Usually that means it is not registered and may be available, though registries also answer this way for reserved or blocked names.`
            : `${where} has no record for ${label}. The number may be unallocated.`,
          parentSuggestion(q)
        );
      } else if (res.status === 429) {
        const wait = res.headers.get('retry-after');
        showError(
          `${where} is rate-limiting lookups from your IP address (HTTP 429). Registries throttle bursts of queries to stop bulk harvesting${wait && /^\d+$/.test(wait) ? `; it asked for a pause of ${wait} seconds` : ''}. Wait a minute and try again.`
        );
      } else if (res.status === 400) {
        showError(`${where} rejected the query as malformed (HTTP 400). Check the input for typos.`);
      } else if (res.status === 403) {
        showError(`${where} refused the query (HTTP 403). Some registries block lookups from particular networks, including some VPN and cloud addresses.`, directLinks(q, rdapUrl, host));
      } else if (res.status === 501) {
        showError(`${where} does not support this kind of query (HTTP 501).`, directLinks(q, rdapUrl, host));
      } else if (res.status >= 500) {
        showError(`${where} returned a server error (HTTP ${res.status}). The service may be down for maintenance; try again later.`, directLinks(q, rdapUrl, host));
      } else {
        showError(`${where} answered with HTTP ${res.status}, so there is no record to show.`, directLinks(q, rdapUrl, host));
      }
      return;
    }

    let rawText = '';
    let obj: RdapObject | null = null;
    try {
      rawText = await res.text();
      const parsedJson: unknown = JSON.parse(rawText);
      if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) obj = parsedJson as RdapObject;
    } catch {
      obj = null;
    }
    if (current !== ctrl) return;
    finish();
    if (!obj) {
      statusEl.textContent = '';
      showError(`${registryName(host)} (${host}) sent a response that is not valid RDAP JSON.`, directLinks(q, rdapUrl, host));
      return;
    }

    const ms = Math.round(performance.now() - started);
    const now = Date.now();
    output.textContent = '';
    try {
      const frag =
        q.kind === 'domain' ? renderDomain(q, obj, host, now) : q.kind === 'ip' ? renderNetwork(q, obj, host, now) : renderAutnum(q, obj, host, now);
      output.append(frag);
    } catch {
      output.append(note('The response arrived but could not be summarised. The raw JSON below is complete.'));
    }
    rawPre.textContent = JSON.stringify(obj, null, 2);
    rawLabel.textContent = `Raw response from ${host} (${(rawText.length / 1024).toFixed(1)} KB)`;
    rawWrap.hidden = false;
    clearBtn.disabled = false;
    statusEl.textContent = `Found ${label} at ${registryName(host)} in ${ms} ms.`;
  }

  goBtn.addEventListener('click', () => void lookup());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void lookup();
    }
  });
  input.addEventListener('input', () => showError());
  for (const b of samples) {
    b.addEventListener('click', () => {
      input.value = b.dataset.whoSample ?? '';
      void lookup();
    });
    b.disabled = false;
  }
  clearBtn.addEventListener('click', () => {
    current?.abort();
    current = null;
    setBusy(false);
    showError();
    statusEl.textContent = '';
    resetOutput();
    input.value = '';
    input.focus();
  });

  goBtn.disabled = false;
}
