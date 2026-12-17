import { $, $$ } from '../../lib/dom';

/*
 * SPF (RFC 7208) and DMARC (RFC 7489) record builder and explainer. Every
 * function is pure string work: no DNS query is made, so nested include
 * lookups and the live records on a domain are never checked. Pure helpers
 * are exported for the build-time render in Ui.astro; DOM wiring is at the
 * bottom.
 */

export interface Provider {
  id: string;
  name: string;
  include: string;
  note: string;
}

export const PROVIDERS: Provider[] = [
  { id: 'google', name: 'Google Workspace', include: '_spf.google.com', note: '' },
  { id: 'm365', name: 'Microsoft 365', include: 'spf.protection.outlook.com', note: '' },
  {
    id: 'ses',
    name: 'Amazon SES',
    include: 'amazonses.com',
    note: 'Amazon SES: the include belongs on a custom MAIL FROM subdomain. Without one, SES sends from its own domain and SPF passes there.',
  },
  {
    id: 'sendgrid',
    name: 'SendGrid',
    include: 'sendgrid.net',
    note: 'SendGrid: with automated security switched on (the default), its CNAME records cover SPF and this include is not needed.',
  },
  { id: 'mailgun', name: 'Mailgun', include: 'mailgun.org', note: 'Mailgun: accounts in the EU region use include:eu.mailgun.org instead.' },
  {
    id: 'mailchimp',
    name: 'Mailchimp (marketing)',
    include: '',
    note: 'Mailchimp marketing email adds nothing to SPF: it sends from its own return-path domain and authenticates yours with two DKIM CNAME records and a DMARC record.',
  },
  { id: 'mandrill', name: 'Mailchimp Transactional', include: 'spf.mandrillapp.com', note: '' },
  { id: 'mailjet', name: 'Mailjet', include: 'spf.mailjet.com', note: '' },
  { id: 'zendesk', name: 'Zendesk', include: 'mail.zendesk.com', note: '' },
  { id: 'salesforce', name: 'Salesforce', include: '_spf.salesforce.com', note: '' },
  { id: 'fastmail', name: 'Fastmail', include: 'spf.messagingengine.com', note: '' },
  { id: 'proton', name: 'Proton Mail', include: '_spf.protonmail.ch', note: '' },
  { id: 'icloud', name: 'iCloud+ custom domain', include: 'icloud.com', note: '' },
];

export const LOOKUP_LIMIT = 10;

const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/i;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/(3[0-2]|[12]?\d))?$/;

function isIPv6(s: string): boolean {
  const [addr, len, extra] = s.split('/');
  if (extra !== undefined || !addr) return false;
  if (len !== undefined && !/^(12[0-8]|1[01]\d|\d?\d)$/.test(len)) return false;
  if (!/^[0-9a-f:.]+$/i.test(addr) || !addr.includes(':')) return false;
  const halves = addr.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap((h) => (h ? h.split(':') : []));
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g) && !IPV4_RE.test(g))) return false;
  const count = groups.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  return halves.length === 2 ? count <= 7 : count === 8;
}

export function normaliseDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^@/, '')
    .replace(/\.$/, '');
}

const splitList = (s: string) =>
  s
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);

// ------------------------------------------------------------------ SPF build

export type AllQualifier = '~' | '-' | '?';

export interface SpfInput {
  providers: string[];
  mx: boolean;
  a: boolean;
  ip4: string;
  ip6: string;
  includes: string;
  all: AllQualifier;
}

export interface Built {
  record: string;
  lookups: number;
  errors: string[];
  warnings: string[];
  notes: string[];
}

