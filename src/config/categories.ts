/** The 13 tool categories. Order controls sidebar + homepage section order. */
export const CATEGORIES = [
  {
    slug: 'passwords',
    name: 'Passwords & Secrets',
    shortName: 'Passwords',
    description:
      'Generate and evaluate passwords, passphrases, PINs and other secrets, all created locally in your browser with cryptographically secure randomness.',
    icon: 'key',
  },
  {
    slug: 'privacy',
    name: 'Privacy Tools',
    shortName: 'Privacy',
    description:
      'See what your browser reveals, check whether a password has appeared in a breach, strip trackers from links and clean hidden metadata from files.',
    icon: 'shield-lock',
  },
  {
    slug: 'encoding',
    name: 'Encoding & Decoding',
    shortName: 'Encoding',
    description:
      'Convert between text encodings: Base64, URL encoding, HTML entities, JWTs and more, instantly and entirely offline.',
    icon: 'binary',
  },
  {
    slug: 'crypto',
    name: 'Crypto & Keys',
    shortName: 'Crypto',
    description:
      'Hashes, HMACs, UUIDs and encryption keys computed with the Web Crypto API built into your browser.',
    icon: 'lock-square',
  },
  {
    slug: 'text',
    name: 'Text & Data',
    shortName: 'Text',
    description:
      'Format, validate, compare and transform text and data: JSON, regular expressions, Markdown, diffs and everyday text utilities.',
    icon: 'file-text',
  },
  {
    slug: 'datetime',
    name: 'Date & Time',
    shortName: 'Date & Time',
    description:
      'Unix timestamps, cron expressions and timezone conversions, computed live without sending anything anywhere.',
    icon: 'clock',
  },
  {
    slug: 'images',
    name: 'Images & Files',
    shortName: 'Images',
    description:
      'QR codes, EXIF metadata, image compression and file conversions processed on your device. Files never upload to a server.',
    icon: 'photo',
  },
  {
    slug: 'pdf',
    name: 'PDF & Documents',
    shortName: 'PDF',
    description:
      'Merge, split, sign and convert PDF files in your browser. Documents are read and rebuilt on your device and never upload to a server.',
    icon: 'file-type-pdf',
  },
  {
    slug: 'media',
    name: 'Camera, Mic & Screen',
    shortName: 'Media',
    description:
      'Test your webcam and microphone or record your screen, entirely in the browser. Nothing is streamed or uploaded, and recordings save straight to your device.',
    icon: 'camera',
  },
  {
    slug: 'device',
    name: 'Device & Browser Tests',
    shortName: 'Device Tests',
    description:
      'Check your keyboard, mouse, screen and browser: dead pixels, refresh rate, resolution, click speed and what your browser reports about itself, all tested locally.',
    icon: 'device-desktop',
  },
  {
    slug: 'network',
    name: 'Network & Web',
    shortName: 'Network',
    description:
      'IP, DNS and subnet utilities for network debugging. Tools that must call an external service say so clearly on the page.',
    icon: 'world',
  },
  {
    slug: 'developer',
    name: 'Developer & SEO Tools',
    shortName: 'Dev & SEO',
    description:
      'Minify and format CSS and HTML, work out chmod values, convert units, and build meta tags, robots.txt files and UTM links, with a preview of how a page looks in search.',
    icon: 'code',
  },
  {
    slug: 'math',
    name: 'Math & Color',
    shortName: 'Math & Color',
    description:
      'Number base conversions, color format conversions and quick calculators for developers and designers.',
    icon: 'calculator',
  },
] as const;

export const CATEGORY_SLUGS = [
  'passwords',
  'privacy',
  'encoding',
  'crypto',
  'text',
  'datetime',
  'images',
  'pdf',
  'media',
  'device',
  'network',
  'developer',
  'math',
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export function getCategory(slug: CategorySlug) {
  const cat = CATEGORIES.find((c) => c.slug === slug);
  if (!cat) throw new Error(`Unknown category: ${slug}`);
  return cat;
}
