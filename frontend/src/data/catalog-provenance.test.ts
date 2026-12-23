import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  describeOrigin,
  describeProvenance,
  formatAge,
  formatCreditLine,
  formatShortCredit,
  formatEpochUtc,
  isStale,
} from './catalog-provenance.js';
import { resetSiteMode, setDataAsOf } from './site-mode.js';
import { ObjType, OrbitClass } from './catalog-types.js';
import type { CatalogSnapshot, ObjectMeta } from './catalog-types.js';

const NOW_MS = Date.parse('2026-09-20T16:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function object(overrides: Partial<ObjectMeta> = {}): ObjectMeta {
  return {
    norad: '25544' as ObjectMeta['norad'],
    name: 'ISS (ZARYA)',
    objectId: '1998-067A',
    type: ObjType.Payload,
    orbitClass: OrbitClass.LEO,
    isActive: true,
    sourceType: 'real',
    source: 'celestrak',
    epochMs: NOW_MS - 2 * HOUR,
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record: {} as ObjectMeta['record'],
    ...overrides,
  };
}

function snapshot(objects: ObjectMeta[], rejected = 0): CatalogSnapshot {
  return {
    version: 1,
    fetchedAtMs: NOW_MS - 5 * 60_000,
    objects,
    byNorad: {},
    rejected: Array.from({ length: rejected }, () => ({
      reason: 'invalid-field-type' as const,
      detail: 'x',
      raw: null,
    })),
  };
}

describe('describeProvenance', () => {
  it('reports every distinct source, sorted', () => {
    const result = describeProvenance(
      snapshot([
        object({ source: 'spacetrack-gp' }),
        object({ source: 'celestrak' }),
        object({ source: 'spacetrack-gp' }),
      ]),
      'live',
      NOW_MS,
    );

    expect(result.sources).toEqual(['celestrak', 'spacetrack-gp']);
  });

  it('takes the newest and oldest element-set epoch', () => {
    const result = describeProvenance(
      snapshot([
        object({ epochMs: NOW_MS - 10 * DAY }),
        object({ epochMs: NOW_MS - 1 * HOUR }),
        object({ epochMs: NOW_MS - 3 * DAY }),
      ]),
      'live',
      NOW_MS,
    );

    expect(result.newestEpochMs).toBe(NOW_MS - 1 * HOUR);
    expect(result.oldestEpochMs).toBe(NOW_MS - 10 * DAY);
    expect(result.newestEpochAgeMs).toBe(HOUR);
    expect(result.newestEpochIsAhead).toBe(false);
  });

  it('never reports a negative age when upstream publishes ahead of now', () => {
    // Space-Track's gp class really does this - TESS and both VELAs were
    // ~23 h ahead on 2026-09-20. A readout must say "published ahead", not
    // show a negative number.
    const result = describeProvenance(
      snapshot([object({ epochMs: NOW_MS + 23 * HOUR })]),
      'live',
      NOW_MS,
    );

    expect(result.newestEpochIsAhead).toBe(true);
    expect(result.newestEpochAgeMs).toBe(0);
  });

  it('keeps snapshot age and element-set epoch as separate facts', () => {
    // RA14.D6: they are never merged into one number.
    const result = describeProvenance(snapshot([object({ epochMs: NOW_MS - 3 * DAY })]), 'live', NOW_MS);

    expect(result.fetchedAgeMs).toBe(5 * 60_000);
    expect(result.newestEpochAgeMs).toBe(3 * DAY);
  });

  it('takes a median epoch that one ahead-published outlier cannot move', () => {
    // TESS, published nine hours ahead, set the newest epoch on 2026-09-21.
    const result = describeProvenance(
      snapshot([
        object({ epochMs: NOW_MS - 3 * HOUR }),
        object({ epochMs: NOW_MS - 2 * HOUR }),
        object({ epochMs: NOW_MS - 1 * HOUR }),
        object({ epochMs: NOW_MS + 9 * HOUR }),
        object({ epochMs: NOW_MS - 4 * HOUR }),
      ]),
      'live',
      NOW_MS,
    );

    expect(result.newestEpochMs).toBe(NOW_MS + 9 * HOUR);
    expect(result.medianEpochMs).toBe(NOW_MS - 2 * HOUR);
  });

  it('averages the two middle epochs for an even count', () => {
    const result = describeProvenance(
      snapshot([object({ epochMs: NOW_MS - 4 * HOUR }), object({ epochMs: NOW_MS - 2 * HOUR })]),
      'live',
      NOW_MS,
    );

    expect(result.medianEpochMs).toBe(NOW_MS - 3 * HOUR);
  });

  it('carries the rejected count so silent drops are visible', () => {
    expect(describeProvenance(snapshot([object()], 4), 'live', NOW_MS).rejectedCount).toBe(4);
  });

  it('does not divide by an empty catalogue', () => {
    const result = describeProvenance(snapshot([]), 'unavailable', NOW_MS);

    expect(result.objectCount).toBe(0);
    expect(result.sources).toEqual([]);
    expect(Number.isFinite(result.newestEpochMs)).toBe(true);
    expect(result.newestEpochAgeMs).toBe(0);
  });
});

