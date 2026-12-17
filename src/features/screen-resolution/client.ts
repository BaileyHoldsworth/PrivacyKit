/**
 * What is my screen resolution. Reads window.screen, devicePixelRatio, the
 * viewport and a handful of display media queries, keeps them live on resize,
 * zoom and rotation, and makes a quick requestAnimationFrame refresh estimate.
 */

/** Common resolutions by physical pixels, landscape (long side first). */
const NAMES: Record<string, string> = {
  '1024x768': 'XGA',
  '1280x720': 'HD (720p)',
  '1280x800': 'WXGA',
  '1280x1024': 'SXGA',
  '1366x768': 'HD (WXGA)',
  '1440x900': 'WXGA+',
  '1600x900': 'HD+',
  '1680x1050': 'WSXGA+',
  '1920x1080': 'Full HD (1080p)',
  '1920x1200': 'WUXGA',
  '2048x1152': 'QWXGA',
  '2340x1080': 'FHD+ phone screen',
  '2400x1080': 'FHD+ phone screen',
  '2532x1170': 'iPhone 12, 13 or 14 screen',
  '2556x1179': 'iPhone 14 Pro, 15 or 16 screen',
  '2560x1080': 'UW-FHD (ultrawide)',
  '2560x1440': 'QHD (1440p)',
  '2560x1600': 'WQXGA',
  '2560x1664': 'MacBook Air 13-inch (M2 and later)',
  '2732x2048': 'iPad Pro 12.9-inch',
  '2736x1824': 'Surface Pro (3:2)',
  '2796x1290': 'iPhone 14 Pro Max, 15 Plus or 16 Plus screen',
  '2880x1800': 'Retina 15-inch MacBook Pro',
  '2880x1864': 'MacBook Air 15-inch',
  '3024x1964': 'MacBook Pro 14-inch',
  '3440x1440': 'UWQHD (ultrawide 1440p)',
  '3456x2234': 'MacBook Pro 16-inch',
  '3840x1600': 'UW4K (ultrawide)',
  '3840x2160': '4K UHD (2160p)',
  '4096x2160': 'DCI 4K',
  '4480x2520': 'iMac 24-inch (4.5K)',
  '5120x1440': 'DQHD (super ultrawide)',
  '5120x2160': '5K2K (ultrawide)',
  '5120x2880': '5K',
  '6016x3384': 'Pro Display XDR (6K)',
  '7680x4320': '8K UHD',
};

const RATIOS: [string, number][] = [
  ['16:9', 16 / 9],
  ['16:10', 16 / 10],
  ['4:3', 4 / 3],
  ['5:4', 5 / 4],
  ['3:2', 3 / 2],
  ['21:9', 21 / 9],
  ['32:9', 32 / 9],
  ['19.5:9', 19.5 / 9],
  ['20:9', 20 / 9],
  ['18:9', 2],
  ['1:1', 1],
];

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** "16:9" for 1920 × 1080; "683:384 (about 16:9)" for 1366 × 768. */
export function aspectRatio(w: number, h: number): string {
  if (!w || !h) return '–';
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const d = gcd(long, short);
  const exact = `${long / d}:${short / d}`;
  const r = long / short;
  // Reduced fractions with big terms (683:384) say less than a decimal does.
  const precise = long / d <= 64 ? exact : `${r.toFixed(2)}:1`;
  // 21:9 is a marketing name; 3440 × 1440 is really 43:18 (2.39:1).
  const near = RATIOS.find(([, v]) => Math.abs(r - v) / v < 0.025);
  // 8:5 is conventionally written 16:10, so an exact match takes the label.
  if (near && Math.abs(r - near[1]) < 1e-9) return near[0];
  if (near) return `${near[0]} (${precise})`;
  return precise;
}

export function resolutionName(w: number, h: number): string {
  const key = `${Math.max(w, h)}x${Math.min(w, h)}`;
  return NAMES[key] ?? '';
}

const KNOWN = Object.keys(NAMES).map((k) => k.split('x').map(Number) as [number, number]);

/** Physical pixels from CSS size and devicePixelRatio, snapped to known panels. */
export function physicalSize(cssW: number, cssH: number, dpr: number): [number, number] {
  const w = cssW * dpr;
  const h = cssH * dpr;
  const tol = Math.max(1.5, dpr);
  const portrait = h > w;
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const hit = KNOWN.find(([a, b]) => Math.abs(a - long) <= tol && Math.abs(b - short) <= tol);
  if (hit) return portrait ? [hit[1], hit[0]] : hit;
  return [Math.round(w), Math.round(h)];
}

