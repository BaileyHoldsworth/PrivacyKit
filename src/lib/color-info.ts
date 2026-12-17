/**
 * Build-time colour facts for the /colors/<slug>/ pages: HSV and CMYK,
 * tint and shade scales, colour-wheel harmonies, WCAG checks and the nearest
 * CSS named colours. Distances are measured in OKLab, where equal steps look
 * roughly equal, rather than in raw RGB.
 */
import type { Rgb } from './color-math';
import { rgbToHex } from './color-math';

/** All 148 CSS Color Module Level 4 named colours (grey/gray spellings included). */
export const CSS_NAMED: Record<string, string> = {
  aliceblue: '#F0F8FF', antiquewhite: '#FAEBD7', aqua: '#00FFFF', aquamarine: '#7FFFD4', azure: '#F0FFFF',
  beige: '#F5F5DC', bisque: '#FFE4C4', black: '#000000', blanchedalmond: '#FFEBCD', blue: '#0000FF',
  blueviolet: '#8A2BE2', brown: '#A52A2A', burlywood: '#DEB887', cadetblue: '#5F9EA0', chartreuse: '#7FFF00',
  chocolate: '#D2691E', coral: '#FF7F50', cornflowerblue: '#6495ED', cornsilk: '#FFF8DC', crimson: '#DC143C',
  cyan: '#00FFFF', darkblue: '#00008B', darkcyan: '#008B8B', darkgoldenrod: '#B8860B', darkgray: '#A9A9A9',
  darkgreen: '#006400', darkgrey: '#A9A9A9', darkkhaki: '#BDB76B', darkmagenta: '#8B008B',
  darkolivegreen: '#556B2F', darkorange: '#FF8C00', darkorchid: '#9932CC', darkred: '#8B0000',
  darksalmon: '#E9967A', darkseagreen: '#8FBC8F', darkslateblue: '#483D8B', darkslategray: '#2F4F4F',
  darkslategrey: '#2F4F4F', darkturquoise: '#00CED1', darkviolet: '#9400D3', deeppink: '#FF1493',
  deepskyblue: '#00BFFF', dimgray: '#696969', dimgrey: '#696969', dodgerblue: '#1E90FF', firebrick: '#B22222',
  floralwhite: '#FFFAF0', forestgreen: '#228B22', fuchsia: '#FF00FF', gainsboro: '#DCDCDC', ghostwhite: '#F8F8FF',
  gold: '#FFD700', goldenrod: '#DAA520', gray: '#808080', green: '#008000', greenyellow: '#ADFF2F', grey: '#808080',
  honeydew: '#F0FFF0', hotpink: '#FF69B4', indianred: '#CD5C5C', indigo: '#4B0082', ivory: '#FFFFF0',
  khaki: '#F0E68C', lavender: '#E6E6FA', lavenderblush: '#FFF0F5', lawngreen: '#7CFC00', lemonchiffon: '#FFFACD',
  lightblue: '#ADD8E6', lightcoral: '#F08080', lightcyan: '#E0FFFF', lightgoldenrodyellow: '#FAFAD2',
  lightgray: '#D3D3D3', lightgreen: '#90EE90', lightgrey: '#D3D3D3', lightpink: '#FFB6C1', lightsalmon: '#FFA07A',
  lightseagreen: '#20B2AA', lightskyblue: '#87CEFA', lightslategray: '#778899', lightslategrey: '#778899',
  lightsteelblue: '#B0C4DE', lightyellow: '#FFFFE0', lime: '#00FF00', limegreen: '#32CD32', linen: '#FAF0E6',
  magenta: '#FF00FF', maroon: '#800000', mediumaquamarine: '#66CDAA', mediumblue: '#0000CD',
  mediumorchid: '#BA55D3', mediumpurple: '#9370DB', mediumseagreen: '#3CB371', mediumslateblue: '#7B68EE',
  mediumspringgreen: '#00FA9A', mediumturquoise: '#48D1CC', mediumvioletred: '#C71585', midnightblue: '#191970',
  mintcream: '#F5FFFA', mistyrose: '#FFE4E1', moccasin: '#FFE4B5', navajowhite: '#FFDEAD', navy: '#000080',
  oldlace: '#FDF5E6', olive: '#808000', olivedrab: '#6B8E23', orange: '#FFA500', orangered: '#FF4500',
  orchid: '#DA70D6', palegoldenrod: '#EEE8AA', palegreen: '#98FB98', paleturquoise: '#AFEEEE',
  palevioletred: '#DB7093', papayawhip: '#FFEFD5', peachpuff: '#FFDAB9', peru: '#CD853F', pink: '#FFC0CB',
  plum: '#DDA0DD', powderblue: '#B0E0E6', purple: '#800080', rebeccapurple: '#663399', red: '#FF0000',
  rosybrown: '#BC8F8F', royalblue: '#4169E1', saddlebrown: '#8B4513', salmon: '#FA8072', sandybrown: '#F4A460',
  seagreen: '#2E8B57', seashell: '#FFF5EE', sienna: '#A0522D', silver: '#C0C0C0', skyblue: '#87CEEB',
  slateblue: '#6A5ACD', slategray: '#708090', slategrey: '#708090', snow: '#FFFAFA', springgreen: '#00FF7F',
  steelblue: '#4682B4', tan: '#D2B48C', teal: '#008080', thistle: '#D8BFD8', tomato: '#FF6347',
  turquoise: '#40E0D0', violet: '#EE82EE', wheat: '#F5DEB3', white: '#FFFFFF', whitesmoke: '#F5F5F5',
  yellow: '#FFFF00', yellowgreen: '#9ACD32',
};

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export const hexRgb = (hex: string): Rgb => {
  const n = parseInt(hex.replace('#', ''), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};
const round = (c: Rgb): Rgb => ({ r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b) });

