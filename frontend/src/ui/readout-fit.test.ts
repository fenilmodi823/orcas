import { describe, expect, it } from 'vitest';
import { fitChars, MIN_FIT_CHARS, readoutChars, rowChars } from './readout-fit.js';
import { formatTelemetryValue } from './telemetry-format.js';

describe('readout fit (Stage B.2 Fix 1)', () => {
  it('counts code points, so superscript digits count once', () => {
    expect(readoutChars('1.6 × 10⁶')).toBe(9);
    expect(readoutChars('35785.4')).toBe(7);
  });
  it('takes the widest value in a row', () => {
    expect(rowChars(['35785.4', '3.07', '0.72'])).toBe(7);
  });
  it('never goes below the floor, so LEO and GEO rows keep one size as they move', () => {
    expect(MIN_FIT_CHARS).toBe(7);
    expect(fitChars(['419.2', '7.67', '51.63'])).toBe(7);
    expect(fitChars(['99999.9', '1.20', '63.40'])).toBe(7);
    // An HEO crossing 100,000 km steps up once, to 8, and stays there for the selection.
    expect(fitChars(['100000.0', '1.20', '63.40'])).toBe(8);
  });
  it('covers the widest values the formatter can produce (cislunar to 1,000 AU)', () => {
    expect(formatTelemetryValue(1_608_856, 1)).toBe('1.6 × 10⁶');
    expect(fitChars([formatTelemetryValue(1_608_856, 1), '-12.34', '179.99'])).toBe(9);
    expect(readoutChars(formatTelemetryValue(-2.58e10, 2))).toBe(12);
  });
});
