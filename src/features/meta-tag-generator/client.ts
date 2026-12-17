import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

// ------------------------------------------------------------ text widths

/**
 * Arial advance widths for printable ASCII (32-126) in thousandths of an em.
 * Arial shares Helvetica's metrics, so these are the published Helvetica AFM
 * widths. Used at build time and on devices without Arial installed; in the
 * browser, a canvas measures the real font whenever Arial is present.
 */
const ARIAL_ASCII = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778,
  722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const EXTRA_WIDTHS: Record<string, number> = {
  '\u2014': 1000, '\u2013': 556, '\u2026': 1000, '\u2018': 222, '\u2019': 222, '\u201C': 333,
  '\u201D': 333, '\u00A0': 278, '\u2022': 350, '\u00B7': 278, '\u00A9': 737, '\u00AE': 737,
};

function tableCharWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 32;
  if (code >= 32 && code <= 126) return ARIAL_ASCII[code - 32]!;
  if (EXTRA_WIDTHS[ch] !== undefined) return EXTRA_WIDTHS[ch]!;
  // Accented Latin letters take the width of their base letter.
  const base = ch.normalize('NFD')[0] ?? '';
  const bc = base.codePointAt(0) ?? 0;
  if (bc >= 32 && bc <= 126) return ARIAL_ASCII[bc - 32]!;
  // CJK and other wide scripts: roughly one em.
  if (code >= 0x1100) return 1000;
  return 556;
}

export function tableWidth(text: string, px: number): number {
  let units = 0;
  for (const ch of text) units += tableCharWidth(ch);
  return (units * px) / 1000;
}

let ctx: CanvasRenderingContext2D | null | undefined;
let hasArial = false;

function canvasCtx(): CanvasRenderingContext2D | null {
  if (ctx !== undefined) return ctx;
  ctx = null;
  if (typeof document === 'undefined') return ctx;
  const c = document.createElement('canvas').getContext('2d');
  if (!c) return ctx;
  // Font detection: if "Arial, monospace" measures the same as plain
  // monospace, Arial is missing and the browser fell back.
  const probe = 'mmmmmmmmmmlliWWw0';
  c.font = '72px monospace';
  const mono = c.measureText(probe).width;
  c.font = '72px Arial, monospace';
  hasArial = Math.abs(c.measureText(probe).width - mono) > 0.5;
  ctx = c;
  return ctx;
}

/** Whether pixel widths come from the real Arial font on this device. */
export function arialAvailable(): boolean {
  canvasCtx();
  return hasArial;
}

/** Estimated rendered width of `text` in Arial at `px` pixels. */
export function textWidth(text: string, px: number): number {
  const c = canvasCtx();
  if (!c || !hasArial) return tableWidth(text, px);
  c.font = `${px}px Arial`;
  return c.measureText(text).width;
}

/** Cut text to fit `budget` px, at a word boundary, ending with " ...". */
export function truncateToWidth(text: string, px: number, budget: number): string {
  if (textWidth(text, px) <= budget) return text;
  const fits = (s: string): boolean => textWidth(s, px) <= budget;
  // Binary search for the longest whole-word prefix that fits with " ...".
  const words = text.split(/\s+/);
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(`${words.slice(0, mid).join(' ')} ...`)) lo = mid;
    else hi = mid - 1;
  }
  if (lo > 0) return `${words.slice(0, lo).join(' ')} ...`;
  const chars = [...text];
  let a = 0;
  let b = chars.length;
  while (a < b) {
    const mid = Math.ceil((a + b) / 2);
    if (fits(`${chars.slice(0, mid).join('')}...`)) a = mid;
    else b = mid - 1;
  }
  return `${chars.slice(0, a).join('')}...`;
}

// --------------------------------------------------------------- limits

export const TITLE_PX = 20;
export const TITLE_BUDGET = 600;
export const DESC_PX = 14;
export const DESC_DESKTOP = 920;
export const DESC_MOBILE = 680;

