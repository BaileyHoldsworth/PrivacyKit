import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

// ================================================================ model

export const FIELDS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_source_platform',
  'utm_creative_format',
  'utm_marketing_tactic',
] as const;
export type Field = (typeof FIELDS)[number];
export type Tags = Record<Field, string>;

export const EMPTY_TAGS: Tags = Object.fromEntries(FIELDS.map((f) => [f, ''])) as Tags;

export interface Preset {
  id: string;
  label: string;
  source: string;
  medium: string;
}

/**
 * Source and medium pairs that land in the intended GA4 default channel.
 * X uses "twitter" because that name is on GA4's list of social sources.
 */
export const PRESETS: Preset[] = [
  { id: 'newsletter', label: 'Email newsletter', source: 'newsletter', medium: 'email' },
  { id: 'facebook', label: 'Facebook post', source: 'facebook', medium: 'social' },
  { id: 'facebook-ad', label: 'Facebook ad', source: 'facebook', medium: 'paid_social' },
  { id: 'instagram', label: 'Instagram post', source: 'instagram', medium: 'social' },
  { id: 'instagram-ad', label: 'Instagram ad', source: 'instagram', medium: 'paid_social' },
  { id: 'linkedin', label: 'LinkedIn post', source: 'linkedin', medium: 'social' },
  { id: 'linkedin-ad', label: 'LinkedIn ad', source: 'linkedin', medium: 'paid_social' },
  { id: 'google-ads', label: 'Google Ads (manual tagging)', source: 'google', medium: 'cpc' },
  { id: 'x', label: 'X post', source: 'twitter', medium: 'social' },
  { id: 'x-ad', label: 'X ad', source: 'twitter', medium: 'paid_social' },
  { id: 'tiktok', label: 'TikTok post', source: 'tiktok', medium: 'social' },
  { id: 'tiktok-ad', label: 'TikTok ad', source: 'tiktok', medium: 'paid_social' },
];

export const DEFAULT_URL = 'https://yarn.example/patterns/beanie/?size=adult#materials';
export const DEFAULT_TAGS: Tags = {
  ...EMPTY_TAGS,
  utm_source: 'newsletter',
  utm_medium: 'email',
  utm_campaign: 'winter_knits_2026',
  utm_content: 'header_button',
};

export interface Built {
  ok: boolean;
  url: string;
  error: string;
  kept: string[];
  replaced: string[];
  fragment: string;
  schemeAdded: boolean;
}

const enc = (v: string): string => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
}

/**
 * Add campaign tags to `base`, keeping its other query parameters exactly as
 * written and its #fragment at the end. Existing utm_ parameters are removed
 * so old and new campaigns never mix.
 */
export function buildUrl(base: string, tags: Tags): Built {
  const empty: Built = { ok: false, url: '', error: '', kept: [], replaced: [], fragment: '', schemeAdded: false };
  let raw = base.trim();
  if (!raw) return { ...empty, error: 'Enter the page address you are linking to.' };
  let schemeAdded = false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    raw = `https://${raw}`;
    schemeAdded = true;
  }
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ...empty, error: 'That is not a valid web address. Check for spaces or a missing domain.' };
  }
  if (!/^https?:$/.test(u.protocol)) return { ...empty, error: 'Campaign links need an http or https address.' };
  if (!u.hostname.includes('.') && u.hostname !== 'localhost') {
    return { ...empty, error: 'The address needs a full domain, such as example.com.' };
  }

  const hashAt = raw.indexOf('#');
  const fragment = hashAt >= 0 ? raw.slice(hashAt) : '';
  const beforeHash = hashAt >= 0 ? raw.slice(0, hashAt) : raw;
  const qAt = beforeHash.indexOf('?');
  const head = qAt >= 0 ? beforeHash.slice(0, qAt) : beforeHash;
  const query = qAt >= 0 ? beforeHash.slice(qAt + 1) : '';

  const kept: string[] = [];
  const replaced: string[] = [];
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const key = safeDecode(pair.split('=')[0] ?? '').toLowerCase();
    if (key.startsWith('utm_')) replaced.push(safeDecode(pair));
    else kept.push(pair);
  }
  const added = FIELDS.filter((f) => tags[f].trim() !== '').map((f) => `${f}=${enc(tags[f].trim())}`);
  const all = [...kept, ...added];
  const url = `${head}${all.length ? `?${all.join('&')}` : ''}${fragment}`;
  return { ok: true, url, error: '', kept: kept.map(safeDecode), replaced, fragment, schemeAdded };
}

// ----------------------------------------------------- GA4 channel guess