export function buildSpf(input: SpfInput): Built {
  const errors: string[] = [];
  const warnings: string[] = [];
  const notes: string[] = [];
  const terms: string[] = ['v=spf1'];
  let lookups = 0;
  if (input.a) {
    terms.push('a');
    lookups++;
  }
  if (input.mx) {
    terms.push('mx');
    lookups++;
  }
  for (const ip of splitList(input.ip4)) {
    const v = ip.replace(/^ip4:/i, '');
    if (!IPV4_RE.test(v)) errors.push(`“${ip}” is not an IPv4 address or range (such as 203.0.113.7 or 203.0.113.0/24).`);
    else terms.push(`ip4:${v}`);
  }
  for (const ip of splitList(input.ip6)) {
    const v = ip.replace(/^ip6:/i, '').toLowerCase();
    if (!isIPv6(v)) errors.push(`“${ip}” is not an IPv6 address or range (such as 2001:db8::/32).`);
    else terms.push(`ip6:${v}`);
  }
  const includes: string[] = [];
  for (const id of input.providers) {
    const p = PROVIDERS.find((x) => x.id === id);
    if (!p) continue;
    if (p.include) includes.push(p.include);
    if (p.note) notes.push(p.note);
  }
  for (const d of splitList(input.includes)) {
    const v = normaliseDomain(d.replace(/^include:/i, ''));
    if (!DOMAIN_RE.test(v)) errors.push(`“${d}” is not a domain name to include.`);
    else includes.push(v);
  }
  for (const inc of [...new Set(includes)]) {
    terms.push(`include:${inc}`);
    lookups++;
  }
  terms.push(`${input.all}all`);
  const record = [...new Set(terms)].join(' ');

  if (terms.length === 2) {
    warnings.push(
      input.all === '-'
        ? 'Nothing is authorised, so receivers should reject any mail claiming to come from this domain. That is right for a domain that never sends email.'
        : 'Nothing is authorised yet. Tick the services that send mail as your domain, or choose -all if the domain sends no email at all.',
    );
  }
  if (lookups > LOOKUP_LIMIT) {
    errors.push(`${lookups} DNS lookups is over the limit of ${LOOKUP_LIMIT}. Receivers return a permanent error and treat SPF as failed. Replace some includes with ip4/ip6 ranges, or drop services you no longer use.`);
  } else if (lookups >= 7) {
    warnings.push(`${lookups} direct lookups, and most includes trigger more inside them. Providers' own records often add two to four each, so this record may already pass the limit of ${LOOKUP_LIMIT}.`);
  }
  if (record.length > 255) {
    warnings.push(`At ${record.length} characters the record is longer than one 255-character TXT string. Most DNS panels split it automatically; in a zone file, write it as several quoted strings in one record.`);
  }
  if (input.all === '?') warnings.push('?all states nothing about other servers, so SPF gives receivers no reason to distrust forged mail.');
  return { record, lookups, errors, warnings, notes };
}

// ---------------------------------------------------------------- DMARC build

export interface DmarcInput {
  p: 'none' | 'quarantine' | 'reject';
  sp: '' | 'none' | 'quarantine' | 'reject';
  pct: string;
  rua: string;
  ruf: string;
  fo: string;
  adkim: 'r' | 's';
  aspf: 'r' | 's';
}

export interface DmarcBuilt extends Built {
  extra: { host: string; value: string }[];
}

const EMAIL_RE = /^[^\s@,;]+@([a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?)+)$/i;

export function buildDmarc(input: DmarcInput, domain: string): DmarcBuilt {
  const errors: string[] = [];
  const warnings: string[] = [];
  const notes: string[] = [];
  const extra: { host: string; value: string }[] = [];
  const tags: string[] = ['v=DMARC1', `p=${input.p}`];
  if (input.sp && input.sp !== input.p) tags.push(`sp=${input.sp}`);

  const pctText = input.pct.trim();
  if (pctText !== '' && pctText !== '100') {
    if (!/^\d{1,3}$/.test(pctText) || Number(pctText) > 100) errors.push('pct must be a whole number from 0 to 100.');
    else {
      tags.push(`pct=${Number(pctText)}`);
      if (input.p === 'none') warnings.push('pct has no effect with p=none, because nothing is being quarantined or rejected.');
    }
  }

  const addresses = (raw: string, tag: 'rua' | 'ruf'): string[] => {
    const out: string[] = [];
    for (const item of splitList(raw)) {
      const addr = item.replace(/^mailto:/i, '');
      const m = addr.match(EMAIL_RE);
      if (!m) {
        errors.push(`${tag}: “${item}” is not an email address.`);
        continue;
      }
      out.push(`mailto:${addr}`);
      const rdomain = m[1]!.toLowerCase();
      if (domain && rdomain !== domain && !rdomain.endsWith(`.${domain}`) && !domain.endsWith(`.${rdomain}`)) {
        const host = `${domain}._report._dmarc.${rdomain}`;
        if (!extra.some((e) => e.host === host)) extra.push({ host, value: 'v=DMARC1' });
      }
    }
    return out;
  };
  const rua = addresses(input.rua, 'rua');
  const ruf = addresses(input.ruf, 'ruf');
  if (rua.length) tags.push(`rua=${rua.join(',')}`);
  if (ruf.length) tags.push(`ruf=${ruf.join(',')}`);
  if (input.fo && input.fo !== '0') tags.push(`fo=${input.fo}`);
  if (input.adkim === 's') tags.push('adkim=s');
  if (input.aspf === 's') tags.push('aspf=s');

  if (input.p === 'none') {
    notes.push('p=none is monitoring only: nothing is blocked, but reports show who sends mail as your domain. Move to quarantine, then reject, once every legitimate sender passes.');
  }
  if (!rua.length) warnings.push('Without an rua address you receive no aggregate reports, so you cannot see what would fail before tightening the policy.');
  if (ruf.length) notes.push('Many large mailbox providers never send ruf failure reports, for privacy reasons; rua is the one to rely on.');
  if (extra.length) {
    notes.push('Reports go to another domain, so that domain must agree to receive them by publishing the extra record below (RFC 7489, section 7.1). Report services usually do this for you.');
  }
  return { record: tags.join('; '), lookups: 0, errors, warnings, notes, extra };
}

