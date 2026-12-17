import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

// ================================================================ data

export type BotKind = 'training' | 'search' | 'user';
export interface AiBot {
  token: string;
  owner: string;
  kind: BotKind;
  note: string;
}

/** AI crawlers and control tokens, as their operators document them (Dec 2026). */
export const AI_BOTS: AiBot[] = [
  { token: 'GPTBot', owner: 'OpenAI', kind: 'training', note: 'Collects pages that may be used to train OpenAI models.' },
  { token: 'OAI-SearchBot', owner: 'OpenAI', kind: 'search', note: 'Indexes pages for ChatGPT search answers. OpenAI says it is not used for training.' },
  {
    token: 'ChatGPT-User',
    owner: 'OpenAI',
    kind: 'user',
    note: 'Visits a page when a ChatGPT user or custom GPT asks for it. OpenAI says robots.txt rules may not apply to these user-initiated visits.',
  },
  { token: 'ClaudeBot', owner: 'Anthropic', kind: 'training', note: 'Collects pages that may be used to train Claude models.' },
  { token: 'Claude-User', owner: 'Anthropic', kind: 'user', note: 'Fetches a page when a Claude user asks a question that needs it.' },
  { token: 'Claude-SearchBot', owner: 'Anthropic', kind: 'search', note: 'Indexes pages to improve the search answers Claude gives.' },
  {
    token: 'Google-Extended',
    owner: 'Google',
    kind: 'training',
    note: 'A control token, not a crawler. Blocking it keeps pages Googlebot fetches out of Gemini training and grounding. It does not affect Google Search or AI Overviews.',
  },
  {
    token: 'Applebot-Extended',
    owner: 'Apple',
    kind: 'training',
    note: 'A control token, not a crawler. Blocking it keeps pages Applebot fetches out of Apple foundation-model training; Siri and Spotlight still use them.',
  },
  { token: 'CCBot', owner: 'Common Crawl', kind: 'training', note: 'Builds the open Common Crawl archive, a frequent source of AI training data.' },
  { token: 'PerplexityBot', owner: 'Perplexity', kind: 'search', note: 'Indexes pages for Perplexity answers. Perplexity says it is not used to train foundation models.' },
  {
    token: 'Bytespider',
    owner: 'ByteDance',
    kind: 'training',
    note: 'ByteDance crawler linked to its AI models. Some site owners report it does not always obey robots.txt, so a firewall rule is the surer block.',
  },
  { token: 'meta-externalagent', owner: 'Meta', kind: 'training', note: 'Crawls pages for uses that include training Meta AI models.' },
];

export const KIND_LABEL: Record<BotKind, string> = {
  training: 'AI training',
  search: 'AI search',
  user: 'User-requested',
};

// =========================================================== generator

export interface Group {
  agent: string;
  disallow: string;
  allow: string;
}

export interface GenInput {
  disallow: string;
  allow: string;
  crawlDelay: string;
  blocked: string[];
  groups: Group[];
  sitemaps: string;
}

export const DEFAULT_GEN: GenInput = {
  disallow: '/checkout/\n/account/\n/*?sort=',
  allow: '',
  crawlDelay: '',
  blocked: [],
  groups: [],
  sitemaps: 'https://shop.example/sitemap.xml',
};

export type Level = 'problem' | 'check' | 'tip';
export interface Finding {
  level: Level;
  text: string;
}

const lines = (s: string): string[] =>
  s
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** Normalise one path entry, reporting any fix that was made. */
function cleanPath(raw: string, notes: Finding[]): string | null {
  let p = raw.replace(/^(allow|disallow)\s*:\s*/i, '').trim();
  if (!p) return null;
  if (/^https?:\/\//i.test(p)) {
    try {
      const u = new URL(p);
      notes.push({ level: 'tip', text: `"${raw}" is a full URL; robots.txt rules take only the path, so it was written as ${u.pathname}${u.search}.` });
      p = u.pathname + u.search;
    } catch {
      return null;
    }
  }
  if (/\s/.test(p)) {
    notes.push({ level: 'check', text: `"${raw}" contains a space. Write it as %20 so every crawler reads the same path.` });
    p = p.replace(/\s/g, '%20');
  }
  if (!p.startsWith('/') && !p.startsWith('*')) {
    notes.push({ level: 'check', text: `"${raw}" should start with / (paths are matched from the start), so it was written as /${p}.` });
    p = `/${p}`;
  }
  return p;
}

