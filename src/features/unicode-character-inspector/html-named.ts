// he ships without type declarations; type the one function used here.
// @ts-ignore
import heLib from 'he';

const he = heLib as { encode(text: string, options?: { useNamedReferences?: boolean; encodeEverything?: boolean }): string };

/** The HTML named character reference for a code point, if HTML defines one. */
export function htmlNamed(ch: string): string | null {
  const e = he.encode(ch, { useNamedReferences: true, encodeEverything: true });
  return e.startsWith('&') && !e.startsWith('&#') ? e : null;
}