// ------------------------------------------------------------------- Explain

export interface ExplainRow {
  term: string;
  meaning: string;
  lookups?: number;
  bad?: boolean;
}

export interface Explained {
  kind: 'spf' | 'dmarc' | '';
  rows: ExplainRow[];
  errors: string[];
  warnings: string[];
  summary: string;
}

/** Accept a bare record, a quoted one, or a zone-file line with several quoted strings. */
export function unquote(raw: string): string {
  const s = raw.trim();
  const quoted = s.match(/"((?:[^"\\]|\\.)*)"/g);
  if (quoted) return quoted.map((q) => q.slice(1, -1).replace(/\\(.)/g, '$1')).join('');
  return s;
}

const QUAL: Record<string, string> = { '+': 'Pass', '-': 'Fail', '~': 'SoftFail', '?': 'Neutral' };
const QUAL_MEANING: Record<string, string> = {
  '+': 'authorised',
  '-': 'not authorised (Fail: reject)',
  '~': 'probably not authorised (SoftFail: accept but mark as suspicious)',
  '?': 'neither authorised nor forbidden (Neutral)',
};

function explainSpf(record: string): Explained {
  const out: Explained = { kind: 'spf', rows: [], errors: [], warnings: [], summary: '' };
  const terms = record.trim().split(/\s+/);
  let lookups = 0;
  let sawAll = false;
  let hasRedirect = false;
  let allQual = '';
  out.rows.push({ term: terms[0]!, meaning: 'Version tag: marks this TXT record as SPF. It must come first, exactly as v=spf1.' });
  for (const raw of terms.slice(1)) {
    if (sawAll) {
      out.rows.push({ term: raw, meaning: 'Ignored: receivers stop reading at the all term.', bad: true });
      out.warnings.push(`“${raw}” comes after all and is never evaluated.`);
      continue;
    }
    const mod = raw.match(/^([a-z][a-z0-9_.-]*)=(.*)$/i);
    if (mod) {
      const [, name, value] = mod;
      if (name!.toLowerCase() === 'redirect') {
        hasRedirect = true;
        lookups++;
        out.rows.push({ term: raw, meaning: `If nothing else matches, use the SPF record of ${value} instead. Ignored when the record has an all term.`, lookups: 1 });
      } else if (name!.toLowerCase() === 'exp') {
        out.rows.push({ term: raw, meaning: `Explanation: a rejected sender may be shown the text published in a TXT record at ${value}.` });
      } else {
        out.rows.push({ term: raw, meaning: 'Unknown modifier. Receivers ignore modifiers they do not recognise.' });
      }
      continue;
    }
    const m = raw.match(/^([+\-~?]?)([a-z0-9]+)(?::([^/\s]+))?(\/\/?\d+(?:\/\/\d+)?)?$/i);
    if (!m) {
      out.rows.push({ term: raw, meaning: 'Not valid SPF syntax.', bad: true });
      out.errors.push(`“${raw}” is not valid SPF syntax, which makes receivers return a permanent error.`);
      continue;
    }
    const q = m[1] || '+';
    const mech = m[2]!.toLowerCase();
    const target = m[3];
    const cidr = m[4] ?? '';
    const who = QUAL_MEANING[q];
    switch (mech) {
      case 'all':
        sawAll = true;
        allQual = q;
        out.rows.push({
          term: raw,
          meaning:
            q === '+'
              ? 'Every server on the internet passes. This makes the record useless and invites forgery.'
              : `Every server not matched earlier is ${who}.`,
          bad: q === '+',
        });
        if (q === '+') out.errors.push('+all authorises the whole internet to send as this domain.');
        break;
      case 'include':
        lookups++;
        if (!target) out.errors.push('include needs a domain, as in include:_spf.example.net.');
        out.rows.push({ term: raw, meaning: `Servers allowed by the SPF record of ${target ?? '?'} are ${who}. Costs 1 lookup, plus any inside that record.`, lookups: 1 });
        break;
      case 'a':
        lookups++;
        out.rows.push({ term: raw, meaning: `Servers at the A or AAAA address of ${target ?? 'this domain'}${cidr ? ` (widened to ${cidr})` : ''} are ${who}. Costs 1 lookup.`, lookups: 1 });
        break;
      case 'mx':
        lookups++;
        out.rows.push({ term: raw, meaning: `The mail servers (MX hosts) of ${target ?? 'this domain'}${cidr ? ` (widened to ${cidr})` : ''} are ${who}. Costs 1 lookup.`, lookups: 1 });
        break;
      case 'ip4':
      case 'ip6': {
        const value = (target ?? '') + cidr;
        const ok = mech === 'ip4' ? IPV4_RE.test(value) : isIPv6(value);
        if (!ok) out.errors.push(`“${raw}” is not a valid ${mech} address or range.`);
        out.rows.push({
          term: raw,
          meaning: ok
            ? `${value.includes('/') ? 'Addresses in the range' : 'The address'} ${value} ${value.includes('/') ? 'are' : 'is'} ${who}. No lookup needed.`
            : `Not a valid ${mech} address or range, which makes receivers return a permanent error.`,
          bad: !ok,
        });
        break;
      }
      case 'ptr':
        lookups++;
        out.warnings.push('ptr is deprecated by RFC 7208: it is slow, unreliable and some receivers ignore it. Replace it with ip4, ip6 or include.');
        out.rows.push({ term: raw, meaning: `Servers whose reverse DNS name ends in ${target ?? 'this domain'} are ${who}. Deprecated; costs 1 lookup or more.`, lookups: 1, bad: true });
        break;
      case 'exists':
        lookups++;
        out.rows.push({ term: raw, meaning: `Passes if ${target ?? '?'} (usually built with macros) has any A record. Costs 1 lookup.`, lookups: 1 });
        break;
      default:
        out.rows.push({ term: raw, meaning: 'Unknown mechanism.', bad: true });
        out.errors.push(`“${mech}” is not an SPF mechanism, which makes receivers return a permanent error.`);
    }
  }
  if (lookups > LOOKUP_LIMIT) out.errors.push(`${lookups} lookups in this record alone, over the limit of ${LOOKUP_LIMIT}: receivers return a permanent error.`);
  if (!sawAll && !hasRedirect) out.warnings.push('No all term and no redirect, so unmatched servers get Neutral, the same as ?all. Most domains end with ~all or -all.');
  const ending = allQual ? `${QUAL[allQual]} (${allQual}all) for everything else` : hasRedirect ? 'a redirect for everything else' : 'Neutral for everything else';
  out.summary = `SPF record with ${terms.length - 1} ${terms.length - 1 === 1 ? 'term' : 'terms'}, ${lookups} of ${LOOKUP_LIMIT} DNS lookups used directly, and ${ending}.`;
  return out;
}

