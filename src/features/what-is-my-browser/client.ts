/**
 * What is my browser. Identifies the browser, engine, OS and device type from
 * User-Agent Client Hints (navigator.userAgentData, with high-entropy values
 * where offered) and falls back to parsing the user agent string. Everything
 * is read locally; nothing is sent anywhere.
 */

export interface Parsed {
  browser: string;
  version: string;
  engine: string;
  engineVersion: string;
  os: string;
  osVersion: string;
  device: 'Desktop' | 'Mobile' | 'Tablet';
}

/** Detail rows shown in the list, rendered statically by Ui.astro. */
export const ROWS: [key: string, label: string][] = [
  ['fullVersion', 'Full browser version'],
  ['engine', 'Rendering engine'],
  ['os', 'Operating system'],
  ['arch', 'Processor architecture'],
  ['model', 'Device model'],
  ['source', 'Detected from'],
  ['cookies', 'Cookies'],
  ['storage', 'Local storage'],
  ['js', 'JavaScript'],
  ['languages', 'Languages'],
  ['timezone', 'Time zone'],
  ['screen', 'Screen'],
  ['viewport', 'Browser window (viewport)'],
  ['touch', 'Touch support'],
  ['dnt', 'Do Not Track'],
  ['gpc', 'Global Privacy Control'],
  ['ua', 'User agent string'],
];

const MAC_NAMES: Record<number, string> = {
  11: 'Big Sur',
  12: 'Monterey',
  13: 'Ventura',
  14: 'Sonoma',
  15: 'Sequoia',
  26: 'Tahoe',
};

const major = (v: string) => v.split('.')[0] ?? v;

/** Parse a user agent string. `touchPoints` helps spot iPads that claim to be Macs. */
export function parseUA(ua: string, touchPoints = 0): Parsed {
  const m = (re: RegExp) => ua.match(re)?.[1] ?? '';
  let browser = 'Unknown browser';
  let version = '';
  const tests: [string, RegExp][] = [
    ['Microsoft Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ['Opera', /(?:OPR|OPT|Opera)\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Yandex Browser', /YaBrowser\/([\d.]+)/],
    ['Vivaldi', /Vivaldi\/([\d.]+)/],
    ['UC Browser', /UCBrowser\/([\d.]+)/],
    ['DuckDuckGo', /DuckDuckGo\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Chromium', /Chromium\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, re] of tests) {
    const v = m(re);
    if (v) {
      browser = name;
      version = v;
      break;
    }
  }

  // Operating system
  let os = 'Unknown OS';
  let osVersion = '';
  const ipadAsMac = /Macintosh/.test(ua) && touchPoints > 1;
  if (/iPhone|iPod/.test(ua)) {
    os = 'iOS';
    osVersion = m(/OS (\d+[_\d]*) like Mac OS X/).replace(/_/g, '.');
  } else if (/iPad/.test(ua) || ipadAsMac) {
    os = 'iPadOS';
    osVersion = m(/OS (\d+[_\d]*) like Mac OS X/).replace(/_/g, '.');
  } else if (/Windows NT/.test(ua)) {
    os = 'Windows';
    const nt = m(/Windows NT ([\d.]+)/);
    osVersion = ({ '10.0': '10 or 11', '6.3': '8.1', '6.2': '8', '6.1': '7' } as Record<string, string>)[nt] ?? nt;
  } else if (/Android/.test(ua)) {
    os = 'Android';
    osVersion = m(/Android ([\d.]+)/);
  } else if (/CrOS/.test(ua)) {
    os = 'ChromeOS';
  } else if (/Mac OS X/.test(ua)) {
    os = 'macOS';
    osVersion = m(/Mac OS X ([\d_.]+)/).replace(/_/g, '.');
  } else if (/Linux/.test(ua)) {
    os = 'Linux';
  }

  // Engine: every iOS and iPadOS browser must use WebKit.
  let engine = 'Unknown';
  let engineVersion = '';
  if (os === 'iOS' || os === 'iPadOS' || browser === 'Safari') {
    engine = 'WebKit';
    engineVersion = m(/AppleWebKit\/([\d.]+)/);
  } else if (/Gecko\/\d/.test(ua) && /Firefox/.test(ua)) {
    engine = 'Gecko';
    engineVersion = m(/rv:([\d.]+)/);
  } else if (/Chrome\//.test(ua)) {
    engine = 'Blink';
    engineVersion = major(m(/Chrome\/([\d.]+)/));
  } else if (/AppleWebKit/.test(ua)) {
    engine = 'WebKit';
    engineVersion = m(/AppleWebKit\/([\d.]+)/);
  }

  let device: Parsed['device'] = 'Desktop';
  if (os === 'iPadOS' || /Tablet/i.test(ua) || (os === 'Android' && !/Mobile/.test(ua))) device = 'Tablet';
  else if (/Mobi|iPhone|iPod/.test(ua)) device = 'Mobile';

  return { browser, version, engine, engineVersion, os, osVersion, device };
}

/** Windows 11 reports platformVersion 13 or higher through client hints. */
export function windowsName(platformVersion: string): string {
  const maj = Number(major(platformVersion));
  if (!Number.isFinite(maj)) return '';
  if (maj >= 13) return '11';
  if (maj > 0) return '10';
  return '8.1 or older';
}

export function macName(version: string): string {
  const name = MAC_NAMES[Number(major(version))];
  return name ? `${version.replace(/\.0$/, '')} (${name})` : version.replace(/\.0$/, '');
}

const GREASE = /not.?a.?brand|^chromium$/i;
const BRAND_NAMES: Record<string, string> = {
  'Google Chrome': 'Chrome',
  'Microsoft Edge': 'Microsoft Edge',
  'Opera': 'Opera',
  'Opera GX': 'Opera GX',
  'Brave': 'Brave',
  'Vivaldi': 'Vivaldi',
  'Samsung Internet': 'Samsung Internet',
  'YaBrowser': 'Yandex Browser',
  'Yandex': 'Yandex Browser',
  'DuckDuckGo': 'DuckDuckGo',
  'Arc': 'Arc',
};

/** Choose the most specific brand from a client-hints brand list. */
export function pickBrand(brands: { brand: string; version: string }[]): { brand: string; version: string } | null {
  const real = brands.filter((b) => !GREASE.test(b.brand));
  const known = real.find((b) => BRAND_NAMES[b.brand] && b.brand !== 'Google Chrome') ?? real.find((b) => b.brand === 'Google Chrome');
  const pick = known ?? real[0] ?? brands.find((b) => /^chromium$/i.test(b.brand));
  if (!pick) return null;
  return { brand: BRAND_NAMES[pick.brand] ?? pick.brand, version: pick.version };
}

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="what-is-my-browser"]');

