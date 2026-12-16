/**
 * Favorites + recently-used, stored in localStorage. Purely client-side — no
 * cookies, nothing leaves the browser. The homepage renders empty containers
 * that this hydrates; tool pages record a visit and drive a star toggle.
 */

const FAV_KEY = 'pk_favorites';
const RECENT_KEY = 'pk_recent';
const RECENT_MAX = 8;

interface IndexedTool {
  slug: string;
  name: string;
  description: string;
}

function read(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(v) ? v.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function write(key: string, value: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode / quota — favorites are best-effort */
  }
}

export function getFavorites(): string[] {
  return read(FAV_KEY);
}

export function isFavorite(slug: string): boolean {
  return read(FAV_KEY).includes(slug);
}

export function toggleFavorite(slug: string): boolean {
  const favs = read(FAV_KEY);
  const i = favs.indexOf(slug);
  if (i >= 0) favs.splice(i, 1);
  else favs.unshift(slug);
  write(FAV_KEY, favs);
  return i < 0; // true = now a favorite
}

export function recordVisit(slug: string): void {
  const recent = read(RECENT_KEY).filter((s) => s !== slug);
  recent.unshift(slug);
  write(RECENT_KEY, recent.slice(0, RECENT_MAX));
}

/** Wire the tool-page star button: <button data-fav-toggle="<slug>"> */
export function initFavoriteToggle(): void {
  const btn = document.querySelector<HTMLButtonElement>('[data-fav-toggle]');
  if (!btn) return;
  const slug = btn.dataset.favToggle!;
  const paint = (on: boolean) => {
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-fav', on);
    const label = btn.querySelector('.fav-label');
    if (label) label.textContent = on ? 'Saved' : 'Save';
  };
  paint(isFavorite(slug));
  btn.addEventListener('click', () => paint(toggleFavorite(slug)));
}

let indexCache: Promise<IndexedTool[]> | null = null;
function loadIndex(): Promise<IndexedTool[]> {
  indexCache ??= fetch('/search-index.json')
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return indexCache;
}

const STAR =
  '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"/></svg>';

function chipHtml(t: IndexedTool, fav: boolean): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  return `<li><a class="chip" href="/tools/${encodeURIComponent(t.slug)}/" title="${esc(t.description)}">${fav ? STAR : ''}${esc(t.name)}</a></li>`;
}

/** Hydrate the homepage "Your tools" strip: favourites (starred) then recents. */
export async function hydrateHomeSections(): Promise<void> {
  const strip = document.getElementById('mine');
  if (!strip) return;

  const favs = getFavorites();
  const recent = getRecentExcludingFavs(favs);
  if (favs.length === 0 && recent.length === 0) return;

  const index = await loadIndex();
  const bySlug = new Map(index.map((t) => [t.slug, t]));
  const pick = (slugs: string[]) =>
    slugs.map((s) => bySlug.get(s)).filter((t): t is IndexedTool => Boolean(t));

  const html = [
    ...pick(favs).map((t) => chipHtml(t, true)),
    ...pick(recent).slice(0, 6).map((t) => chipHtml(t, false)),
  ];
  if (html.length === 0) return;
  const list = strip.querySelector('ul');
  if (list) list.innerHTML = html.join('');
  strip.hidden = false;
}

function getRecentExcludingFavs(favs: string[]): string[] {
  return read(RECENT_KEY).filter((s) => !favs.includes(s));
}