// ----------------------------------------------------------- tag builder

export interface MetaState {
  title: string;
  description: string;
  canonical: string;
  index: boolean;
  follow: boolean;
  maxSnippet: string;
  maxImagePreview: '' | 'none' | 'standard' | 'large';
  ogType: string;
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
  ogImage: string;
  ogImageAlt: string;
  ogSiteName: string;
  twCard: '' | 'summary' | 'summary_large_image';
  twSite: string;
  twCreator: string;
  charset: boolean;
  viewport: boolean;
  themeOn: boolean;
  themeColor: string;
}

export const DEFAULTS: MetaState = {
  title: 'Sourdough Starter in 7 Days: A Beginner’s Feeding Plan',
  description:
    'Mix flour and water, feed it twice a day and bake on day seven: a day-by-day plan with weights, temperatures and what the bubbles mean.',
  canonical: 'https://crumb.example/guides/sourdough-starter/',
  index: true,
  follow: true,
  maxSnippet: '-1',
  maxImagePreview: 'large',
  ogType: 'article',
  ogTitle: '',
  ogDescription: '',
  ogUrl: '',
  ogImage: 'https://crumb.example/images/starter-jar-1200x630.jpg',
  ogImageAlt: 'A glass jar of bubbly sourdough starter on a bench',
  ogSiteName: 'Crumb Lane',
  twCard: 'summary_large_image',
  twSite: '@crumblane',
  twCreator: '',
  charset: true,
  viewport: true,
  themeOn: false,
  themeColor: '#2f5d50',
};

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();
const attr = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textEsc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function robotsContent(s: MetaState): string {
  const parts: string[] = [];
  if (!s.index) parts.push('noindex');
  if (!s.follow) parts.push('nofollow');
  const snip = s.maxSnippet.trim();
  if (snip !== '' && /^-?\d+$/.test(snip)) parts.push(`max-snippet:${snip}`);
  if (s.maxImagePreview) parts.push(`max-image-preview:${s.maxImagePreview}`);
  return parts.join(', ');
}

const handle = (h: string): string => {
  const v = clean(h);
  if (!v) return '';
  return v.startsWith('@') ? v : `@${v}`;
};

/** The effective Open Graph values after falling back to the basics. */
export function effective(s: MetaState) {
  return {
    title: clean(s.title),
    description: clean(s.description),
    canonical: clean(s.canonical),
    ogTitle: clean(s.ogTitle) || clean(s.title),
    ogDescription: clean(s.ogDescription) || clean(s.description),
    ogUrl: clean(s.ogUrl) || clean(s.canonical),
    ogImage: clean(s.ogImage),
  };
}

export function buildTags(s: MetaState): string {
  const e = effective(s);
  const lines: string[] = [];
  if (s.charset) lines.push('<meta charset="utf-8">');
  if (s.viewport) lines.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  if (e.title) lines.push(`<title>${textEsc(e.title)}</title>`);
  if (e.description) lines.push(`<meta name="description" content="${attr(e.description)}">`);
  if (e.canonical) lines.push(`<link rel="canonical" href="${attr(e.canonical)}">`);
  const robots = robotsContent(s);
  if (robots) lines.push(`<meta name="robots" content="${attr(robots)}">`);
  if (s.themeOn && /^#[0-9a-f]{6}$/i.test(s.themeColor)) {
    lines.push(`<meta name="theme-color" content="${s.themeColor.toLowerCase()}">`);
  }

  const og: string[] = [];
  if (s.ogType) og.push(`<meta property="og:type" content="${attr(s.ogType)}">`);
  if (e.ogUrl) og.push(`<meta property="og:url" content="${attr(e.ogUrl)}">`);
  if (e.ogTitle) og.push(`<meta property="og:title" content="${attr(e.ogTitle)}">`);
  if (e.ogDescription) og.push(`<meta property="og:description" content="${attr(e.ogDescription)}">`);
  if (e.ogImage) og.push(`<meta property="og:image" content="${attr(e.ogImage)}">`);
  if (e.ogImage && clean(s.ogImageAlt)) og.push(`<meta property="og:image:alt" content="${attr(clean(s.ogImageAlt))}">`);
  if (clean(s.ogSiteName)) og.push(`<meta property="og:site_name" content="${attr(clean(s.ogSiteName))}">`);
  if (og.length) lines.push('', '<!-- Open Graph -->', ...og);

  const tw: string[] = [];
  if (s.twCard) tw.push(`<meta name="twitter:card" content="${s.twCard}">`);
  if (handle(s.twSite)) tw.push(`<meta name="twitter:site" content="${attr(handle(s.twSite))}">`);
  if (handle(s.twCreator)) tw.push(`<meta name="twitter:creator" content="${attr(handle(s.twCreator))}">`);
  if (tw.length) lines.push('', '<!-- X (Twitter) card: title, description and image fall back to og: tags -->', ...tw);

  return lines.join('\n');
}

