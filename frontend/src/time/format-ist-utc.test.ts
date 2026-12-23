import { describe, expect, it } from 'vitest';
import {
  formatCompactIstChip,
  formatCompactIstMini,
  formatIstEpochWithUtc,
  formatIstPassRange,
  formatIstWithUtc,
} from './format-ist-utc.js';

describe('format-ist-utc', () => {
  it('formats same-day timestamps in IST with compact UTC in brackets', () => {
    const ms = Date.parse('2026-12-22T10:54:53Z');
    expect(formatIstWithUtc(ms)).toBe('2026-12-22 16:24:53 IST (10:54:53 UTC)');
  });

  it('includes the UTC date inside brackets when IST has crossed midnight ahead of UTC', () => {
    const ms = Date.parse('2026-12-22T20:00:00Z');
    expect(formatIstWithUtc(ms)).toBe('2026-12-23 01:30:00 IST (2026-12-22 20:00:00 UTC)');
  });

  it('omits the IST date for same-day StatusPill epochs and includes it for older days', () => {
    const ms = Date.parse('2026-09-20T06:22:00Z');
    expect(formatIstEpochWithUtc(ms, Date.parse('2026-09-20T09:00:00Z'))).toBe('11:52:00 IST (06:22:00 UTC)');
    expect(formatIstEpochWithUtc(ms, Date.parse('2026-09-22T09:00:00Z'))).toBe('2026-09-20 11:52:00 IST (06:22:00 UTC)');
  });

  it('formats pass start-to-end ranges in IST with bracketed UTC', () => {
    const aos = Date.parse('2026-12-22T13:26:00Z');
    const los = Date.parse('2026-12-22T13:32:00Z');
    expect(formatIstPassRange(aos, los)).toBe('18:56 → 19:02 IST (13:26–13:32 UTC)');
  });

  it('formats compact phone chip and minimized clock strings cleanly', () => {
    const ms = Date.parse('2026-12-22T02:51:46Z');
    expect(formatCompactIstChip(ms, Date.parse('2026-12-22T05:00:00Z'))).toBe('08:21 IST');
    expect(formatCompactIstChip(ms, Date.parse('2026-12-24T05:00:00Z'))).toBe('12-22 08:21 IST');
    expect(formatCompactIstMini(ms)).toEqual({ ist: '08:21:46 IST', utcBracket: '(02:51 UTC)' });
  });
});