/** Hue in degrees, saturation and lightness in 0-100. */
export function hsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const sn = s / 100, ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return round({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 });
}

/** HSV/HSB: hue in degrees, saturation and value in 0-100. */
export function hsv({ r, g, b }: Rgb): { h: number; s: number; v: number } {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return { h: hsl({ r, g, b }).h, s: max === 0 ? 0 : ((max - min) / max) * 100, v: (max / 255) * 100 };
}

/** Naive (profile-free) CMYK in percent. */
export function cmyk({ r, g, b }: Rgb): { c: number; m: number; y: number; k: number } {
  const k = 1 - Math.max(r, g, b) / 255;
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const f = (x: number) => ((1 - x / 255 - k) / (1 - k)) * 100;
  return { c: f(r), m: f(g), y: f(b), k: k * 100 };
}

export function oklab({ r, g, b }: Rgb): { L: number; a: number; b: number } {
  const lr = toLinear(r), lg = toLinear(g), lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Euclidean distance in OKLab (often written ΔE OK), times 100 for readability. */
export function deltaE(x: Rgb, y: Rgb): number {
  const p = oklab(x), q = oklab(y);
  return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b) * 100;
}

export const luminance = ({ r, g, b }: Rgb) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
export function contrast(x: Rgb, y: Rgb): number {
  const a = luminance(x), b = luminance(y);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
/** WCAG ratios are compared unrounded but shown to two decimals. */
export const ratioText = (r: number) => `${(Math.floor(r * 100) / 100).toFixed(2)}:1`;

/** Mix toward white (amount > 0) or black (amount < 0) in sRGB. */
export function mix(c: Rgb, amount: number): Rgb {
  const t = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  return round({ r: c.r + (t - c.r) * k, g: c.g + (t - c.g) * k, b: c.b + (t - c.b) * k });
}

/** The grey with the same relative luminance. */
export function greyOf(c: Rgb): Rgb {
  const v = Math.round(fromLinear(luminance(c)));
  return { r: v, g: v, b: v };
}

/** Nearest colour from the 216-colour web-safe palette. */
export const webSafe = (c: Rgb): Rgb => ({ r: Math.round(c.r / 51) * 51, g: Math.round(c.g / 51) * 51, b: Math.round(c.b / 51) * 51 });

export interface NamedMatch {
  name: string;
  hex: string;
  distance: number;
}

/** CSS keywords for a hex, exact matches first; aliases (cyan/aqua) collapse to one entry each. */
export function nearestNamed(c: Rgb, count = 3): { exact: string[]; near: NamedMatch[] } {
  const hex = rgbToHex(c);
  const exact = Object.entries(CSS_NAMED).filter(([, h]) => h === hex).map(([n]) => n);
  const seen = new Set<string>([hex]);
  const near: NamedMatch[] = [];
  for (const [name, h] of Object.entries(CSS_NAMED)
    .map(([n, h]) => [n, h, deltaE(c, hexRgb(h))] as const)
    .sort((a, b) => a[2] - b[2])
    .map(([n, h]) => [n, h] as const)) {
    if (seen.has(h)) continue;
    seen.add(h);
    near.push({ name, hex: h, distance: deltaE(c, hexRgb(h)) });
    if (near.length >= count) break;
  }
  return { exact, near };
}

/** Plain-English name for a hue angle. */
export function hueName(h: number): string {
  const names: [number, string][] = [
    [15, 'red'], [45, 'orange'], [70, 'yellow'], [90, 'yellow-green'], [150, 'green'], [170, 'spring green'],
    [195, 'cyan'], [225, 'azure blue'], [255, 'blue'], [285, 'violet'], [320, 'magenta'], [345, 'rose'], [360, 'red'],
  ];
  return names.find(([max]) => h < max)?.[1] ?? 'red';
}

/** "#008080 is exactly teal" or "close to cadetblue". */
export function nameFor(c: Rgb): string {
  const { exact, near } = nearestNamed(c, 1);
  if (exact.length) return `exactly CSS ${exact[0]}`;
  const n = near[0]!;
  return n.distance < 2 ? `almost CSS ${n.name}` : n.distance < 6 ? `close to CSS ${n.name}` : `nearest keyword ${n.name}, not close`;
}