function ruleBlock(disallow: string, allow: string, notes: Finding[]): string[] {
  const out: string[] = [];
  for (const d of lines(disallow)) {
    const p = cleanPath(d, notes);
    if (p) out.push(`Disallow: ${p}`);
  }
  for (const a of lines(allow)) {
    const p = cleanPath(a, notes);
    if (p) out.push(`Allow: ${p}`);
  }
  return out;
}

export function generate(inp: GenInput): { text: string; findings: Finding[] } {
  const notes: Finding[] = [];
  const out: string[] = [];

  out.push('User-agent: *');
  const star = ruleBlock(inp.disallow, inp.allow, notes);
  out.push(...(star.length ? star : ['Allow: /']));
  const delay = inp.crawlDelay.trim();
  if (delay) {
    if (/^\d+(\.\d+)?$/.test(delay) && Number(delay) > 0) {
      out.push(`Crawl-delay: ${delay}`);
      notes.push({
        level: 'tip',
        text: 'Googlebot ignores Crawl-delay and paces itself by how quickly your server answers. Bingbot and ClaudeBot do honour it.',
      });
      if (Number(delay) > 30) {
        notes.push({ level: 'check', text: `A ${delay}-second delay caps a crawler at ${Math.floor(86400 / Number(delay)).toLocaleString('en-AU')} pages a day, which can leave large sites stale.` });
      }
    } else {
      notes.push({ level: 'problem', text: 'Crawl-delay must be a positive number of seconds, so it was left out.' });
    }
  }

  const named = new Set<string>();
  for (const g of inp.groups) {
    const agents = g.agent
      .split(/[,\n]/)
      .map((a) => a.trim())
      .filter(Boolean);
    if (!agents.length) {
      if (lines(g.disallow).length || lines(g.allow).length) {
        notes.push({ level: 'problem', text: 'A custom group has rules but no user-agent, so it was left out.' });
      }
      continue;
    }
    const rules = ruleBlock(g.disallow, g.allow, notes);
    out.push('');
    for (const a of agents) {
      out.push(`User-agent: ${a}`);
      named.add(a.toLowerCase());
    }
    out.push(...(rules.length ? rules : ['Allow: /']));
    if (star.length) {
      notes.push({
        level: 'check',
        text: `${agents.join(', ')} will obey only its own group and ignore everything under User-agent: *. Repeat any * rules it should still follow.`,
      });
    }
  }

  const blocked = AI_BOTS.filter((b) => inp.blocked.includes(b.token) && !named.has(b.token.toLowerCase()));
  if (blocked.length) {
    out.push('', '# AI crawlers and AI training controls');
    for (const b of blocked) out.push(`User-agent: ${b.token}`);
    out.push('Disallow: /');
    if (blocked.some((b) => b.kind === 'user')) {
      notes.push({ level: 'tip', text: 'User-requested fetchers act for a person in real time. Blocking them also stops those assistants reading your page when someone asks about it.' });
    }
  }

  const maps = lines(inp.sitemaps);
  if (maps.length) out.push('');
  for (const m of maps) {
    if (!/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(m)) {
      notes.push({ level: 'problem', text: `Sitemap "${m}" must be a full URL starting with https://, so it was left out.` });
      continue;
    }
    out.push(`Sitemap: ${m}`);
  }
  if (!maps.length) notes.push({ level: 'tip', text: 'No sitemap listed. A Sitemap line helps crawlers that never see Search Console find your pages.' });

  const starRules = star.map((r) => r.toLowerCase());
  if (starRules.includes('disallow: /')) {
    notes.unshift({
      level: 'problem',
      text: 'Disallow: / under User-agent: * blocks every compliant crawler, Googlebot included, from the whole site. Linked URLs can still show in results as bare links.',
    });
  }
  const all = [inp.disallow, ...inp.groups.map((g) => g.disallow)].join('\n');
  if (/\.(css|js)\b|\/(assets|static|wp-includes)\//i.test(all)) {
    notes.push({ level: 'check', text: 'A rule seems to block CSS, JavaScript or asset folders. Google renders pages like a browser and needs those files to judge them.' });
  }
  if (/(^|\/)(admin|private|secret|internal|staging)/im.test(all)) {
    notes.push({ level: 'tip', text: 'robots.txt is public, so the paths in it are a map for anyone curious. Protect private areas with a login, not a Disallow line.' });
  }
  return { text: `${out.join('\n')}\n`, findings: notes };
}