/** Snap a measured frame rate to the nearest common refresh rate. */
export function snapHz(hz: number): number | null {
  const common = [30, 50, 60, 75, 90, 100, 120, 144, 165, 175, 180, 240, 360];
  const best = common.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a));
  return Math.abs(best - hz) / best < 0.04 ? best : null;
}

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="screen-resolution"]');

if (root) {
  const q = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const big = q('scr-big');
  const bigNote = q('scr-big-note');
  const out = {
    css: q('scr-css'),
    physical: q('scr-physical'),
    dpr: q('scr-dpr'),
    viewport: q('scr-viewport'),
    avail: q('scr-avail'),
    depth: q('scr-depth'),
    aspect: q('scr-aspect'),
    orient: q('scr-orient'),
  };
  const details = q<HTMLUListElement>('scr-details');
  const report = q('scr-report');
  const copyBtn = q<HTMLButtonElement>('scr-copy');
  const remeasure = q<HTMLButtonElement>('scr-hz-again');

  let hzText = 'Measuring…';
  let lastDetails = '';

  const mm = (query: string): boolean | null => {
    try {
      const m = window.matchMedia(query);
      // An unknown feature parses as "not all", which never matches.
      return m.media === 'not all' ? null : m.matches;
    } catch {
      return null;
    }
  };

  const times = (w: number, h: number) => `${w} × ${h}`;

  function orientation(): string {
    const o = screen.orientation;
    if (o && typeof o.type === 'string') {
      const kind = o.type.startsWith('portrait') ? 'Portrait' : 'Landscape';
      return `${kind} (${o.angle}°)`;
    }
    const p = mm('(orientation: portrait)');
    if (p === null) return 'Not reported';
    return p ? 'Portrait' : 'Landscape';
  }

  function dynamicRange(feature: 'dynamic-range' | 'video-dynamic-range'): string {
    if (mm(`(${feature}: high)`)) return 'High (HDR capable)';
    if (mm(`(${feature}: standard)`)) return 'Standard (SDR)';
    return 'Not reported by this browser';
  }

  function gamut(): string {
    if (mm('(color-gamut: rec2020)')) return 'Rec. 2020 (wider than P3)';
    if (mm('(color-gamut: p3)')) return 'Display P3 (wide colour)';
    if (mm('(color-gamut: srgb)')) return 'sRGB';
    return 'Not reported by this browser';
  }

  function updateSpeed(): string {
    if (mm('(update: fast)')) return 'fast (animation runs normally)';
    if (mm('(update: slow)')) return 'slow (e-ink or a slow display)';
    if (mm('(update: none)')) return 'none (printed or static output)';
    return 'Not reported by this browser';
  }

  function extended(): string {
    const s = screen as Screen & { isExtended?: boolean };
    if (typeof s.isExtended !== 'boolean') return 'Not reported by this browser';
    return s.isExtended ? 'Yes, this desktop spans more than one screen' : 'No, one screen';
  }

  function render(): void {
    const dpr = window.devicePixelRatio || 1;
    const sw = screen.width;
    const sh = screen.height;
    // Fractional scaling rounds the CSS size (2560 / 1.5 = 1706.67 becomes
    // 1707), so snap to a known panel size when one is within a pixel or two.
    const [pw, ph] = physicalSize(sw, sh, dpr);
    const scale = Math.round(dpr * 100);

    big.textContent = times(pw, ph);
    bigNote.textContent =
      dpr === 1
        ? 'Physical pixels. At 100% scaling websites see the same numbers.'
        : `Physical pixels. Websites see ${times(sw, sh)} CSS pixels because this screen runs at ${scale}% scaling.`;

    out.css.textContent = times(sw, sh);
    out.physical.textContent = times(pw, ph);
    out.dpr.textContent = Number.isInteger(dpr) ? String(dpr) : dpr.toFixed(3).replace(/0+$/, '');
    out.viewport.textContent = times(window.innerWidth, window.innerHeight);
    out.avail.textContent = times(screen.availWidth, screen.availHeight);
    const depth = screen.colorDepth;
    out.depth.textContent = depth ? `${depth}-bit` : '–';
    out.aspect.textContent = aspectRatio(pw, ph);
    out.orient.textContent = orientation();

    const name = resolutionName(pw, ph);
    const rows: [string, string][] = [
      ['Common name', name || 'No common name for this size'],
      ['Display scaling', `${scale}% (devicePixelRatio ${out.dpr.textContent}, includes browser zoom)`],
      ['Browser window (outer)', times(window.outerWidth, window.outerHeight)],
      ['Colour depth', depth ? `${depth}-bit, ${depth >= 30 ? Math.round(depth / 3) : 8} bits per channel` : 'Not reported'],
      ['HDR (dynamic-range)', dynamicRange('dynamic-range')],
      ['HDR video (video-dynamic-range)', dynamicRange('video-dynamic-range')],
      ['Colour gamut (color-gamut)', gamut()],
      ['Refresh rate (1-second estimate)', hzText],
      ['Update speed (update)', updateSpeed()],
      ['More than one screen', extended()],
    ];

    const key = JSON.stringify(rows);
    if (key !== lastDetails) {
      lastDetails = key;
      details.replaceChildren(
        ...rows.map(([k, v]) => {
          const li = document.createElement('li');
          const a = document.createElement('span');
          a.textContent = k;
          const b = document.createElement('span');
          b.textContent = v;
          li.append(a, b);
          return li;
        })
      );
    }

    report.textContent = [
      `Screen resolution (physical pixels): ${times(pw, ph)}`,
      `Screen size (CSS pixels): ${times(sw, sh)}`,
      `Device pixel ratio: ${out.dpr.textContent}`,
      `Viewport: ${out.viewport.textContent}`,
      `Available screen area: ${out.avail.textContent}`,
      `Aspect ratio: ${out.aspect.textContent}`,
      `Orientation: ${out.orient.textContent}`,
      ...rows.map(([k, v]) => `${k}: ${v}`),
      `Browser: ${navigator.userAgent}`,
    ].join('\n');
  }

  // Coalesce bursts of resize events into one render per frame.
  let queued = false;
  function schedule(): void {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      render();
    });
  }

  // devicePixelRatio changes (zoom, dragging to another monitor) fire no
  // resize in every browser, so watch a resolution query for the current value.
  let dprQuery: MediaQueryList | null = null;
  function watchDpr(): void {
    dprQuery?.removeEventListener('change', onDpr);
    try {
      dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      dprQuery.addEventListener('change', onDpr);
    } catch {
      dprQuery = null;
    }
  }
  function onDpr(): void {
    watchDpr();
    schedule();
  }

  function measureHz(): void {
    if (document.hidden) {
      hzText = 'Not measured: the tab was hidden';
      render();
      return;
    }
    remeasure.disabled = true;
    hzText = 'Measuring…';
    render();
    const stamps: number[] = [];
    const start = performance.now();
    const step = (t: number) => {
      stamps.push(t);
      if (t - start < 1000 && !document.hidden) {
        requestAnimationFrame(step);
        return;
      }
      const gaps = stamps.slice(1).map((v, i) => v - stamps[i]!).filter((v) => v > 0);
      gaps.sort((a, b) => a - b);
      const median = gaps[Math.floor(gaps.length / 2)];
      if (!median || document.hidden) {
        hzText = 'Could not measure (the tab was hidden or animation is paused)';
      } else {
        const hz = 1000 / median;
        const snapped = snapHz(hz);
        hzText = snapped ? `About ${snapped} Hz (measured ${hz.toFixed(1)})` : `About ${Math.round(hz)} Hz`;
      }
      remeasure.disabled = false;
      render();
    };
    requestAnimationFrame(step);
  }

  window.addEventListener('resize', schedule);
  screen.orientation?.addEventListener?.('change', schedule);
  window.addEventListener('orientationchange', schedule);
  for (const query of ['(dynamic-range: high)', '(color-gamut: p3)', '(color-gamut: rec2020)']) {
    try {
      window.matchMedia(query).addEventListener('change', schedule);
    } catch {
      /* Older engines without MediaQueryList events. */
    }
  }
  watchDpr();
  remeasure.addEventListener('click', measureHz);

  copyBtn.disabled = false;
  render();
  // Let the page settle before timing frames, so loading work doesn't skew it.
  window.setTimeout(measureHz, 400);
}