// ------------------------------------------------------------- checks

export type Level = 'problem' | 'check' | 'tip';
export interface Finding {
  level: Level;
  text: string;
}

function urlKind(u: string): 'empty' | 'absolute' | 'insecure' | 'relative' | 'bad' {
  if (!u) return 'empty';
  if (/^https:\/\//i.test(u)) {
    try {
      new URL(u);
      return 'absolute';
    } catch {
      return 'bad';
    }
  }
  if (/^http:\/\//i.test(u)) return 'insecure';
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return 'bad';
  return 'relative';
}

export function checkTags(s: MetaState): Finding[] {
  const out: Finding[] = [];
  const e = effective(s);
  const titleW = textWidth(e.title, TITLE_PX);
  const descW = textWidth(e.description, DESC_PX);

  if (!e.title) {
    out.push({ level: 'problem', text: 'No title. Without one, Google builds the title link from headings or link text on the page.' });
  } else if (titleW > TITLE_BUDGET) {
    out.push({
      level: 'check',
      text: `The title is about ${Math.round(titleW)} px wide, past the roughly ${TITLE_BUDGET} px Google shows on desktop. Expect "${truncateToWidth(e.title, TITLE_PX, TITLE_BUDGET)}".`,
    });
  } else if ([...e.title].length < 25) {
    out.push({ level: 'tip', text: 'The title is short. There is room to name the topic more precisely, or add the brand.' });
  }

  if (!e.description) {
    out.push({
      level: 'check',
      text: 'No meta description, so Google will write a snippet from the page text. It often does anyway, but a good description gets used when it matches the search.',
    });
  } else {
    if (descW > DESC_DESKTOP) {
      out.push({ level: 'check', text: `The description is about ${Math.round(descW)} px, so desktop results will likely cut it near ${DESC_DESKTOP} px.` });
    } else if (descW > DESC_MOBILE) {
      out.push({ level: 'tip', text: `The description fits desktop but passes about ${DESC_MOBILE} px, where mobile results tend to cut it. Put the key point first.` });
    }
    if ([...e.description].length < 70) {
      out.push({ level: 'tip', text: 'The description is under 70 characters. A sentence or two that sums up the page gives Google more to work with.' });
    }
    if (e.description.toLowerCase() === e.title.toLowerCase()) {
      out.push({ level: 'check', text: 'The description repeats the title word for word, which wastes the snippet.' });
    }
  }

  const canon = urlKind(e.canonical);
  if (canon === 'empty') {
    out.push({ level: 'tip', text: 'No canonical URL. Add one if the page can be reached at more than one address (with tracking parameters, with and without www, and so on).' });
  } else if (canon === 'relative') {
    out.push({ level: 'check', text: 'The canonical URL is relative. Google accepts that, but an absolute https:// URL avoids mistakes on staging copies and alternate hosts.' });
  } else if (canon === 'insecure') {
    out.push({ level: 'check', text: 'The canonical URL uses http://. If the site serves https, point the canonical there.' });
  } else if (canon === 'bad') {
    out.push({ level: 'problem', text: 'The canonical URL is not a valid web address.' });
  } else {
    if (/[?&](utm_|gclid|fbclid)/i.test(e.canonical)) {
      out.push({ level: 'check', text: 'The canonical URL carries tracking parameters. Name the clean URL instead.' });
    }
    if (e.canonical.includes('#')) {
      out.push({ level: 'check', text: 'The canonical URL has a #fragment. Google ignores fragments, so leave it off.' });
    }
  }

  if (!s.index) {
    out.push({
      level: 'check',
      text: 'noindex keeps this page out of search results. Crawlers must be able to fetch the page to see it, so do not also block the URL in robots.txt.',
    });
    if (canon === 'absolute') {
      out.push({ level: 'check', text: 'noindex plus a canonical sends mixed signals: one says drop this page, the other says index a preferred version. Use one or the other.' });
    }
  }
  if (!s.follow) {
    out.push({ level: 'tip', text: 'nofollow applies to every link on the page. Google treats it as a hint rather than a strict rule.' });
  }

  const snip = s.maxSnippet.trim();
  if (snip !== '' && !/^-?\d+$/.test(snip)) {
    out.push({ level: 'problem', text: 'max-snippet must be a whole number: -1 for no limit, 0 for no text snippet, or a character count.' });
  } else if (snip !== '' && Number(snip) < -1) {
    out.push({ level: 'problem', text: 'max-snippet below -1 is not valid. Use -1 for no limit.' });
  } else if (snip === '0') {
    out.push({
      level: 'check',
      text: 'max-snippet:0 shows no text snippet at all, and Google applies the same limit to how much of the page can appear in AI Overviews and AI Mode.',
    });
  } else if (/^\d+$/.test(snip) && Number(snip) > 0 && Number(snip) < 50) {
    out.push({ level: 'tip', text: `A ${snip}-character snippet is very short and may make the result less clickable.` });
  }
  if (s.maxImagePreview === 'none' || s.maxImagePreview === 'standard') {
    out.push({ level: 'tip', text: 'Google Discover shows large images only with max-image-preview:large. Smaller previews can mean fewer clicks there.' });
  }

  const img = urlKind(e.ogImage);
  if (img === 'empty') {
    out.push({ level: 'check', text: 'No og:image. Shared links will show no picture, or one the platform guesses from the page.' });
  } else if (img === 'relative') {
    out.push({ level: 'problem', text: 'og:image is a relative path. Facebook, LinkedIn and X need an absolute URL such as https://example.com/card.jpg.' });
  } else if (img === 'insecure') {
    out.push({ level: 'check', text: 'og:image uses http://. Use https so every platform will load it.' });
  } else if (img === 'bad') {
    out.push({ level: 'problem', text: 'og:image is not a valid web address.' });
  } else if (!clean(s.ogImageAlt)) {
    out.push({ level: 'tip', text: 'Add og:image:alt so screen-reader users hear what the share image shows.' });
  }

  const ogu = urlKind(e.ogUrl);
  if (ogu === 'relative') {
    out.push({ level: 'problem', text: 'og:url is relative. Open Graph requires an absolute URL.' });
  } else if (clean(s.ogUrl) && e.canonical && clean(s.ogUrl) !== e.canonical) {
    out.push({ level: 'check', text: 'og:url differs from the canonical URL. Shares are counted against og:url, so the two usually match.' });
  }

  if (s.twCard === 'summary_large_image' && img === 'empty') {
    out.push({ level: 'check', text: 'summary_large_image needs an image. Without og:image, X falls back to a plain text card.' });
  }
  for (const [name, h] of [
    ['twitter:site', s.twSite],
    ['twitter:creator', s.twCreator],
  ] as const) {
    const v = clean(h).replace(/^@/, '');
    if (v && !/^[A-Za-z0-9_]{1,15}$/.test(v)) {
      out.push({ level: 'problem', text: `${name} should be an X handle: up to 15 letters, numbers or underscores, such as @crumblane.` });
    }
  }
  if (!s.viewport) {
    out.push({ level: 'check', text: 'No viewport tag. Phones will render the page zoomed out, and Google indexes the mobile version of pages.' });
  }
  if (!s.charset) {
    out.push({ level: 'tip', text: 'No charset tag. If the server does not send one either, accented characters can garble.' });
  }
  return out;
}

export function describeTitle(title: string): string {
  const t = clean(title);
  if (!t) return '0 characters';
  const w = Math.round(textWidth(t, TITLE_PX));
  const verdict = w > TITLE_BUDGET ? 'likely cut on desktop' : 'fits';
  return `${[...t].length} characters, about ${w} of ${TITLE_BUDGET} px (${verdict})`;
}

export function describeDesc(desc: string): string {
  const d = clean(desc);
  if (!d) return '0 characters';
  const w = Math.round(textWidth(d, DESC_PX));
  const verdict =
    w > DESC_DESKTOP ? 'likely cut on desktop and mobile' : w > DESC_MOBILE ? 'fits desktop, likely cut on mobile' : 'fits desktop and mobile';
  return `${[...d].length} characters, about ${w} px (${verdict})`;
}

const LEVEL_LABEL: Record<Level, string> = { problem: 'Problem', check: 'Check', tip: 'Tip' };
const LEVEL_CLASS: Record<Level, string> = { problem: 'badge badge-danger', check: 'badge badge-warn', tip: 'badge' };
export const levelLabel = (l: Level): string => LEVEL_LABEL[l];
export const levelClass = (l: Level): string => LEVEL_CLASS[l];

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="meta-tag-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const field = <T extends HTMLElement>(id: string) => $<T>(`#mtg-${id}`, root)!;
  const text = {
    title: field<HTMLInputElement>('title'),
    description: field<HTMLTextAreaElement>('description'),
    canonical: field<HTMLInputElement>('canonical'),
    maxSnippet: field<HTMLInputElement>('max-snippet'),
    ogTitle: field<HTMLInputElement>('og-title'),
    ogDescription: field<HTMLTextAreaElement>('og-description'),
    ogUrl: field<HTMLInputElement>('og-url'),
    ogImage: field<HTMLInputElement>('og-image'),
    ogImageAlt: field<HTMLInputElement>('og-image-alt'),
    ogSiteName: field<HTMLInputElement>('og-site-name'),
    twSite: field<HTMLInputElement>('tw-site'),
    twCreator: field<HTMLInputElement>('tw-creator'),
  };
  const sel = {
    index: field<HTMLSelectElement>('index'),
    follow: field<HTMLSelectElement>('follow'),
    maxImagePreview: field<HTMLSelectElement>('max-image-preview'),
    ogType: field<HTMLSelectElement>('og-type'),
    twCard: field<HTMLSelectElement>('tw-card'),
  };
  const charset = field<HTMLInputElement>('charset');
  const viewport = field<HTMLInputElement>('viewport');
  const themeOn = field<HTMLInputElement>('theme-on');
  const themeColor = field<HTMLInputElement>('theme-color');
  const output = field<HTMLTextAreaElement>('output');
  const findings = field<HTMLUListElement>('findings');
  const findingsNone = field('findings-none');
  const titleCount = field('title-count');
  const descCount = field('description-count');
  const fontNote = field('font-note');
  const downloadBtn = field<HTMLButtonElement>('download');
  const resetBtn = field<HTMLButtonElement>('reset');

  function read(): MetaState {
    return {
      title: text.title.value,
      description: text.description.value,
      canonical: text.canonical.value,
      index: sel.index.value === 'index',
      follow: sel.follow.value === 'follow',
      maxSnippet: text.maxSnippet.value,
      maxImagePreview: sel.maxImagePreview.value as MetaState['maxImagePreview'],
      ogType: sel.ogType.value,
      ogTitle: text.ogTitle.value,
      ogDescription: text.ogDescription.value,
      ogUrl: text.ogUrl.value,
      ogImage: text.ogImage.value,
      ogImageAlt: text.ogImageAlt.value,
      ogSiteName: text.ogSiteName.value,
      twCard: sel.twCard.value as MetaState['twCard'],
      twSite: text.twSite.value,
      twCreator: text.twCreator.value,
      charset: charset.checked,
      viewport: viewport.checked,
      themeOn: themeOn.checked,
      themeColor: themeColor.value,
    };
  }

  function write(s: MetaState): void {
    text.title.value = s.title;
    text.description.value = s.description;
    text.canonical.value = s.canonical;
    sel.index.value = s.index ? 'index' : 'noindex';
    sel.follow.value = s.follow ? 'follow' : 'nofollow';
    text.maxSnippet.value = s.maxSnippet;
    sel.maxImagePreview.value = s.maxImagePreview;
    sel.ogType.value = s.ogType;
    text.ogTitle.value = s.ogTitle;
    text.ogDescription.value = s.ogDescription;
    text.ogUrl.value = s.ogUrl;
    text.ogImage.value = s.ogImage;
    text.ogImageAlt.value = s.ogImageAlt;
    text.ogSiteName.value = s.ogSiteName;
    sel.twCard.value = s.twCard;
    text.twSite.value = s.twSite;
    text.twCreator.value = s.twCreator;
    charset.checked = s.charset;
    viewport.checked = s.viewport;
    themeOn.checked = s.themeOn;
    themeColor.value = s.themeColor;
  }

  function render(): void {
    const s = read();
    themeColor.disabled = !s.themeOn;
    // Fallback placeholders show what the Open Graph fields will inherit.
    text.ogTitle.placeholder = clean(s.title) ? `Same as title: ${clean(s.title)}` : 'Same as the page title';
    text.ogDescription.placeholder = clean(s.description) ? `Same as description: ${clean(s.description)}` : 'Same as the meta description';
    text.ogUrl.placeholder = clean(s.canonical) ? `Same as canonical: ${clean(s.canonical)}` : 'Same as the canonical URL';

    titleCount.textContent = describeTitle(s.title);
    descCount.textContent = describeDesc(s.description);

    const html = buildTags(s);
    output.value = html;
    output.rows = Math.min(Math.max(html.split('\n').length, 6), 26);

    const list = checkTags(s);
    findings.textContent = '';
    for (const f of list) {
      const li = document.createElement('li');
      const badge = document.createElement('span');
      badge.className = levelClass(f.level);
      badge.textContent = levelLabel(f.level);
      const msg = document.createElement('span');
      msg.className = 'mtg-msg';
      msg.textContent = f.text;
      li.append(badge, msg);
      findings.appendChild(li);
    }
    findingsNone.hidden = list.length > 0;
  }

  if (!arialAvailable()) {
    fontNote.textContent =
      'Arial is not installed on this device, so pixel widths come from Arial’s published character widths instead of a live measurement. Expect them to be within a few pixels.';
  }

  root.addEventListener('input', render);
  root.addEventListener('change', render);

  downloadBtn.addEventListener('click', () => {
    downloadText(`${output.value}\n`, 'meta-tags.html', 'text/html');
  });

  resetBtn.addEventListener('click', () => {
    write({
      ...DEFAULTS,
      title: '',
      description: '',
      canonical: '',
      ogImage: '',
      ogImageAlt: '',
      ogSiteName: '',
      twSite: '',
      ogType: 'website',
    });
    render();
    text.title.focus();
  });

  $$<HTMLButtonElement>('[data-mtg-example]', root).forEach((b) =>
    b.addEventListener('click', () => {
      write(DEFAULTS);
      render();
    })
  );

  render();
}
