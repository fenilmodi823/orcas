// object-filters.test.ts — values chosen from the ISS's real elements (n 15.5 rev/day, e 0.0007, i 51.63°, 1998-067A).
import { describe, expect, it } from 'vitest';
import { ObjType, OrbitClass } from './catalog-types.js';
import { EMPTY_FILTERS, countActiveFilters, isEmptyFilters, matchesFilters } from './object-filters.js';

const iss = {
  name: 'ISS (ZARYA)',
  type: ObjType.Payload,
  orbitClass: OrbitClass.LEO,
  isActive: true,
  objectId: '1998-067A',
  record: { MEAN_MOTION: 15.5, ECCENTRICITY: 0.0007, INCLINATION: 51.63 },
} as never;

const starlink = {
  name: 'STARLINK-31042',
  type: ObjType.Payload,
  orbitClass: OrbitClass.LEO,
  isActive: true,
  objectId: '2024-001A',
  record: { MEAN_MOTION: 15.06, ECCENTRICITY: 0.0002, INCLINATION: 53.16 },
} as never;

describe('object filters (Q45)', () => {
  it('an empty filter set shows everything', () => expect(matchesFilters(iss, EMPTY_FILTERS)).toBe(true));
  it('type, class and active', () => {
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, types: new Set(['debris']) })).toBe(false);
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, classes: new Set(['leo']) })).toBe(true);
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, active: 'inactive' })).toBe(false);
  });
  it('ranges are inclusive and open-ended', () => {
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, inclinationDeg: { min: 51, max: 52 } })).toBe(true);
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, periodMin: { min: 95, max: null } })).toBe(false); // 1440 / 15.5 = 92.9 min
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, launchYear: { min: 1998, max: 1998 } })).toBe(true);
  });
  it('perigee uses apsidesKm', () => {
    expect(matchesFilters(iss, { ...EMPTY_FILTERS, perigeeKm: { min: 300, max: 500 } })).toBe(true);
  });
  it('an object whose designator has no year never matches a year range', () => {
    expect(
      matchesFilters({ ...(iss as object), objectId: 'UNKNOWN' } as never, {
        ...EMPTY_FILTERS,
        launchYear: { min: 1900, max: 2100 },
      }),
    ).toBe(false);
  });
  it('constellation filter updates isEmptyFilters, countActiveFilters, and matchesFilters', () => {
    expect(isEmptyFilters(EMPTY_FILTERS)).toBe(true);
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    const filtered = { ...EMPTY_FILTERS, constellation: 'starlink' as const };
    expect(isEmptyFilters(filtered)).toBe(false);
    expect(countActiveFilters(filtered)).toBe(1);
    expect(matchesFilters(starlink, filtered)).toBe(true);
    expect(matchesFilters(iss, filtered)).toBe(false);
  });
});
