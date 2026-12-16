const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
};

function toSuperscript(exponent: string): string {
  return exponent
    .split('')
    .map((char) => SUPERSCRIPT_DIGITS[char] ?? char)
    .join('');
}

export interface TelemetryParts {
  readonly mantissa: string;
  readonly exponent: string | null;
}

/**
 * Splits a formatted number into mantissa and plain-ASCII exponent (or null),
 * so DOM readouts can render exponents inside `<sup>` in JetBrains Mono
 * instead of Unicode superscript code points (R3 B.33).
 */
export function formatTelemetryParts(value: number, precision = 2): TelemetryParts {
  if (value === 0) return { mantissa: (0).toFixed(precision), exponent: null };
  const magnitude = Math.abs(value);
  const useScientific = magnitude < 1e-2 || magnitude >= 1e6;
  if (!useScientific) {
    return { mantissa: value.toFixed(precision), exponent: null };
  }
  const [rawMantissa, rawExponent] = value.toExponential(precision).split('e');
  const mantissa = String(Number(rawMantissa));
  const exponent = rawExponent.replace('+', '');
  return { mantissa: `${mantissa} × 10`, exponent };
}

/**
 * Formats a measurement the way Design.md §4 requires: proper scientific
 * notation for very small or very large magnitudes (4.2 × 10⁻³, never
 * 4.2e-3), plain tabular decimals otherwise. Kept for non-DOM callers (CSV, aria).
 */
export function formatTelemetryValue(value: number, precision = 2): string {
  const { mantissa, exponent } = formatTelemetryParts(value, precision);
  return exponent === null ? mantissa : `${mantissa}${toSuperscript(exponent)}`;
}