describe('formatAge', () => {
  it.each([
    [30_000, 'just now'],
    [5 * 60_000, '5 min ago'],
    [3 * HOUR, '3 h ago'],
    [DAY, '1 day ago'],
    [9 * DAY, '9 days ago'],
  ])('formats %ims as %s', (ms, expected) => {
    expect(formatAge(ms)).toBe(expected);
  });
});

describe('formatEpochUtc', () => {
  it('shows the epoch itself, to the second, in UTC', () => {
    expect(formatEpochUtc(Date.parse('2026-09-21T14:50:11.752Z'))).toBe('2026-09-21 14:50:11 UTC');
  });
});

describe('origin labelling', () => {
  it('treats anything but a live fetch as stale', () => {
    expect(isStale('live')).toBe(false);
    expect(isStale('cached')).toBe(true);
    expect(isStale('bundled')).toBe(true);
    expect(isStale('unavailable')).toBe(true);
  });

  it('explains each origin without jargon', () => {
    expect(describeOrigin('cached')).toContain('unreachable');
    expect(describeOrigin('bundled')).toContain('sample');
  });
});

describe('formatCreditLine', () => {
  const base = describeProvenance(snapshot([object({ source: 'celestrak', epochMs: NOW_MS - HOUR })]), 'live', NOW_MS);

  it('names every source with its documented attribution', () => {
    const line = formatCreditLine({ ...base, sources: ['celestrak', 'spacetrack-gp'] });

    expect(line).toContain('CelesTrak GP');
    expect(line).toContain('Space-Track.org, courtesy of USSPACECOM (18th Space Defense Squadron), GP catalogue');
    expect(line).toContain('Object types and decay dates: CelesTrak SATCAT.');
  });

  it('carries the element-set epoch and says positions are propagations', () => {
    const line = formatCreditLine(base);

    expect(line).toContain('median element-set epoch 2026-09-20 15:00:00 UTC');
    expect(line).toContain('Positions are SGP4 propagations, not observations.');
  });

  it('shows an unrecognised source by its id rather than dropping the attribution', () => {
    expect(formatCreditLine({ ...base, sources: ['some-new-feed'] })).toContain('some-new-feed');
  });
});

describe('formatShortCredit', () => {
  const base = describeProvenance(snapshot([object({ source: 'celestrak', epochMs: NOW_MS - HOUR })]), 'live', NOW_MS);

  it('names every source in one sentence (Stage B §5.7)', () => {
    expect(formatShortCredit({ ...base, sources: ['celestrak', 'spacetrack-gp'] }))
      .toBe('Data: CelesTrak; Space-Track.org, courtesy of USSPACECOM; JPL Horizons; ESA/Gaia/DPAC.');
  });
  it('never drops an unknown source', () => {
    expect(formatShortCredit({ ...base, sources: ['other-feed'] })).toBe('Data: other-feed; JPL Horizons; ESA/Gaia/DPAC.');
  });
});

describe('published origin', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    resetSiteMode();
  });

  it('describes the published snapshot', () => {
    expect(describeOrigin('published')).toContain('published');
  });

  it('is stale only once presentMs is clamped', () => {
    vi.stubEnv('VITE_DATA_MODE', 'static');
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
    setDataAsOf(NOW_MS);
    expect(isStale('published')).toBe(false);
    vi.setSystemTime(NOW_MS + 9 * DAY);
    expect(isStale('published')).toBe(true);
  });

  it('words a cached fallback by the site that served it', () => {
    expect(describeOrigin('cached')).toContain('backend');
    vi.stubEnv('VITE_DATA_MODE', 'static');
    expect(describeOrigin('cached')).toContain('published files');
  });
});