const PAID = /^(.*cp.*|ppc|retargeting|paid.*)$/;
const SOCIAL = new Set([
  'facebook', 'fb', 'm.facebook.com', 'l.facebook.com', 'instagram', 'ig', 'l.instagram.com', 'linkedin', 'lnkd.in',
  'twitter', 't.co', 'tiktok', 'pinterest', 'reddit', 'snapchat', 'threads', 'whatsapp', 'messenger', 'quora', 'tumblr',
]);
const SEARCH = new Set(['google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex', 'ecosia', 'naver', 'brave']);
const VIDEO = new Set(['youtube', 'vimeo', 'twitch', 'dailymotion']);
const SOCIAL_MEDIUMS = new Set(['social', 'social-network', 'social-media', 'sm', 'social network', 'social media']);
const EMAIL = /^(email|e-mail|e_mail|e mail)$/;
const SHOP_CAMPAIGN = /^(.*(([^a-df-z]|^)shop|shopping).*)$/;

/**
 * The GA4 default channel group these tags would most likely land in, using
 * Google's published rules in their documented order and a short list of the
 * best-known sites from each of Google's source lists.
 */
export function ga4Channel(tags: Tags): string {
  const s = tags.utm_source.trim().toLowerCase();
  const m = tags.utm_medium.trim().toLowerCase();
  const c = tags.utm_campaign.trim().toLowerCase();
  if (!s) return 'Unassigned';
  if (c.includes('cross-network')) return 'Cross-network';
  const paid = PAID.test(m);
  if (SHOP_CAMPAIGN.test(c) && paid) return 'Paid Shopping';
  if (SEARCH.has(s) && paid) return 'Paid Search';
  if (SOCIAL.has(s) && paid) return 'Paid Social';
  if (VIDEO.has(s) && paid) return 'Paid Video';
  if (['display', 'banner', 'expandable', 'interstitial', 'cpm'].includes(m)) return 'Display';
  if (paid) return 'Paid Other';
  if (SHOP_CAMPAIGN.test(c)) return 'Organic Shopping';
  if (SOCIAL.has(s) || SOCIAL_MEDIUMS.has(m)) return 'Organic Social';
  if (VIDEO.has(s) || /video/.test(m)) return 'Organic Video';
  if (SEARCH.has(s) || m === 'organic') return 'Organic Search';
  if (['referral', 'app', 'link'].includes(m)) return 'Referral';
  if (EMAIL.test(s) || EMAIL.test(m)) return 'Email';
  if (m === 'affiliate') return 'Affiliates';
  if (m === 'audio') return 'Audio';
  if (s === 'sms' || m === 'sms') return 'SMS';
  if (m.endsWith('push') || m.includes('mobile') || m.includes('notification') || s === 'firebase') {
    return 'Mobile Push Notifications';
  }
  return 'Unassigned';
}

// --------------------------------------------------------------- checks

export type Level = 'problem' | 'check' | 'tip';
export interface Finding {
  level: Level;
  text: string;
}

export function checkTags(tags: Tags, opts: { sourceFromLines?: boolean } = {}): Finding[] {
  const out: Finding[] = [];
  if (!opts.sourceFromLines && !tags.utm_source.trim()) {
    out.push({
      level: 'problem',
      text: 'utm_source is the one tag Google marks as required. Leave it out and analytics tools may not credit the visit to a campaign at all.',
    });
  }
  if (!tags.utm_medium.trim()) {
    out.push({ level: 'check', text: 'No utm_medium, so GA4 cannot place the visit in a channel such as Email or Paid Social.' });
  }
  if (!tags.utm_campaign.trim()) {
    out.push({ level: 'check', text: 'No utm_campaign. Campaign reports will show these visits as (not set).' });
  }
  const upper = FIELDS.filter((f) => /\p{Lu}/u.test(tags[f]));
  if (upper.length) {
    out.push({
      level: 'check',
      text: `Capital letters in ${upper.join(', ')}. GA4 is case-sensitive, so Facebook and facebook become two rows in reports. Use Tidy values to lowercase them.`,
    });
  }
  const spaced = FIELDS.filter((f) => /\s/.test(tags[f].trim()));
  if (spaced.length) {
    out.push({
      level: 'check',
      text: `Spaces in ${spaced.join(', ')}. They are encoded as %20, which works but is easy to mistype when a link is shared by hand. Tidy values swaps them for hyphens.`,
    });
  }
  const odd = FIELDS.filter((f) => /[&?#=]/.test(tags[f]));
  if (odd.length) {
    out.push({ level: 'tip', text: `${odd.join(', ')} ${odd.length > 1 ? 'contain' : 'contains'} & ? # or =. They are encoded safely, but plain words are easier to read in reports.` });
  }
  return out;
}

export function tidy(v: string): string {
  return v.trim().toLowerCase().replace(/\s+/g, '-');
}

const LEVEL_LABEL: Record<Level, string> = { problem: 'Problem', check: 'Check', tip: 'Tip' };
const LEVEL_CLASS: Record<Level, string> = { problem: 'badge badge-danger', check: 'badge badge-warn', tip: 'badge' };
export const levelLabel = (l: Level): string => LEVEL_LABEL[l];
export const levelClass = (l: Level): string => LEVEL_CLASS[l];

// ------------------------------------------------------------------ bulk

export interface BulkRow {
  line: number;
  base: string;
  tags: Tags;
  built: Built;
}

export const MAX_BULK = 2000;

export function bulkRows(mode: 'urls' | 'sources', text: string, base: string, tags: Tags): BulkRow[] {
  const rows: BulkRow[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || rows.length >= MAX_BULK) return;
    if (mode === 'urls') {
      rows.push({ line: i + 1, base: line, tags, built: buildUrl(line, tags) });
    } else {
      const [src = '', med = '', content = ''] = line.split(',').map((x) => x.trim());
      const t: Tags = {
        ...tags,
        utm_source: src,
        utm_medium: med || tags.utm_medium,
        utm_content: content || tags.utm_content,
      };
      rows.push({ line: i + 1, base, tags: t, built: buildUrl(base, t) });
    }
  });
  return rows;
}

