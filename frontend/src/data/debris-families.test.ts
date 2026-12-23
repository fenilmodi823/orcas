import { describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from './catalog-types.js';
import {
  countDebrisFamily,
  DEBRIS_FAMILIES,
  isDebrisFamilyId,
  matchesDebrisFamily,
} from './debris-families.js';
import { EMPTY_FILTERS, matchesFilters } from './object-filters.js';
import { filtersFromSearch, writeFilters } from '../simulation/filter-url.js';

function fakeObject(norad: string, objectId: string, type = ObjType.Debris): ObjectMeta {
  return {
    norad: norad as ObjectMeta['norad'],
    name: `OBJ-${norad}`,
    objectId,
    type,
    orbitClass: OrbitClass.LEO,
    isActive: true,
    sourceType: 'real',
    source: 'spacetrack-gp',
    epochMs: Date.UTC(2026, 11, 21),
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record: {
      OBJECT_NAME: `OBJ-${norad}`,
      OBJECT_ID: objectId,
      EPOCH: '2026-12-21T00:00:00Z',
      MEAN_MOTION: 14.2,
      ECCENTRICITY: 0.002,
      INCLINATION: 98.9,
      RA_OF_ASC_NODE: 0,
      ARG_OF_PERICENTER: 0,
      MEAN_ANOMALY: 0,
      EPHEMERIS_TYPE: 0,
      CLASSIFICATION_TYPE: 'U',
      NORAD_CAT_ID: norad,
      ELEMENT_SET_NO: 999,
      REV_AT_EPOCH: 1,
      BSTAR: 0,
      MEAN_MOTION_DOT: 0,
      MEAN_MOTION_DDOT: 0,
    },
  };
}

describe('debris-families', () => {
  const objects = [
    fakeObject('30167', '1999-025DQ'),
    fakeObject('34454', '1993-036SX'),
    fakeObject('34001', '1997-051AB'),
    fakeObject('49863', '1982-092C'),
    fakeObject('25544', '1998-067A', ObjType.Payload),
  ];

  it('matches real International Designator launch prefixes for all 3 breakup clouds', () => {
    expect(DEBRIS_FAMILIES).toHaveLength(3);
    expect(matchesDebrisFamily(objects[0], 'fengyun-1c')).toBe(true);
    expect(countDebrisFamily(objects, 'fengyun-1c')).toBe(1);
    expect(countDebrisFamily(objects, 'iridium-cosmos-2009')).toBe(2);
    expect(countDebrisFamily(objects, 'cosmos-1408')).toBe(1);
    expect(matchesFilters(objects[0], { ...EMPTY_FILTERS, family: 'fengyun-1c' })).toBe(true);
    expect(matchesFilters(objects[4], { ...EMPTY_FILTERS, family: 'fengyun-1c' })).toBe(false);
  });

  it('round-trips ?family= cleanly through filter-url and ignores unknown ids', () => {
    expect(isDebrisFamilyId('fengyun-1c')).toBe(true);
    expect(isDebrisFamilyId('bogus')).toBe(false);
    const params = writeFilters(new URLSearchParams(), { ...EMPTY_FILTERS, family: 'iridium-cosmos-2009' });
    expect(params.get('family')).toBe('iridium-cosmos-2009');
    expect(filtersFromSearch(params).family).toBe('iridium-cosmos-2009');
    expect(filtersFromSearch(new URLSearchParams('family=unknown')).family).toBeNull();
  });
});
