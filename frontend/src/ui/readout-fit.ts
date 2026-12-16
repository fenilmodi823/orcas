/**
 * Stage B.2 Fix 1: a row of readouts shares one number size, fitted to its
 * widest value. JetBrains Mono advances 0.6 em per glyph (measured 2026-11-17:
 * 13.2 px at 22 px; "35785.4" = 92.4 px against a 92 px scroll width), so
 * the CSS can size the numbers from a character count alone.
 */

/** The floor: GEO's "35785.4". Below it every LEO and GEO row keeps one size as it moves. */
export const MIN_FIT_CHARS = 7;

/** Characters on screen: code points, so "10⁶" counts 3. */
export function readoutChars(text: string): number {
  return [...text].length;
}

/** The widest value in a row. */
export function rowChars(texts: readonly string[]): number {
  return texts.reduce((n, t) => Math.max(n, readoutChars(t)), 0);
}

/** What a fitted row sets as --readout-chars. */
export function fitChars(texts: readonly string[]): number {
  return Math.max(MIN_FIT_CHARS, rowChars(texts));
}