const csvCell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCsv(rows: BulkRow[]): string {
  const head = ['base_url', ...FIELDS, 'tagged_url'];
  const body = rows.map((r) => [r.base, ...FIELDS.map((f) => r.tags[f].trim()), r.built.ok ? r.built.url : `ERROR: ${r.built.error}`]);
  return `${[head, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

// ================================================================== DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="utm-builder"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => $<T>(`#utm-${id}`, root)!;
  const modeBtns = $$<HTMLButtonElement>('[data-utm-mode]', root);
  const baseField = el('base-field');
  const baseInput = el<HTMLInputElement>('base');
  const bulkField = el('bulk-field');
  const bulkLabel = el('bulk-label');
  const bulkHint = el('bulk-hint');
  const bulkInput = el<HTMLTextAreaElement>('bulk');
  const preset = el<HTMLSelectElement>('preset');
  const sourceField = el('field-utm_source');
  const inputs = Object.fromEntries(FIELDS.map((f) => [f, el<HTMLInputElement>(f.replace(/_/g, '-'))])) as Record<
    Field,
    HTMLInputElement
  >;
  const tidyBtn = el<HTMLButtonElement>('tidy');
  const error = el('error');
  const single = el('single');
  const output = el<HTMLTextAreaElement>('output');
  const openLink = el<HTMLAnchorElement>('open');
  const channel = el('channel');
  const keptEl = el('kept');
  const bulkOut = el('bulk-out');
  const bulkOutput = el<HTMLTextAreaElement>('bulk-output');
  const bulkCount = el('bulk-count');
  const csvBtn = el<HTMLButtonElement>('csv');
  const findingsEl = el<HTMLUListElement>('findings');
  const findingsNone = el('findings-none');

  let mode: 'single' | 'urls' | 'sources' = 'single';
  let lastRows: BulkRow[] = [];

  const readTags = (): Tags => Object.fromEntries(FIELDS.map((f) => [f, inputs[f].value])) as Tags;

  function setMode(m: typeof mode): void {
    mode = m;
    for (const b of modeBtns) {
      const on = b.dataset.utmMode === m;
      b.classList.toggle('btn-primary', on);
      b.setAttribute('aria-pressed', String(on));
    }
    baseField.hidden = m === 'urls';
    bulkField.hidden = m === 'single';
    sourceField.hidden = m === 'sources';
    single.hidden = m !== 'single';
    bulkOut.hidden = m === 'single';
    if (m === 'urls') {
      bulkLabel.textContent = 'Page addresses, one per line';
      bulkHint.textContent = 'Every line gets the same campaign tags from the fields below.';
      bulkInput.placeholder = 'https://yarn.example/patterns/beanie/\nhttps://yarn.example/patterns/scarf/';
    } else if (m === 'sources') {
      bulkLabel.textContent = 'Sources, one per line';
      bulkHint.textContent =
        'Write source, or source, medium, or source, medium, content. A missing medium or content falls back to the fields below.';
      bulkInput.placeholder = 'newsletter, email\nfacebook, social\ninstagram, social, story_link';
    }
    render();
  }

  function renderFindings(items: Finding[]): void {
    findingsEl.textContent = '';
    for (const f of items) {
      const li = document.createElement('li');
      const badge = document.createElement('span');
      badge.className = levelClass(f.level);
      badge.textContent = levelLabel(f.level);
      const msg = document.createElement('span');
      msg.textContent = f.text;
      li.append(badge, msg);
      findingsEl.appendChild(li);
    }
    findingsNone.hidden = items.length > 0;
  }

  function render(): void {
    const tags = readTags();
    const items = checkTags(tags, { sourceFromLines: mode === 'sources' });
    error.textContent = '';

    if (mode === 'single') {
      const b = buildUrl(baseInput.value, tags);
      if (!b.ok) {
        error.textContent = b.error;
        output.value = '';
        openLink.hidden = true;
        keptEl.textContent = '';
      } else {
        output.value = b.url;
        openLink.href = b.url;
        openLink.hidden = false;
        const parts: string[] = [];
        if (b.kept.length) parts.push(`Kept your existing parameter${b.kept.length > 1 ? 's' : ''}: ${b.kept.join(', ')}.`);
        if (b.fragment) parts.push(`The ${b.fragment} fragment stays at the end, after the tags, where browsers expect it.`);
        if (b.schemeAdded) parts.push('Added https:// to the front of the address.');
        keptEl.textContent = parts.join(' ');
        if (b.replaced.length) {
          items.unshift({ level: 'check', text: `Replaced tags already on the URL: ${b.replaced.join(', ')}.` });
        }
      }
      channel.textContent = ga4Channel(tags);
    } else {
      lastRows = bulkRows(mode, bulkInput.value, baseInput.value, tags);
      const good = lastRows.filter((r) => r.built.ok);
      const bad = lastRows.filter((r) => !r.built.ok);
      bulkOutput.value = lastRows.map((r) => (r.built.ok ? r.built.url : `Line ${r.line}: ${r.built.error}`)).join('\n');
      bulkOutput.rows = Math.min(Math.max(lastRows.length, 4), 16);
      bulkCount.textContent = lastRows.length
        ? `${good.length} link${good.length === 1 ? '' : 's'} built${bad.length ? `, ${bad.length} line${bad.length === 1 ? '' : 's'} with errors` : ''}`
        : 'No lines yet';
      csvBtn.disabled = good.length === 0;
      if (mode === 'sources') {
        const blank = lastRows.filter((r) => !r.tags.utm_source);
        if (blank.length) items.unshift({ level: 'problem', text: `Line ${blank[0]!.line} has no source.` });
        const upper = lastRows.filter((r) => /\p{Lu}|\s/u.test(r.tags.utm_source));
        if (upper.length) {
          items.push({ level: 'check', text: `Line ${upper[0]!.line} has a source with capitals or spaces. GA4 treats each spelling as a separate source.` });
        }
      }
      if (bulkInput.value.split(/\r?\n/).filter((l) => l.trim()).length > MAX_BULK) {
        error.textContent = `Only the first ${MAX_BULK.toLocaleString('en-AU')} lines are processed.`;
      }
      if (mode === 'sources' && !buildUrl(baseInput.value, EMPTY_TAGS).ok) {
        error.textContent = buildUrl(baseInput.value, EMPTY_TAGS).error;
      }
    }
    renderFindings(items);
  }

  preset.addEventListener('change', () => {
    const p = PRESETS.find((x) => x.id === preset.value);
    if (p) {
      if (mode !== 'sources') inputs.utm_source.value = p.source;
      inputs.utm_medium.value = p.medium;
    }
    render();
  });

  tidyBtn.addEventListener('click', () => {
    for (const f of FIELDS) inputs[f].value = tidy(inputs[f].value);
    if (mode === 'sources') {
      bulkInput.value = bulkInput.value
        .split(/\r?\n/)
        .map((l) => l.split(',').map((x) => tidy(x)).join(', '))
        .join('\n');
    }
    render();
  });

  csvBtn.addEventListener('click', () => {
    const good = lastRows.length ? lastRows : [];
    downloadText(toCsv(good), 'utm-links.csv', 'text/csv');
  });

  for (const b of modeBtns) b.addEventListener('click', () => setMode(b.dataset.utmMode as typeof mode));

  let t: ReturnType<typeof setTimeout> | undefined;
  root.addEventListener('input', (e) => {
    if (e.target === bulkInput) {
      clearTimeout(t);
      t = setTimeout(render, 150);
    } else render();
  });

  render();
}