const DMARC_TAGS: Record<string, (v: string) => { meaning: string; bad?: boolean }> = {
  v: (v) => ({ meaning: v === 'DMARC1' ? 'Version: marks the record as DMARC. Must come first.' : 'Version must be exactly DMARC1.', bad: v !== 'DMARC1' }),
  p: (v) =>
    ({
      none: { meaning: 'Policy none: monitor only. Mail that fails is delivered as normal, and reports are sent.' },
      quarantine: { meaning: 'Policy quarantine: mail that fails should be treated as suspicious, usually sent to spam.' },
      reject: { meaning: 'Policy reject: mail that fails should be refused during delivery.' },
    })[v] ?? { meaning: `“${v}” is not a policy. Use none, quarantine or reject.`, bad: true },
  sp: (v) =>
    ['none', 'quarantine', 'reject'].includes(v)
      ? { meaning: `Subdomain policy: ${v} for mail from subdomains such as news.example.com.` }
      : { meaning: `“${v}” is not a policy.`, bad: true },
  np: (v) =>
    ['none', 'quarantine', 'reject'].includes(v)
      ? { meaning: `Policy for subdomains that do not exist: ${v}. Added by the DMARCbis revision; not every receiver reads it yet.` }
      : { meaning: `“${v}” is not a policy.`, bad: true },
  pct: (v) =>
    /^\d{1,3}$/.test(v) && Number(v) <= 100
      ? { meaning: `Apply the policy to ${v}% of failing mail; the rest is handled one step more leniently. Used to roll out a policy gradually.` }
      : { meaning: 'pct must be 0 to 100.', bad: true },
  rua: (v) => ({ meaning: `Send daily aggregate reports (XML summaries of who sent mail as you) to ${v.replace(/mailto:/gi, '')}.`, bad: !/^mailto:/i.test(v) }),
  ruf: (v) => ({ meaning: `Send failure reports about individual messages to ${v.replace(/mailto:/gi, '')}. Many providers never send them.`, bad: !/^mailto:/i.test(v) }),
  adkim: (v) =>
    v === 's'
      ? { meaning: 'Strict DKIM alignment: the DKIM signing domain must exactly match the From domain.' }
      : v === 'r'
        ? { meaning: 'Relaxed DKIM alignment: a signature from the same organisational domain (such as mail.example.com) counts.' }
        : { meaning: 'adkim must be r or s.', bad: true },
  aspf: (v) =>
    v === 's'
      ? { meaning: 'Strict SPF alignment: the envelope sender domain must exactly match the From domain.' }
      : v === 'r'
        ? { meaning: 'Relaxed SPF alignment: an envelope sender in the same organisational domain counts.' }
        : { meaning: 'aspf must be r or s.', bad: true },
  fo: (v) => {
    const parts = v.split(':');
    const words: Record<string, string> = {
      '0': 'when both SPF and DKIM fail to give an aligned pass',
      '1': 'when either SPF or DKIM fails',
      d: 'when DKIM fails',
      s: 'when SPF fails',
    };
    if (parts.some((p) => !words[p])) return { meaning: 'fo takes 0, 1, d or s, joined with colons.', bad: true };
    return { meaning: `Ask for failure reports ${parts.map((p) => words[p]).join(', or ')}.` };
  },
  ri: (v) => ({ meaning: `Ask for aggregate reports every ${v} seconds${v === '86400' ? ' (daily, the default)' : ''}. Most receivers send daily regardless.`, bad: !/^\d+$/.test(v) }),
  rf: (v) => ({ meaning: `Failure report format: ${v}. afrf is the only defined value.`, bad: v !== 'afrf' }),
};