// ============================================================== tester

export interface Rule {
  allow: boolean;
  path: string;
  /** The path after RFC 9309 percent-encoding normalisation. */
  norm: string;
  line: number;
}
export interface ParsedGroup {
  agents: { token: string; line: number }[];
  rules: Rule[];
}
export interface Parsed {
  groups: ParsedGroup[];
  sitemaps: string[];
  notes: Finding[];
}

const UA_KEYS = new Set(['user-agent', 'useragent', 'user agent']);
const DISALLOW_KEYS = new Set(['disallow', 'dissallow', 'dissalow', 'disalow', 'disallaw']);

export function parseRobots(text: string): Parsed {
  const notes: Finding[] = [];
  const groups: ParsedGroup[] = [];
  const sitemaps: string[] = [];
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > 512000) {
    notes.push({ level: 'check', text: `The file is ${Math.round(bytes / 1024)} KiB. Google reads only the first 500 KiB and ignores rules after that.` });
  }
  let current: ParsedGroup | null = null;
  let lastWasAgent = false;
  const src = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const reported = new Set<string>();
  src.forEach((rawLine, i) => {
    const n = i + 1;
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) return;
    const colon = line.indexOf(':');
    if (colon < 0) {
      if (!reported.has('nocolon')) notes.push({ level: 'check', text: `Line ${n} has no colon, so crawlers skip it: "${line.slice(0, 60)}".` });
      reported.add('nocolon');
      return;
    }
    const rawKey = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    const key = UA_KEYS.has(rawKey) ? 'user-agent' : DISALLOW_KEYS.has(rawKey) ? 'disallow' : rawKey;
    if (key !== rawKey && !reported.has(rawKey)) {
      notes.push({ level: 'tip', text: `Line ${n} spells the directive "${rawKey}". Google forgives that spelling, but other crawlers may not.` });
      reported.add(rawKey);
    }
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      const token = value === '*' ? '*' : (/^[A-Za-z_-]+/.exec(value)?.[0] ?? '').toLowerCase();
      if (token) current.agents.push({ token, line: n });
      lastWasAgent = true;
      return;
    }
    if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      if (!current) {
        if (!reported.has('orphan')) notes.push({ level: 'check', text: `Line ${n} is a rule before any User-agent line, so no crawler applies it.` });
        reported.add('orphan');
        return;
      }
      if (value) (current as ParsedGroup).rules.push({ allow: key === 'allow', path: value, norm: normalisePath(value), line: n });
      return;
    }
    if (key === 'sitemap') {
      sitemaps.push(value);
      return;
    }
    if (key === 'crawl-delay') {
      if (!reported.has('delay')) notes.push({ level: 'tip', text: `Line ${n}: Crawl-delay is ignored by Googlebot, though Bingbot and some others obey it.` });
      reported.add('delay');
      return;
    }
    if (key === 'noindex' || key === 'nofollow') {
      if (!reported.has('noindex')) notes.push({ level: 'check', text: `Line ${n}: ${key} in robots.txt has not worked in Google since September 2019. Use a robots meta tag or X-Robots-Tag header.` });
      reported.add('noindex');
      return;
    }
    if (!reported.has(`k:${key}`)) notes.push({ level: 'tip', text: `Line ${n}: "${key}" is not a directive Google supports, so it is ignored.` });
    reported.add(`k:${key}`);
  });
  return { groups, sitemaps, notes };
}

