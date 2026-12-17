import { $, $$, wireDropzone } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { formatBytes } from '../../lib/bytes';

// ================================================================ model

export interface Tag {
  key: string;
  value: string;
  attr: 'property' | 'name';
}

export interface Parsed {
  tags: Tag[];
  title: string;
  description: string;
  themeColor: string;
}

export interface Fields {
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  url: string;
  siteName: string;
  card: string;
  themeColor: string;
  pageUrl: string;
}

export interface ImageInfo {
  name: string;
  type: string;
  bytes: number;
  width: number;
  height: number;
}

export const SAMPLE_HEAD = `<head>
  <title>Hand-thrown Stoneware Mugs | Kiln & Co</title>
  <meta name="description" content="Small-batch stoneware mugs thrown in Castlemaine.">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Hand-thrown stoneware mugs, made in Castlemaine">
  <meta property="og:description" content="Small-batch mugs thrown on the wheel and glazed in iron blue or oatmeal. Each one holds about 350 ml.">
  <meta property="og:image" content="/images/mugs-share.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:url" content="https://kiln.example/mugs/">
  <meta property="og:site_name" content="Kiln & Co">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#2f4b7c">
</head>`;

/** What DOMParser reads from SAMPLE_HEAD; used to render the page at build time. */
export const SAMPLE_PARSED: Parsed = {
  tags: [
    { key: 'og:type', value: 'website', attr: 'property' },
    { key: 'og:title', value: 'Hand-thrown stoneware mugs, made in Castlemaine', attr: 'property' },
    {
      key: 'og:description',
      value: 'Small-batch mugs thrown on the wheel and glazed in iron blue or oatmeal. Each one holds about 350 ml.',
      attr: 'property',
    },
    { key: 'og:image', value: '/images/mugs-share.jpg', attr: 'property' },
    { key: 'og:image:width', value: '1200', attr: 'property' },
    { key: 'og:image:height', value: '630', attr: 'property' },
    { key: 'og:url', value: 'https://kiln.example/mugs/', attr: 'property' },
    { key: 'og:site_name', value: 'Kiln & Co', attr: 'property' },
    { key: 'twitter:card', value: 'summary_large_image', attr: 'name' },
  ],
  title: 'Hand-thrown Stoneware Mugs | Kiln & Co',
  description: 'Small-batch stoneware mugs thrown in Castlemaine.',
  themeColor: '#2f4b7c',
};

const first = (p: Parsed, key: string): string => p.tags.find((t) => t.key === key)?.value.trim() ?? '';

/** Parse pasted HTML into an inert document; scripts never run and nothing loads. */
export function parseHead(html: string): Parsed {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tags: Tag[] = [];
  doc.querySelectorAll('meta').forEach((m) => {
    const prop = m.getAttribute('property');
    const name = m.getAttribute('name');
    const key = (prop ?? name ?? '').trim().toLowerCase();
    if (!/^(og|twitter|article|fb):/.test(key)) return;
    tags.push({ key, value: m.getAttribute('content') ?? '', attr: prop !== null ? 'property' : 'name' });
  });
  return {
    tags,
    title: doc.querySelector('title')?.textContent?.trim() ?? '',
    description: doc.querySelector('meta[name="description" i]')?.getAttribute('content')?.trim() ?? '',
    themeColor: doc.querySelector('meta[name="theme-color" i]')?.getAttribute('content')?.trim() ?? '',
  };
}

export function fieldsFrom(p: Parsed, pageUrl: string): Fields {
  return {
    title: first(p, 'og:title') || first(p, 'twitter:title') || p.title,
    description: first(p, 'og:description') || first(p, 'twitter:description') || p.description,
    image: first(p, 'og:image') || first(p, 'og:image:url') || first(p, 'og:image:secure_url') || first(p, 'twitter:image'),
    imageAlt: first(p, 'og:image:alt') || first(p, 'twitter:image:alt'),
    url: first(p, 'og:url'),
    siteName: first(p, 'og:site_name'),
    card: first(p, 'twitter:card'),
    themeColor: p.themeColor,
    pageUrl,
  };
}

