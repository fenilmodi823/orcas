import { describe, expect, it } from 'vitest';
import {
  compassPoint8,
  ecefToTemeKm,
  geodeticToEcefKm,
  gmstRad,
  predictPasses,
  samplePassSkyArc,
  satrecFromOmm,
  topocentricAerDeg,
  WGS84_A_KM,
  writeHorizonFootprintJ2000Km,
  type OmmRecord,
} from '../src/index.js';

const ISS_OMM: OmmRecord = {
  OBJECT_NAME: 'ISS (ZARYA)',
  OBJECT_ID: '1998-067A',
  EPOCH: '2026-12-21T00:00:00Z',
  MEAN_MOTION: 15.5,
  ECCENTRICITY: 0.0005,
  INCLINATION: 51.64,
  RA_OF_ASC_NODE: 120,
  ARG_OF_PERICENTER: 45,
  MEAN_ANOMALY: 0,
  EPHEMERIS_TYPE: 0,
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: '25544',
  ELEMENT_SET_NO: 999,
  REV_AT_EPOCH: 60000,
  BSTAR: 0.00005,
  MEAN_MOTION_DOT: 0,
  MEAN_MOTION_DDOT: 0,
};

describe('topocentric pass & footprint physics', () => {
  it('places an overhead satellite at ~90 deg elevation and exact altitude slant range', () => {
    const obs = { latitudeDeg: 23.0225, longitudeDeg: 72.5714, altitudeKm: 0 };
    const gmst = gmstRad(new Date('2026-12-21T12:00:00Z'));
    const ecef = geodeticToEcefKm(obs);
    const norm = Math.hypot(ecef.x, ecef.y, ecef.z);
    // Satellite 420 km straight above observer along outward radial
    const scale = (norm + 420) / norm;
    const satTeme = ecefToTemeKm({ x: ecef.x * scale, y: ecef.y * scale, z: ecef.z * scale }, gmst);
    const look = topocentricAerDeg(satTeme, obs, gmst);
    expect(look.elevationDeg).toBeGreaterThan(89.5);
    expect(look.slantRangeKm).toBeCloseTo(420, 0);
  });

  it('predicts valid ISS passes over Ahmedabad in a 24h window with AOS < MaxEl < LOS', () => {
    const satrec = satrecFromOmm(ISS_OMM);
    const startMs = Date.UTC(2026, 11, 21, 0, 0, 0);
    const passes = predictPasses(satrec, '25544', { latitudeDeg: 23.0225, longitudeDeg: 72.5714 }, startMs, 86_400_000, 10, 5);
    expect(passes.length).toBeGreaterThan(0);
    for (const p of passes) {
      expect(p.aosMs).toBeLessThan(p.maxElMs);
      expect(p.maxElMs).toBeLessThan(p.losMs);
      expect(p.maxElevationDeg).toBeGreaterThanOrEqual(10);
      expect(p.maxElevationDeg).toBeLessThanOrEqual(90);
      expect(['optical', 'daylight', 'eclipsed']).toContain(p.visibility);
    }
  });

  it('writes a closed geometric horizon circle at WGS84_A_KM + 4 km radius', () => {
    const out = new Float32Array(33 * 3);
    const ok = writeHorizonFootprintJ2000Km({ x: WGS84_A_KM + 420, y: 0, z: 0 }, 32, out);
    expect(ok).toBe(true);
    // First and last points close the ring
    expect(out[0]).toBeCloseTo(out[32 * 3]!, 3);
    expect(out[1]).toBeCloseTo(out[32 * 3 + 1]!, 3);
    expect(out[2]).toBeCloseTo(out[32 * 3 + 2]!, 3);
    // Every point sits at Earth surface + 4 km lift
    const r0 = Math.hypot(out[0]!, out[1]!, out[2]!);
    expect(r0).toBeCloseTo(WGS84_A_KM + 4, 1);
  });

  it('maps azimuth angles to 8-point compass directions including wrap and negatives', () => {
    expect(compassPoint8(0)).toBe('N');
    expect(compassPoint8(22.4)).toBe('N');
    expect(compassPoint8(45)).toBe('NE');
    expect(compassPoint8(90)).toBe('E');
    expect(compassPoint8(135)).toBe('SE');
    expect(compassPoint8(180)).toBe('S');
    expect(compassPoint8(225)).toBe('SW');
    expect(compassPoint8(270)).toBe('W');
    expect(compassPoint8(315)).toBe('NW');
    expect(compassPoint8(359)).toBe('N');
    expect(compassPoint8(-45)).toBe('NW');
  });

  it('includes maxAzimuthDeg in predicted passes and samples sky arcs cleanly', () => {
    const satrec = satrecFromOmm(ISS_OMM);
    const obs = { latitudeDeg: 23.0225, longitudeDeg: 72.5714 };
    const startMs = Date.UTC(2026, 11, 21, 0, 0, 0);
    const passes = predictPasses(satrec, '25544', obs, startMs, 86_400_000, 10, 5);
    expect(passes.length).toBeGreaterThan(0);

    for (const p of passes) {
      expect(p.maxAzimuthDeg).toBeGreaterThanOrEqual(0);
      expect(p.maxAzimuthDeg).toBeLessThan(360);
    }

    const firstPass = passes[0]!;
    const arc = samplePassSkyArc(satrec, '25544', obs, firstPass.aosMs, firstPass.losMs, 17);
    expect(arc).toHaveLength(17);
    expect(arc[0]!.tMs).toBe(firstPass.aosMs);
    expect(arc[16]!.tMs).toBe(firstPass.losMs);
    for (const pt of arc) {
      expect(pt.azimuthDeg).toBeGreaterThanOrEqual(0);
      expect(pt.azimuthDeg).toBeLessThan(360);
      expect(pt.elevationDeg).toBeGreaterThanOrEqual(0);
    }
    const peakArcEl = Math.max(...arc.map((pt) => pt.elevationDeg));
    expect(Math.abs(peakArcEl - firstPass.maxElevationDeg)).toBeLessThanOrEqual(2);
  });
});