const UNRESERVED = /[A-Za-z0-9\-._~]/;

/** RFC 9309 percent-encoding normalisation, applied to rules and URLs alike. */
export function normalisePath(p: string): string {
  let out = '';
  for (const ch of p) {
    const code = ch.codePointAt(0)!;
    if (code > 126 || code <= 32) {
      for (const b of new TextEncoder().encode(ch)) out += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
    } else out += ch;
  }
  return out.replace(/%([0-9a-fA-F]{2})/g, (_m, hex: string) => {
    const c = String.fromCharCode(parseInt(hex, 16));
    return UNRESERVED.test(c) ? c : `%${hex.toUpperCase()}`;
  });
}

/**
 * Does a normalised rule pattern match a normalised path? `*` matches any run
 * of characters and a trailing `$` anchors the end. This walks the set of
 * possible positions instead of compiling a RegExp per rule, the same approach
 * Google's open-source parser takes, so a 30,000-rule file tests quickly.
 */
export function matchNormalised(pat: string, path: string): boolean {
  if (!pat.includes('*') && !pat.endsWith('$')) return path.startsWith(pat);
  let pos = [0];
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i]!;
    if (c === '$' && i === pat.length - 1) return pos[pos.length - 1] === path.length;
    if (c === '*') {
      const from = pos[0]!;
      pos = [];
      for (let j = from; j <= path.length; j++) pos.push(j);
      continue;
    }
    const next: number[] = [];
    for (const at of pos) if (at < path.length && path[at] === c) next.push(at + 1);
    if (!next.length) return false;
    pos = next;
  }
  return true;
}

export function patternMatches(pattern: string, path: string): boolean {
  return matchNormalised(normalisePath(pattern), path);
}

/** Google's documented fallbacks: these crawlers obey a googlebot group if none names them. */
const FALLBACK: Record<string, string> = {
  'googlebot-image': 'googlebot',
  'googlebot-news': 'googlebot',
  'googlebot-video': 'googlebot',
};

const KNOWN_TOKENS = [
  ...AI_BOTS.map((b) => b.token),
  'Googlebot-Image',
  'Googlebot-News',
  'Googlebot-Video',
  'Googlebot',
  'Bingbot',
  'DuckDuckBot',
  'Applebot',
  'YandexBot',
  'Baiduspider',
  'AhrefsBot',
  'SemrushBot',
];

export function tokenFrom(input: string): string {
  const v = input.trim();
  if (!v) return '';
  if (/[\s(;]/.test(v)) {
    const lower = v.toLowerCase();
    const hit = KNOWN_TOKENS.find((t) => lower.includes(t.toLowerCase()));
    if (hit) return hit.toLowerCase();
  }
  return (/^[A-Za-z_-]+/.exec(v)?.[0] ?? '').toLowerCase();
}

export interface Verdict {
  allowed: boolean;
  token: string;
  path: string;
  groupNote: string;
  groupLines: number[];
  decider: Rule | null;
  matches: (Rule & { len: number })[];
  error: string;
}

export function pathFrom(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      return u.pathname + u.search;
    } catch {
      return null;
    }
  }
  const noHash = v.replace(/#.*$/, '');
  return noHash.startsWith('/') ? noHash : `/${noHash}`;
}

