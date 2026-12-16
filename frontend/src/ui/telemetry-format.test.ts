import { describe, expect, it } from 'vitest';
import { formatTelemetryParts, formatTelemetryValue } from './telemetry-format.js';

describe('formatTelemetryParts (R3 B.33)', () => {
  it('splits scientific notation into mantissa and signed ASCII exponent', () => {
    expect(formatTelemetryParts(6.9323e-4, 4)).toEqual({ mantissa: '6.9323 × 10', exponent: '-4' });
    expect(formatTelemetryParts(1.6e6, 1)).toEqual({ mantissa: '1.6 × 10', exponent: '6' });
  });

  it('returns plain decimal with null exponent for ordinary magnitudes', () => {
    expect(formatTelemetryParts(35785.4, 1)).toEqual({ mantissa: '35785.4', exponent: null });
    expect(formatTelemetryParts(0, 2)).toEqual({ mantissa: '0.00', exponent: null });
  });

  it('keeps formatTelemetryValue returning joined string for CSV and aria callers', () => {
    expect(formatTelemetryValue(6.9323e-4, 4)).toBe('6.9323 × 10⁻⁴');
    expect(formatTelemetryValue(35785.4, 1)).toBe('35785.4');
  });
});
