import { describe, expect, it } from 'vitest';
import { alfanoMaxPc, NASA_PC_THRESHOLD, satrecFromOmm, simulateAvoidanceManeuver, type OmmRecord } from '../src/index.js';

const IRIDIUM_33: OmmRecord = {
  OBJECT_NAME: 'IRIDIUM 33',
  OBJECT_ID: '1997-051C',
  EPOCH: '2009-02-09T18:49:39.281952Z',
  MEAN_MOTION: 14.34219863,
  ECCENTRICITY: 0.0002288,
  INCLINATION: 86.3994,
  RA_OF_ASC_NODE: 121.7028,
  ARG_OF_PERICENTER: 85.1644,
  MEAN_ANOMALY: 274.9812,
  EPHEMERIS_TYPE: 0,
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: '24946',
  ELEMENT_SET_NO: 999,
  REV_AT_EPOCH: 59733,
  BSTAR: 0.000047668,
  MEAN_MOTION_DOT: 0.00000153,
  MEAN_MOTION_DDOT: 0,
};

const COSMOS_2251: OmmRecord = {
  OBJECT_NAME: 'COSMOS 2251',
  OBJECT_ID: '1993-036A',
  EPOCH: '2009-02-09T11:57:36.890496Z',
  MEAN_MOTION: 14.31135643,
  ECCENTRICITY: 0.0016027,
  INCLINATION: 74.0355,
  RA_OF_ASC_NODE: 19.4646,
  ARG_OF_PERICENTER: 98.7014,
  MEAN_ANOMALY: 261.5952,
  EPHEMERIS_TYPE: 0,
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: '22675',
  ELEMENT_SET_NO: 999,
  REV_AT_EPOCH: 81741,
  BSTAR: 0.0000095251,
  MEAN_MOTION_DOT: -1e-8,
  MEAN_MOTION_DDOT: 0,
};

const TCA_2009_MS = Date.parse('2009-02-10T16:55:59.796Z');
const ORBIT_PERIOD_S = 86_400 / 14.34219863;

describe('alfanoMaxPc', () => {
  it('matches the 2009 Iridium-Cosmos golden value (~9.0e-4 at 698 m, 20 m HBR, AR 3)', () => {
    const res = alfanoMaxPc(0.698);
    expect(res.isContact).toBe(false);
    expect(res.value).toBeCloseTo(9.05e-4, 4);
  });

  it('reports contact when miss distance is inside the hard-body radius', () => {
    expect(alfanoMaxPc(0.015)).toEqual({ value: 1, isContact: true });
  });
});

describe('simulateAvoidanceManeuver', () => {
  const iridium = satrecFromOmm(IRIDIUM_33);
  const cosmos = satrecFromOmm(COSMOS_2251);

  it('produces exact zero divergence when delta-v is zero', () => {
    const res = simulateAvoidanceManeuver(iridium, cosmos, '24946', '22675', TCA_2009_MS, {
      leadTimeS: 3 * ORBIT_PERIOD_S,
      dvRadialMS: 0,
      dvTransverseMS: 0,
      dvNormalMS: 0,
    });
    expect(res.nominalMissKm).toBeCloseTo(0.698, 2);
    expect(Math.abs(res.missDistanceKm - res.nominalMissKm)).toBeLessThan(1e-6);
    expect(Math.abs(res.tcaShiftS)).toBeLessThan(0.01);
    expect(res.relativeSpeedKmS).toBeCloseTo(11.647, 1);
    expect(res.nominalMaxPc).toBeGreaterThan(NASA_PC_THRESHOLD);
    expect(res.deflectedArcJ2000Km.length).toBeGreaterThan(100);
    expect(res.deflectedArcJ2000Km.every(Number.isFinite)).toBe(true);
  });

  it('shows a 5 cm/s retrograde or 10 cm/s prograde burn 3 orbits prior drops 2009 max P_c below NASA 1e-4', () => {
    // At the 102 deg crossing geometry, 5 cm/s along-track over 3 orbits shifts B-plane miss by ~1.7 km.
    // Retrograde adds to the 698 m pre-event miss (~2.4 km); +10 cm/s prograde crosses through and opens to ~2.7 km.
    const retro = simulateAvoidanceManeuver(iridium, cosmos, '24946', '22675', TCA_2009_MS, {
      leadTimeS: 3 * ORBIT_PERIOD_S,
      dvRadialMS: 0,
      dvTransverseMS: -0.05,
      dvNormalMS: 0,
    });
    expect(retro.missDistanceKm).toBeGreaterThan(2.1);
    expect(retro.maxPc).toBeLessThan(NASA_PC_THRESHOLD);

    const pro10 = simulateAvoidanceManeuver(iridium, cosmos, '24946', '22675', TCA_2009_MS, {
      leadTimeS: 3 * ORBIT_PERIOD_S,
      dvRadialMS: 0,
      dvTransverseMS: 0.1,
      dvNormalMS: 0,
    });
    expect(pro10.missDistanceKm).toBeGreaterThan(2.1);
    expect(pro10.maxPc).toBeLessThan(NASA_PC_THRESHOLD);
  });
});