export function testUrl(parsed: Parsed, urlInput: string, agentInput: string): Verdict {
  const token = tokenFrom(agentInput);
  const rawPath = pathFrom(urlInput);
  const base: Verdict = { allowed: true, token, path: '', groupNote: '', groupLines: [], decider: null, matches: [], error: '' };
  if (!token) return { ...base, error: 'Enter a crawler name such as Googlebot or GPTBot.' };
  if (rawPath === null) return { ...base, error: 'Enter a path such as /blog/post or a full https:// URL.' };
  const path = normalisePath(rawPath);
  if (path === '/robots.txt') {
    return { ...base, path, groupNote: 'Crawlers may always fetch /robots.txt itself (RFC 9309, section 2.2.2).' };
  }

  const pick = (t: string) => parsed.groups.filter((g) => g.agents.some((a) => a.token === t));
  let chosen = pick(token);
  let groupNote = chosen.length > 1 ? `Using the groups that name ${token}.` : `Using the group that names ${token}.`;
  if (!chosen.length && FALLBACK[token]) {
    chosen = pick(FALLBACK[token]!);
    if (chosen.length) groupNote = `No group names ${token}, so it follows the ${FALLBACK[token]} group, as Google documents for this crawler.`;
  }
  if (!chosen.length) {
    chosen = pick('*');
    groupNote = chosen.length
      ? `No group names ${token}, so it follows the User-agent: * group.`
      : `No group names ${token} and there is no * group, so nothing is blocked.`;
  }
  if (chosen.length > 1) groupNote += ` RFC 9309 merges the ${chosen.length} matching groups into one.`;

  const matches = chosen
    .flatMap((g) => g.rules)
    .filter((r) => matchNormalised(r.norm, path))
    .map((r) => ({ ...r, len: r.norm.length }));
  let decider: (Rule & { len: number }) | null = null;
  for (const m of matches) {
    if (!decider || m.len > decider.len || (m.len === decider.len && m.allow && !decider.allow)) decider = m;
  }
  return {
    allowed: decider ? decider.allow : true,
    token,
    path,
    groupNote,
    groupLines: chosen.flatMap((g) => g.agents.map((a) => a.line)),
    decider,
    matches: matches.sort((a, b) => b.len - a.len || a.line - b.line),
    error: '',
  };
}

export const SAMPLE_ROBOTS = `# A small online shop
User-agent: *
Disallow: /checkout/
Disallow: /search
Disallow: /*?sort=
Allow: /search/help$

User-agent: Googlebot
Disallow: /checkout/
Disallow: /drafts/
Allow: /drafts/public-

User-agent: GPTBot
Disallow: /

Sitemap: https://shop.example/sitemap.xml
`;
export const SAMPLE_PATH = '/drafts/public-launch-notes';
export const SAMPLE_AGENT = 'Googlebot';

export function ruleText(r: Rule): string {
  return `${r.allow ? 'Allow' : 'Disallow'}: ${r.path}`;
}

const LEVEL_LABEL: Record<Level, string> = { problem: 'Problem', check: 'Check', tip: 'Tip' };
const LEVEL_CLASS: Record<Level, string> = { problem: 'badge badge-danger', check: 'badge badge-warn', tip: 'badge' };
export const levelLabel = (l: Level): string => LEVEL_LABEL[l];
export const levelClass = (l: Level): string => LEVEL_CLASS[l];

// ================================================================= DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="robots-txt-generator"]');

if (root) init(root);