if (root) {
  const q = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const big = q('wmb-big');
  const sub = q('wmb-sub');
  const statBrowser = q('wmb-browser');
  const statEngine = q('wmb-engine');
  const statOs = q('wmb-os');
  const statDevice = q('wmb-device');
  const report = q('wmb-report');
  const copyBtn = q<HTMLButtonElement>('wmb-copy');
  const values = new Map<string, HTMLElement>();
  root.querySelectorAll<HTMLElement>('[data-wmb-value]').forEach((el) => values.set(el.dataset.wmbValue!, el));

  type UAData = {
    brands?: { brand: string; version: string }[];
    mobile?: boolean;
    platform?: string;
    getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
  };
  const nav = navigator as Navigator & {
    userAgentData?: UAData;
    globalPrivacyControl?: boolean;
    brave?: { isBrave?: () => Promise<boolean> };
    msDoNotTrack?: string;
  };

  const set = (key: string, text: string) => {
    const el = values.get(key);
    if (el && el.textContent !== text) el.textContent = text;
  };

  const parsed = parseUA(navigator.userAgent, navigator.maxTouchPoints || 0);
  const info = {
    browser: parsed.browser,
    version: parsed.version,
    engine: parsed.engine,
    engineVersion: parsed.engineVersion,
    os: parsed.os,
    osVersion: parsed.osVersion,
    device: parsed.device as string,
    arch: '',
    model: '',
    source: 'User agent string',
  };

  function tzOffset(): string {
    const off = -new Date().getTimezoneOffset();
    const sign = off >= 0 ? '+' : '-';
    const abs = Math.abs(off);
    return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  }

  function storageAvailable(): string {
    try {
      const k = '__wmb_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return 'Available';
    } catch {
      return 'Blocked or unavailable';
    }
  }

  function dnt(): string {
    const w = window as Window & { doNotTrack?: string | null };
    // Chromium and Firefox expose the property as null when the user hasn't set it.
    const supported = 'doNotTrack' in navigator || 'doNotTrack' in w || 'msDoNotTrack' in navigator;
    if (!supported) return 'Not supported by this browser';
    const v = nav.doNotTrack ?? w.doNotTrack ?? nav.msDoNotTrack;
    if (v === '1' || v === 'yes') return 'On';
    if (v === '0' || v === 'no') return 'Off';
    return 'Not set';
  }

  function gpc(): string {
    if (nav.globalPrivacyControl === true) return 'On (sent to every site)';
    if (nav.globalPrivacyControl === false) return 'Off';
    return 'Not supported by this browser';
  }

  function render(): void {
    const ver = info.version ? ` ${major(info.version)}` : '';
    big.textContent = `${info.browser}${ver}`;
    const osText = `${info.os}${info.osVersion ? ` ${info.osVersion}` : ''}`;
    const deviceText = info.device === 'Desktop' ? 'desktop or laptop' : info.device.toLowerCase();
    sub.textContent = `on ${osText}, ${deviceText}${info.model ? ` (${info.model})` : ''}`;

    statBrowser.textContent = `${info.browser}${ver}`;
    statEngine.textContent = info.engine;
    statOs.textContent = osText;
    statDevice.textContent = info.device === 'Desktop' ? 'Desktop or laptop' : info.device;

    const touch = navigator.maxTouchPoints || 0;
    const dpr = window.devicePixelRatio || 1;
    set('fullVersion', info.version || 'Not reported');
    set('engine', `${info.engine}${info.engineVersion ? ` ${info.engineVersion}` : ''}`);
    set('os', osText);
    set('arch', info.arch || 'Not reported');
    set('model', info.model || (info.device === 'Desktop' ? 'Not reported (desktop browsers send none)' : 'Not reported'));
    set('source', info.source);
    set('cookies', navigator.cookieEnabled ? 'Enabled' : 'Disabled');
    set('storage', storageAvailable());
    set('js', 'Enabled');
    set('languages', (navigator.languages?.length ? navigator.languages : [navigator.language]).join(', '));
    let tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    } catch {
      tz = '';
    }
    set('timezone', `${tz ? `${tz}, ` : ''}${tzOffset()}`);
    set('screen', `${screen.width} × ${screen.height} at ${Number(dpr.toFixed(2))}× pixel ratio`);
    set('viewport', `${window.innerWidth} × ${window.innerHeight}`);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    set('touch', touch > 0 ? `Yes, up to ${touch} touch point${touch === 1 ? '' : 's'}${coarse ? ' (touch is the main input)' : ''}` : 'No touch screen reported');
    set('dnt', dnt());
    set('gpc', gpc());
    set('ua', navigator.userAgent || 'Empty');

    report.textContent = [
      `Browser: ${info.browser} ${info.version}`.trim(),
      `Engine: ${values.get('engine')?.textContent ?? ''}`,
      `Operating system: ${osText}`,
      `Device type: ${statDevice.textContent}`,
      ...ROWS.filter(([k]) => !['fullVersion', 'engine', 'os'].includes(k)).map(
        ([k, label]) => `${label}: ${values.get(k)?.textContent ?? ''}`
      ),
    ].join('\n');
  }

  async function refine(): Promise<void> {
    const data = nav.userAgentData;
    if (!data) return;
    const low = data.brands ? pickBrand(data.brands) : null;
    if (low) {
      info.browser = low.brand;
      info.version = low.version;
    }
    if (typeof data.mobile === 'boolean' && info.device !== 'Tablet') info.device = data.mobile ? 'Mobile' : info.device;
    info.source = 'User-Agent Client Hints';
    render();
    if (typeof data.getHighEntropyValues !== 'function') return;
    let hi: Record<string, unknown>;
    try {
      hi = await data.getHighEntropyValues(['platformVersion', 'fullVersionList', 'architecture', 'bitness', 'model', 'formFactors']);
    } catch {
      return;
    }
    const full = Array.isArray(hi.fullVersionList) ? pickBrand(hi.fullVersionList as { brand: string; version: string }[]) : null;
    if (full) {
      info.browser = full.brand;
      info.version = full.version;
    }
    const platform = String(hi.platform ?? data.platform ?? '');
    const pv = String(hi.platformVersion ?? '');
    if (platform === 'Windows' && pv) {
      info.os = 'Windows';
      info.osVersion = windowsName(pv);
    } else if (platform === 'macOS' && pv) {
      info.os = 'macOS';
      info.osVersion = macName(pv);
    } else if (platform === 'Android' && pv) {
      info.os = 'Android';
      info.osVersion = pv.replace(/(\.0)+$/, '');
    } else if (platform === 'Chrome OS' || platform === 'ChromeOS') {
      info.os = 'ChromeOS';
      info.osVersion = pv;
    }
    if (info.engine === 'Blink') info.engineVersion = major(info.version);
    const arch = String(hi.architecture ?? '');
    const bits = String(hi.bitness ?? '');
    if (arch) info.arch = `${arch === 'arm' ? 'ARM' : arch === 'x86' ? 'x86' : arch}${bits ? ` ${bits}-bit` : ''}`;
    if (hi.model) info.model = String(hi.model);
    const forms = Array.isArray(hi.formFactors) ? (hi.formFactors as string[]) : [];
    if (forms.includes('Tablet')) info.device = 'Tablet';
    else if (forms.includes('Mobile')) info.device = 'Mobile';
    info.source = 'User-Agent Client Hints, including high-entropy values';
    render();
  }

  async function checkBrave(): Promise<void> {
    try {
      if (nav.brave && typeof nav.brave.isBrave === 'function' && (await nav.brave.isBrave())) {
        info.browser = 'Brave';
        render();
      }
    } catch {
      /* Not Brave. */
    }
  }

  let queued = false;
  window.addEventListener('resize', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      render();
    });
  });

  render();
  void refine().then(checkBrave);
  copyBtn.disabled = false;
}