export const SAMPLE_FIELDS: Fields = fieldsFrom(SAMPLE_PARSED, '');

/** Resolve a possibly relative URL against og:url or the page URL. */
export function resolve(u: string, f: Fields): { abs: string; relative: boolean; ok: boolean } {
  const v = u.trim();
  if (!v) return { abs: '', relative: false, ok: false };
  if (/^https?:\/\//i.test(v)) {
    try {
      return { abs: new URL(v).href, relative: false, ok: true };
    } catch {
      return { abs: v, relative: false, ok: false };
    }
  }
  if (/^\/\//.test(v)) return { abs: `https:${v}`, relative: true, ok: true };
  const base = [f.url, f.pageUrl].find((b) => /^https?:\/\//i.test(b.trim()));
  if (base) {
    try {
      return { abs: new URL(v, base.trim()).href, relative: true, ok: true };
    } catch {
      /* fall through */
    }
  }
  return { abs: v, relative: true, ok: false };
}

export function domainOf(f: Fields): string {
  for (const c of [f.url, f.pageUrl]) {
    try {
      if (c.trim()) return new URL(c.trim()).hostname.replace(/^www\./, '');
    } catch {
      /* try next */
    }
  }
  return 'example.com';
}

// --------------------------------------------------------------- checks

export type Level = 'problem' | 'check' | 'tip';
export interface Finding {
  level: Level;
  text: string;
}

const VALID_CARDS = ['summary', 'summary_large_image', 'app', 'player'];

export function checks(p: Parsed, f: Fields, img: ImageInfo | null): Finding[] {
  const out: Finding[] = [];
  const has = (k: string) => p.tags.some((t) => t.key === k);

  if (!f.title.trim()) out.push({ level: 'problem', text: 'No title at all: add og:title. Cards will fall back to the bare URL.' });
  else if (!has('og:title')) out.push({ level: 'check', text: 'No og:title, so platforms fall back to the <title> element, which often carries the site name too.' });
  else if ([...f.title].length > 70) out.push({ level: 'tip', text: `The title is ${[...f.title].length} characters. Most cards cut titles somewhere past 60 to 70.` });

  if (!f.description.trim()) out.push({ level: 'check', text: 'No description. Facebook, Slack and Discord show a line of text under the title when there is one.' });
  else if (!has('og:description')) out.push({ level: 'tip', text: 'No og:description, so platforms that read only Open Graph show no description.' });
  else if ([...f.description].length > 200) out.push({ level: 'tip', text: 'The description runs past 200 characters; cards show one to three lines of it.' });

  const image = resolve(f.image, f);
  if (!f.image.trim()) {
    out.push({ level: 'problem', text: 'No og:image. Most platforms will show a text-only card or a small icon, which gets far fewer clicks.' });
  } else {
    if (image.relative) {
      out.push({
        level: 'problem',
        text: `og:image is a relative URL ("${f.image.trim()}"). Crawlers read it out of context, so write it in full${image.ok ? `: ${image.abs}` : ', starting https://'}.`,
      });
    } else if (!image.ok) {
      out.push({ level: 'problem', text: 'og:image is not a valid URL.' });
    } else if (image.abs.startsWith('http:')) {
      out.push({ level: 'check', text: 'og:image is served over http. Use https so every platform will fetch it.' });
    }
    if (/\.svg(\?|#|$)/i.test(f.image.trim())) {
      out.push({ level: 'problem', text: 'og:image is an SVG. Facebook, X and LinkedIn do not display SVG share images; use JPEG, PNG or WebP.' });
    }
    if (!f.imageAlt.trim()) out.push({ level: 'tip', text: 'Add og:image:alt so screen-reader users hear what the share image shows.' });
  }

  const url = resolve(f.url, f);
  if (!f.url.trim()) out.push({ level: 'tip', text: 'No og:url. Platforms then use the shared address, so likes and shares can split across URL variants.' });
  else if (url.relative) out.push({ level: 'problem', text: 'og:url is relative. It must be the full canonical address.' });

  const card = f.card.trim();
  const tagCard = first(p, 'twitter:card');
  if (tagCard && !VALID_CARDS.includes(tagCard)) {
    out.push({ level: 'problem', text: `The HTML's twitter:card "${tagCard}" is not a card type X knows. Use summary or summary_large_image.` });
  } else if (!card) {
    out.push({ level: 'check', text: 'No twitter:card. X then shows a small summary card at best; add summary_large_image for a full-width image.' });
  }

  const misnamed = p.tags.filter((t) => t.key.startsWith('og:') && t.attr === 'name');
  if (misnamed.length) {
    out.push({ level: 'tip', text: `${misnamed[0]!.key} uses name= instead of property=. Facebook's parser expects property=; most others accept both.` });
  }
  for (const k of ['og:title', 'og:description', 'og:url', 'twitter:card']) {
    if (p.tags.filter((t) => t.key === k).length > 1) {
      out.push({ level: 'check', text: `${k} appears more than once. Platforms disagree on which copy wins, so keep one.` });
    }
  }

  const declW = Number(first(p, 'og:image:width')) || 0;
  const declH = Number(first(p, 'og:image:height')) || 0;
  const w = img?.width || declW;
  const h = img?.height || declH;
  const src = img ? 'The loaded image' : 'The declared image size';
  if (w && h) {
    const ratio = w / h;
    if (w < 200 || h < 200) {
      out.push({ level: 'problem', text: `${src} is ${w} × ${h}. Facebook ignores images under 200 × 200 px.` });
    } else if (w < 600 || h < 315) {
      out.push({ level: 'check', text: `${src} is ${w} × ${h}. Below 600 × 315 Facebook shows a small thumbnail instead of a full-width image.` });
    } else if (w < 1200) {
      out.push({ level: 'tip', text: `${src} is ${w} px wide. 1200 × 630 looks sharp on high-density screens.` });
    }
    if (Math.abs(ratio - 1.91) / 1.91 > 0.08 && (card || 'summary_large_image') !== 'summary') {
      out.push({
        level: 'check',
        text: `${src} has a ${ratio.toFixed(2)}:1 aspect ratio. Wide cards crop towards 1.91:1, so keep key content away from the ${ratio > 1.91 ? 'left and right' : 'top and bottom'} edges.`,
      });
    }
    if (card === 'summary' && Math.abs(ratio - 1) > 0.1) {
      out.push({ level: 'tip', text: 'A summary card shows a square thumbnail, so this image will be cropped to its centre.' });
    }
    if (w > 4096 || h > 4096) out.push({ level: 'check', text: `${src} is larger than 4096 px on one side, the maximum X accepts.` });
  } else if (f.image.trim() && !img) {
    out.push({ level: 'tip', text: 'Load a copy of the image below to check its size and aspect ratio, or declare og:image:width and og:image:height so platforms can lay out the card before the image downloads.' });
  }
  if (img) {
    if (declW && declH && (declW !== img.width || declH !== img.height)) {
      out.push({ level: 'check', text: `og:image:width and height say ${declW} × ${declH}, but the loaded image is ${img.width} × ${img.height}.` });
    }
    if (img.bytes > 8 * 1024 * 1024) out.push({ level: 'problem', text: `The image is ${formatBytes(img.bytes)}. Facebook's limit is 8 MB and X's is 5 MB.` });
    else if (img.bytes > 5 * 1024 * 1024) out.push({ level: 'problem', text: `The image is ${formatBytes(img.bytes)}, over X's 5 MB limit.` });
    else if (img.bytes > 1024 * 1024) out.push({ level: 'tip', text: `The image is ${formatBytes(img.bytes)}. Under about 1 MB, crawlers fetch it faster and time out less.` });
    if (img.type === 'image/svg+xml') out.push({ level: 'problem', text: 'SVG share images are not displayed by Facebook, X or LinkedIn.' });
  }
  return out;
}

const LEVEL_LABEL: Record<Level, string> = { problem: 'Problem', check: 'Check', tip: 'Tip' };
const LEVEL_CLASS: Record<Level, string> = { problem: 'badge badge-danger', check: 'badge badge-warn', tip: 'badge' };
export const levelLabel = (l: Level): string => LEVEL_LABEL[l];
export const levelClass = (l: Level): string => LEVEL_CLASS[l];

export const fileNameOf = (u: string): string => u.trim().split(/[?#]/)[0]!.split('/').filter(Boolean).pop() ?? '';

/** The text each preview card shows, with X's own tags taking precedence on X. */
export function cardText(p: Parsed, f: Fields) {
  const tw = (k: string) => first(p, `twitter:${k}`);
  return {
    domain: domainOf(f),
    title: f.title.trim() || domainOf(f),
    description: f.description.trim(),
    siteName: f.siteName.trim() || domainOf(f),
    xTitle: tw('title') || f.title.trim() || domainOf(f),
    xDescription: tw('description') || f.description.trim(),
    large: (f.card.trim() || 'summary_large_image') !== 'summary',
    imageName: fileNameOf(f.image) || 'no image',
    hasImage: !!f.image.trim(),
  };
}

// ================================================================== DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="open-graph-preview"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => $<T>(`#ogp-${id}`, root)!;
  const html = el<HTMLTextAreaElement>('html');
  const f = {
    title: el<HTMLInputElement>('title'),
    description: el<HTMLTextAreaElement>('description'),
    image: el<HTMLInputElement>('image'),
    imageAlt: el<HTMLInputElement>('image-alt'),
    url: el<HTMLInputElement>('url'),
    siteName: el<HTMLInputElement>('site-name'),
    card: el<HTMLSelectElement>('card'),
    themeColor: el<HTMLInputElement>('theme'),
    pageUrl: el<HTMLInputElement>('page-url'),
  };
  const tagsList = el<HTMLUListElement>('tags');
  const tagsNone = el('tags-none');
  const tagsCount = el('tags-count');
  const findingsEl = el<HTMLUListElement>('findings');
  const findingsNone = el('findings-none');
  const drop = el('drop');
  const imgStatus = el('img-status');
  const imgError = el('img-error');
  const clearImg = el<HTMLButtonElement>('img-clear');
  const copyBtn = el<HTMLButtonElement>('copy');

  let parsed: Parsed = SAMPLE_PARSED;
  let image: (ImageInfo & { url: string }) | null = null;

  function readFields(): Fields {
    return {
      title: f.title.value,
      description: f.description.value,
      image: f.image.value,
      imageAlt: f.imageAlt.value,
      url: f.url.value,
      siteName: f.siteName.value,
      card: f.card.value,
      themeColor: f.themeColor.value,
      pageUrl: f.pageUrl.value,
    };
  }

  function writeFields(v: Fields): void {
    f.title.value = v.title;
    f.description.value = v.description;
    f.image.value = v.image;
    f.imageAlt.value = v.imageAlt;
    f.url.value = v.url;
    f.siteName.value = v.siteName;
    f.card.value = VALID_CARDS.includes(v.card) || v.card === '' ? v.card : '';
    f.themeColor.value = v.themeColor;
  }

  function setMedia(): void {
    const fields = readFields();
    const t = cardText(parsed, fields);
    $$('.ogp-media', root).forEach((m) => {
      m.textContent = '';
      if (image) {
        const i = document.createElement('img');
        i.src = image.url;
        i.alt = fields.imageAlt.trim();
        m.appendChild(i);
        m.classList.remove('ogp-placeholder');
      } else {
        m.classList.add('ogp-placeholder');
        const s = document.createElement('span');
        s.textContent = t.hasImage ? `Image not loaded: ${t.imageName}` : 'No og:image';
        m.appendChild(s);
      }
    });
  }

  function renderTags(): void {
    tagsList.textContent = '';
    for (const t of parsed.tags) {
      const li = document.createElement('li');
      const k = document.createElement('code');
      k.textContent = t.key;
      const v = document.createElement('span');
      v.className = 'ogp-tag-value';
      v.textContent = t.value || '(empty)';
      li.append(k, v);
      tagsList.appendChild(li);
    }
    tagsNone.hidden = parsed.tags.length > 0;
    tagsCount.textContent = `${parsed.tags.length} Open Graph and X tag${parsed.tags.length === 1 ? '' : 's'} found`;
  }

  function render(): void {
    const fields = readFields();
    const t = cardText(parsed, fields);
    $$('[data-ogp="domain"]', root).forEach((n) => (n.textContent = t.domain));
    $$('[data-ogp="domain-upper"]', root).forEach((n) => (n.textContent = t.domain.toUpperCase()));
    $$('[data-ogp="title"]', root).forEach((n) => (n.textContent = t.title));
    $$('[data-ogp="description"]', root).forEach((n) => {
      n.textContent = t.description;
      n.hidden = !t.description;
    });
    $$('[data-ogp="site"]', root).forEach((n) => (n.textContent = t.siteName));
    $$('[data-ogp="x-title"]', root).forEach((n) => (n.textContent = t.xTitle));
    $$('[data-ogp="x-description"]', root).forEach((n) => {
      n.textContent = t.xDescription;
      n.hidden = !t.xDescription;
    });
    el('x-large').hidden = !t.large;
    el('x-small').hidden = t.large;
    const colour = /^#[0-9a-f]{3,8}$/i.test(fields.themeColor.trim()) ? fields.themeColor.trim() : '';
    el('discord').style.setProperty('--ogp-accent', colour || '#1e1f22');
    setMedia();

    const list = checks(parsed, fields, image);
    findingsEl.textContent = '';
    for (const x of list) {
      const li = document.createElement('li');
      const b = document.createElement('span');
      b.className = levelClass(x.level);
      b.textContent = levelLabel(x.level);
      const m = document.createElement('span');
      m.textContent = x.text;
      li.append(b, m);
      findingsEl.appendChild(li);
    }
    findingsNone.hidden = list.length > 0;
  }

  function readHtml(): void {
    parsed = parseHead(html.value);
    writeFields(fieldsFrom(parsed, f.pageUrl.value));
    renderTags();
    render();
  }

  function loadImage(file: File): void {
    imgError.textContent = '';
    if (!file.type.startsWith('image/')) {
      imgError.textContent = `${file.name} is not an image. Choose a JPEG, PNG, WebP or GIF.`;
      return;
    }
    if (file.size === 0) {
      imgError.textContent = `${file.name} is empty (0 bytes).`;
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      if (image) URL.revokeObjectURL(image.url);
      image = { url, name: file.name, type: file.type, bytes: file.size, width: probe.naturalWidth, height: probe.naturalHeight };
      imgStatus.textContent = `${file.name}: ${image.width} × ${image.height} px, ${formatBytes(file.size)}, ratio ${(image.width / Math.max(image.height, 1)).toFixed(2)}:1`;
      clearImg.hidden = false;
      render();
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      imgError.textContent = `${file.name} could not be read as an image. It may be damaged or in a format this browser cannot show.`;
    };
    probe.src = url;
  }

  wireDropzone(drop, (files) => files[0] && loadImage(files[0]), 'image/*');
  clearImg.addEventListener('click', () => {
    if (image) URL.revokeObjectURL(image.url);
    image = null;
    imgStatus.textContent = 'No image loaded. Previews show a placeholder where the image goes.';
    clearImg.hidden = true;
    render();
    drop.focus();
  });

  copyBtn.addEventListener('click', () => {
    const lines = $$('li', findingsEl).map((li) => `- ${li.children[0]?.textContent}: ${li.children[1]?.textContent}`);
    const t = cardText(parsed, readFields());
    void copyText(
      [`Open Graph check for ${t.domain}`, `Title: ${t.title}`, `Description: ${t.description || '(none)'}`, `Image: ${f.image.value || '(none)'}`, '', ...(lines.length ? lines : ['No problems found.'])].join('\n')
    );
  });

  el<HTMLButtonElement>('sample').addEventListener('click', () => {
    html.value = SAMPLE_HEAD;
    readHtml();
  });
  el<HTMLButtonElement>('clear').addEventListener('click', () => {
    html.value = '';
    readHtml();
    html.focus();
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  html.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(readHtml, 250);
  });
  el('fields').addEventListener('input', render);
  el('fields').addEventListener('change', render);
  f.pageUrl.addEventListener('input', render);

  readHtml();
}
