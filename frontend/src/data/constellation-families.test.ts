import { describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from './catalog-types.js';
import {
  CONSTELLATION_FAMILIES,
  constellationById,
  countConstellation,
  isConstellationId,
  matchesConstellation,
} from './constellation-families.js';

function fakeSat(
  norad: string,
  name: string,
  orbitClass: OrbitClass,
  meanMotion: number,
): ObjectMeta {
  return {
    norad: norad as ObjectMeta['norad'],
    name,
    objectId: '2024-001A',
    type: ObjType.Payload,
    orbitClass,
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
      OBJECT_NAME: name,
      OBJECT_ID: '2024-001A',
      EPOCH: '2026-12-21T00:00:00Z',
      MEAN_MOTION: meanMotion,
      ECCENTRICITY: 0.001,
      INCLINATION: 53.0,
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

describe('constellation-families', () => {
  const starlink = fakeSat('99901', 'STARLINK-31042', OrbitClass.LEO, 15.06);
  const oneweb = fakeSat('99902', 'ONEWEB-0512', OrbitClass.LEO, 13.15);
  const gps = fakeSat('99903', 'NAVSTAR 81 (USA 319)', OrbitClass.MEO, 2.0056);
  const galileo = fakeSat('99904', 'GSAT0224 (GALILEO 28)', OrbitClass.MEO, 1.7047);
  const glonass = fakeSat('99905', 'COSMOS 2432 (GLONASS)', OrbitClass.MEO, 2.131);
  const glonassCosmosOnly = fakeSat('99906', 'COSMOS 2545', OrbitClass.MEO, 2.131);
  const leoCosmos = fakeSat('99907', 'COSMOS 2542', OrbitClass.LEO, 15.4);
  const beidou = fakeSat('99908', 'BEIDOU-3 M21', OrbitClass.MEO, 1.862);
  const catalogue = [starlink, oneweb, gps, galileo, glonass, glonassCosmosOnly, leoCosmos, beidou];

  it('lists all 6 constellation IDs in order and validates ids', () => {
    expect(CONSTELLATION_FAMILIES.map((c) => c.id)).toEqual([
      'starlink',
      'oneweb',
      'gps',
      'galileo',
      'glonass',
      'beidou',
    ]);
    expect(isConstellationId('starlink')).toBe(true);
    expect(isConstellationId('bogus')).toBe(false);
    expect(isConstellationId(null)).toBe(false);
    expect(isConstellationId(undefined)).toBe(false);
    expect(constellationById('gps')?.label).toBe('GPS (NAVSTAR)');
  });

  it('matches all 6 operational constellations and excludes LEO COSMOS 2542 from GLONASS', () => {
    expect(matchesConstellation(starlink, 'starlink')).toBe(true);
    expect(matchesConstellation(oneweb, 'oneweb')).toBe(true);
    expect(matchesConstellation(gps, 'gps')).toBe(true);
    expect(matchesConstellation(galileo, 'galileo')).toBe(true);
    expect(matchesConstellation(glonass, 'glonass')).toBe(true);
    expect(matchesConstellation(glonassCosmosOnly, 'glonass')).toBe(true);
    expect(matchesConstellation(leoCosmos, 'glonass')).toBe(false);
    expect(matchesConstellation(beidou, 'beidou')).toBe(true);

    expect(countConstellation(catalogue, 'starlink')).toBe(1);
    expect(countConstellation(catalogue, 'oneweb')).toBe(1);
    expect(countConstellation(catalogue, 'gps')).toBe(1);
    expect(countConstellation(catalogue, 'galileo')).toBe(1);
    expect(countConstellation(catalogue, 'glonass')).toBe(2);
    expect(countConstellation(catalogue, 'beidou')).toBe(1);
  });
});