function explainDmarc(record: string): Explained {
  const out: Explained = { kind: 'dmarc', rows: [], errors: [], warnings: [], summary: '' };
  const parts = record
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Map<string, string>();
  parts.forEach((part, i) => {
    const m = part.match(/^([a-z]+)\s*=\s*(.*)$/i);
    if (!m) {
      out.rows.push({ term: part, meaning: 'Not a tag=value pair.', bad: true });
      out.errors.push(`“${part}” is not a tag=value pair.`);
      return;
    }
    const tag = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (i === 0 && tag !== 'v') out.errors.push('A DMARC record must start with v=DMARC1.');
    if (seen.has(tag)) out.warnings.push(`${tag} appears twice; receivers may use either value.`);
    seen.set(tag, value);
    const fn = DMARC_TAGS[tag];
    if (!fn) {
      out.rows.push({ term: part, meaning: 'Unknown tag. Receivers ignore it.' });
      out.warnings.push(`“${tag}” is not a DMARC tag and will be ignored.`);
      return;
    }
    const r = fn(tag === 'p' || tag === 'sp' || tag === 'np' || tag === 'adkim' || tag === 'aspf' ? value.toLowerCase() : value);
    out.rows.push({ term: part, meaning: r.meaning, bad: r.bad });
    if (r.bad) out.errors.push(`${tag}=${value}: ${r.meaning}`);
  });
  if (!seen.has('p')) out.errors.push('The p tag is required. Without it, receivers ignore the record.');
  const p = seen.get('p')?.toLowerCase();
  const defaults: string[] = [];
  if (!seen.has('sp') && p) defaults.push(`sp: subdomains follow p=${p}`);
  if (!seen.has('pct')) defaults.push('pct=100');
  if (!seen.has('adkim')) defaults.push('adkim=r');
  if (!seen.has('aspf')) defaults.push('aspf=r');
  if (!seen.has('fo')) defaults.push('fo=0');
  if (!seen.has('rua')) out.warnings.push('No rua address, so no aggregate reports will arrive.');
  if (p === 'none') out.warnings.push('p=none blocks nothing. It is the right start, but plan to move to quarantine or reject.');
  out.summary = `DMARC record with policy ${p ?? 'missing'}${defaults.length ? `. Defaults that apply because they are not set: ${defaults.join(', ')}` : ''}.`;
  return out;
}