function renderFindings(list: HTMLUListElement, none: HTMLElement, items: Finding[]): void {
  list.textContent = '';
  for (const f of items) {
    const li = document.createElement('li');
    const badge = document.createElement('span');
    badge.className = levelClass(f.level);
    badge.textContent = levelLabel(f.level);
    const msg = document.createElement('span');
    msg.textContent = f.text;
    li.append(badge, msg);
    list.appendChild(li);
  }
  none.hidden = items.length > 0;
}

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => $<T>(`#rbt-${id}`, root)!;

  // ---- mode switch
  const tabGen = el<HTMLButtonElement>('tab-gen');
  const tabTest = el<HTMLButtonElement>('tab-test');
  const panelGen = el('panel-gen');
  const panelTest = el('panel-test');
  function setMode(mode: 'gen' | 'test'): void {
    const gen = mode === 'gen';
    tabGen.classList.toggle('btn-primary', gen);
    tabGen.setAttribute('aria-pressed', String(gen));
    tabTest.classList.toggle('btn-primary', !gen);
    tabTest.setAttribute('aria-pressed', String(!gen));
    panelGen.hidden = !gen;
    panelTest.hidden = gen;
  }
  tabGen.addEventListener('click', () => setMode('gen'));
  tabTest.addEventListener('click', () => setMode('test'));

  // ---- generator
  const gDisallow = el<HTMLTextAreaElement>('disallow');
  const gAllow = el<HTMLTextAreaElement>('allow');
  const gDelay = el<HTMLInputElement>('delay');
  const gSitemaps = el<HTMLTextAreaElement>('sitemaps');
  const groupsWrap = el('groups');
  const addGroup = el<HTMLButtonElement>('add-group');
  const output = el<HTMLTextAreaElement>('output');
  const genFindings = el<HTMLUListElement>('gen-findings');
  const genNone = el('gen-none');
  const botBoxes = $$<HTMLInputElement>('input[data-rbt-bot]', root);
  let groupSeq = 0;

  function readGen(): GenInput {
    return {
      disallow: gDisallow.value,
      allow: gAllow.value,
      crawlDelay: gDelay.value,
      blocked: botBoxes.filter((b) => b.checked).map((b) => b.value),
      groups: $$('.rbt-group', groupsWrap).map((g) => ({
        agent: $<HTMLInputElement>('.rbt-g-agent', g)!.value,
        disallow: $<HTMLTextAreaElement>('.rbt-g-disallow', g)!.value,
        allow: $<HTMLTextAreaElement>('.rbt-g-allow', g)!.value,
      })),
      sitemaps: gSitemaps.value,
    };
  }

  function renderGen(): void {
    const { text, findings } = generate(readGen());
    output.value = text;
    output.rows = Math.min(Math.max(text.split('\n').length, 6), 28);
    renderFindings(genFindings, genNone, findings);
  }

  function makeGroup(agent = ''): void {
    groupSeq += 1;
    const id = `rbt-g${groupSeq}`;
    const box = document.createElement('div');
    box.className = 'rbt-group';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', `Custom group ${groupSeq}`);
    box.innerHTML = `
      <div class="rbt-group-head">
        <div class="field rbt-grow">
          <label for="${id}-agent">User-agent</label>
          <input id="${id}-agent" class="pane pane-mono rbt-g-agent" type="text" list="rbt-agent-list" placeholder="Bingbot" autocomplete="off" spellcheck="false" />
        </div>
        <button type="button" class="btn btn-ghost btn-sm rbt-g-remove">Remove group</button>
      </div>
      <div class="rbt-pair">
        <div class="field">
          <label for="${id}-disallow">Disallow (one path per line)</label>
          <textarea id="${id}-disallow" class="pane pane-mono rbt-small rbt-g-disallow" rows="3" spellcheck="false" placeholder="/private/"></textarea>
        </div>
        <div class="field">
          <label for="${id}-allow">Allow (one path per line)</label>
          <textarea id="${id}-allow" class="pane pane-mono rbt-small rbt-g-allow" rows="3" spellcheck="false" placeholder="/private/press-kit/"></textarea>
        </div>
      </div>`;
    const agentInput = $<HTMLInputElement>('.rbt-g-agent', box)!;
    agentInput.value = agent;
    $<HTMLButtonElement>('.rbt-g-remove', box)!.addEventListener('click', () => {
      box.remove();
      renderGen();
      addGroup.focus();
    });
    groupsWrap.appendChild(box);
    agentInput.focus();
  }

  addGroup.addEventListener('click', () => {
    makeGroup();
    renderGen();
  });

  $$<HTMLButtonElement>('[data-rbt-preset]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      const p = btn.dataset.rbtPreset;
      for (const b of botBoxes) {
        const kind = AI_BOTS.find((x) => x.token === b.value)?.kind;
        b.checked = p === 'all' ? true : p === 'training' ? kind === 'training' : false;
      }
      renderGen();
    })
  );

  $$<HTMLButtonElement>('[data-rbt-start]', root).forEach((btn) =>
    btn.addEventListener('click', () => {
      const p = btn.dataset.rbtStart;
      gDisallow.value = p === 'block' ? '/' : '';
      gAllow.value = '';
      gDelay.value = '';
      renderGen();
    })
  );

  el<HTMLButtonElement>('download').addEventListener('click', () => downloadText(output.value, 'robots.txt'));

  // ---- tester
  const tText = el<HTMLTextAreaElement>('t-text');
  const tUrl = el<HTMLInputElement>('t-url');
  const tAgent = el<HTMLInputElement>('t-agent');
  const tError = el('t-error');
  const tVerdict = el('t-verdict');
  const tPath = el('t-path');
  const tGroup = el('t-group');
  const tRule = el('t-rule');
  const tMatches = el<HTMLUListElement>('t-matches');
  const tMatchesNone = el('t-matches-none');
  const tFindings = el<HTMLUListElement>('t-findings');
  const tNone = el('t-none');
  const tSummary = el('t-summary');

  // Parsing is cached so typing in the URL or crawler field skips it.
  let cache: { text: string; parsed: Parsed } | null = null;

  function renderTest(): void {
    if (!cache || cache.text !== tText.value) cache = { text: tText.value, parsed: parseRobots(tText.value) };
    const parsed = cache.parsed;
    const v = testUrl(parsed, tUrl.value, tAgent.value);
    tError.textContent = v.error;
    const rules = parsed.groups.reduce((n, g) => n + g.rules.length, 0);
    tSummary.textContent = `${parsed.groups.length} group${parsed.groups.length === 1 ? '' : 's'}, ${rules} rule${rules === 1 ? '' : 's'}, ${parsed.sitemaps.length} sitemap${parsed.sitemaps.length === 1 ? '' : 's'}`;
    if (v.error) {
      tVerdict.textContent = '–';
      tVerdict.className = 'badge';
      tPath.textContent = '–';
      tGroup.textContent = '';
      tRule.textContent = '–';
      tMatches.textContent = '';
      tMatchesNone.hidden = true;
    } else {
      tVerdict.textContent = v.allowed ? 'Allowed' : 'Blocked';
      tVerdict.className = `badge ${v.allowed ? 'badge-ok' : 'badge-danger'} rbt-verdict`;
      tPath.textContent = v.path;
      tGroup.textContent = v.groupNote + (v.groupLines.length ? ` (User-agent line${v.groupLines.length > 1 ? 's' : ''} ${v.groupLines.join(', ')})` : '');
      tRule.textContent = v.decider ? `Line ${v.decider.line}: ${ruleText(v.decider)}` : 'No rule matches, so the URL is allowed.';
      tMatches.textContent = '';
      for (const m of v.matches) {
        const li = document.createElement('li');
        const code = document.createElement('code');
        code.textContent = `Line ${m.line}: ${ruleText(m)}`;
        const meta = document.createElement('span');
        meta.className = m === v.decider ? 'badge badge-ok' : 'badge';
        meta.textContent = `${m.len} chars${m === v.decider ? ', wins' : ''}`;
        li.append(code, meta);
        tMatches.appendChild(li);
      }
      tMatchesNone.hidden = v.matches.length > 0;
    }
    renderFindings(tFindings, tNone, parsed.notes);
  }

  el<HTMLButtonElement>('t-load').addEventListener('click', () => {
    tText.value = output.value;
    renderTest();
  });
  el<HTMLButtonElement>('test-this').addEventListener('click', () => {
    tText.value = output.value;
    setMode('test');
    renderTest();
    tUrl.focus();
  });
  el<HTMLButtonElement>('t-sample').addEventListener('click', () => {
    tText.value = SAMPLE_ROBOTS;
    tUrl.value = SAMPLE_PATH;
    tAgent.value = SAMPLE_AGENT;
    renderTest();
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  panelTest.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(renderTest, 150);
  });
  panelGen.addEventListener('input', renderGen);
  panelGen.addEventListener('change', renderGen);

  renderGen();
  renderTest();
}