export function explain(raw: string): Explained | null {
  const record = unquote(raw);
  if (!record) return null;
  if (/^v\s*=\s*spf1(\s|$)/i.test(record)) return explainSpf(record.replace(/^v\s*=\s*spf1/i, 'v=spf1'));
  if (/^v\s*=\s*DMARC1\s*(;|$)/i.test(record)) return explainDmarc(record);
  const misplaced = /\bv\s*=\s*(spf1|DMARC1)\b/i.exec(record);
  return {
    kind: '',
    rows: [],
    errors: [
      misplaced
        ? `${misplaced[0]} must be the very first thing in the record; receivers ignore a record where it is not.`
        : 'This does not start with v=spf1 or v=DMARC1, so it is neither an SPF nor a DMARC record.',
    ],
    warnings: [],
    summary: '',
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function listHtml(items: string[]): string {
  return items.map((i) => `<li>${esc(i)}</li>`).join('');
}

export function explainRowsHtml(e: Explained): string {
  return e.rows
    .map(
      (r) =>
        `<tr${r.bad ? ' class="is-bad"' : ''}><th scope="row"><code>${esc(r.term)}</code></th><td>${esc(r.meaning)}</td></tr>`,
    )
    .join('');
}

export function hostLabel(domain: string, kind: 'spf' | 'dmarc'): { host: string; fqdn: string } {
  const d = domain || 'example.com';
  return kind === 'spf' ? { host: '@', fqdn: d } : { host: '_dmarc', fqdn: `_dmarc.${d}` };
}

// ------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="spf-dmarc-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const domainInput = $<HTMLInputElement>('#spf-domain', root)!;
  const domainError = $('#spf-domain-error', root)!;
  const modeBtns = $$<HTMLButtonElement>('[data-spf-mode]', root);
  const panels = $$<HTMLElement>('[data-spf-panel]', root);

  const domain = (): string => {
    const d = normaliseDomain(domainInput.value);
    return d && DOMAIN_RE.test(d) ? d : '';
  };

  function setMode(mode: string): void {
    modeBtns.forEach((b) => {
      const on = b.dataset.spfMode === mode;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    });
    panels.forEach((p) => (p.hidden = p.dataset.spfPanel !== mode));
  }
  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.spfMode!)));

  // SPF builder
  const spfOut = {
    record: $('#spf-record', root)!,
    host: $('#spf-host', root)!,
    lookups: $('#spf-lookups', root)!,
    length: $('#spf-length', root)!,
    errors: $('#spf-errors', root)!,
    warnings: $('#spf-warnings', root)!,
    notes: $('#spf-notes', root)!,
  };
  function renderSpf(): void {
    const b = buildSpf({
      providers: $$<HTMLInputElement>('[data-spf-provider]', root)
        .filter((c) => c.checked)
        .map((c) => c.value),
      mx: $<HTMLInputElement>('#spf-mx', root)!.checked,
      a: $<HTMLInputElement>('#spf-a', root)!.checked,
      ip4: $<HTMLInputElement>('#spf-ip4', root)!.value,
      ip6: $<HTMLInputElement>('#spf-ip6', root)!.value,
      includes: $<HTMLInputElement>('#spf-includes', root)!.value,
      all: $<HTMLSelectElement>('#spf-all', root)!.value as AllQualifier,
    });
    const h = hostLabel(domain(), 'spf');
    spfOut.record.textContent = b.record;
    spfOut.host.textContent = `${h.host} (${h.fqdn})`;
    spfOut.lookups.textContent = `${b.lookups} of ${LOOKUP_LIMIT}`;
    spfOut.length.textContent = `${b.record.length} characters`;
    spfOut.errors.innerHTML = listHtml(b.errors);
    spfOut.warnings.innerHTML = listHtml(b.warnings);
    spfOut.notes.innerHTML = listHtml(b.notes);
  }
  $$('[data-spf-input]', root).forEach((el) => {
    el.addEventListener('input', renderSpf);
    el.addEventListener('change', renderSpf);
  });

  // DMARC builder
  const dOut = {
    record: $('#dmarc-record', root)!,
    host: $('#dmarc-host', root)!,
    errors: $('#dmarc-errors', root)!,
    warnings: $('#dmarc-warnings', root)!,
    notes: $('#dmarc-notes', root)!,
    extra: $('#dmarc-extra', root)!,
    extraWrap: $('#dmarc-extra-wrap', root)!,
  };
  function renderDmarc(): void {
    const v = (id: string) => $<HTMLInputElement | HTMLSelectElement>(id, root)!.value;
    const b = buildDmarc(
      {
        p: v('#dmarc-p') as DmarcInput['p'],
        sp: v('#dmarc-sp') as DmarcInput['sp'],
        pct: v('#dmarc-pct'),
        rua: v('#dmarc-rua'),
        ruf: v('#dmarc-ruf'),
        fo: v('#dmarc-fo'),
        adkim: v('#dmarc-adkim') as 'r' | 's',
        aspf: v('#dmarc-aspf') as 'r' | 's',
      },
      domain(),
    );
    const h = hostLabel(domain(), 'dmarc');
    dOut.record.textContent = b.record;
    dOut.host.textContent = `${h.host} (${h.fqdn})`;
    dOut.errors.innerHTML = listHtml(b.errors);
    dOut.warnings.innerHTML = listHtml(b.warnings);
    dOut.notes.innerHTML = listHtml(b.notes);
    dOut.extra.innerHTML = b.extra
      .map(
        (e) =>
          `<li><span class="spf-k">TXT at</span><code>${esc(e.host)}</code><span class="spf-k">value</span><code>${esc(e.value)}</code></li>`,
      )
      .join('');
    dOut.extraWrap.hidden = b.extra.length === 0;
  }
  $$('[data-dmarc-input]', root).forEach((el) => {
    el.addEventListener('input', renderDmarc);
    el.addEventListener('change', renderDmarc);
  });

  // Explainer
  const exIn = $<HTMLTextAreaElement>('#spf-explain-input', root)!;
  const exOut = {
    summary: $('#spf-explain-summary', root)!,
    rows: $('#spf-explain-rows', root)!,
    table: $('#spf-explain-table', root)!,
    errors: $('#spf-explain-errors', root)!,
    warnings: $('#spf-explain-warnings', root)!,
  };
  function renderExplain(): void {
    const e = explain(exIn.value);
    exOut.summary.textContent = e ? e.summary : 'Paste an SPF or DMARC record to see what each part does.';
    exOut.rows.innerHTML = e ? explainRowsHtml(e) : '';
    exOut.table.hidden = !e || e.rows.length === 0;
    exOut.errors.innerHTML = e ? listHtml(e.errors) : '';
    exOut.warnings.innerHTML = e ? listHtml(e.warnings) : '';
  }
  exIn.addEventListener('input', renderExplain);
  $$<HTMLButtonElement>('[data-spf-explain]', root).forEach((b) =>
    b.addEventListener('click', () => {
      const which = b.dataset.spfExplain === 'spf' ? spfOut.record : dOut.record;
      exIn.value = which.textContent ?? '';
      setMode('explain');
      renderExplain();
      exIn.focus();
    }),
  );

  domainInput.addEventListener('input', () => {
    const raw = normaliseDomain(domainInput.value);
    domainError.textContent = raw && !DOMAIN_RE.test(raw) ? `“${raw}” is not a domain name. Use something like example.com.` : '';
    renderSpf();
    renderDmarc();
  });

  modeBtns.forEach((b) => (b.disabled = false));
  renderSpf();
  renderDmarc();
  renderExplain();
}
