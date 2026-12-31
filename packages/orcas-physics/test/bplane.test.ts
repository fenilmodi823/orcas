import { describe, expect, it } from 'vitest';
import {
  computeBPlaneEncounter,
  OBLIQUITY_J2000_RAD,
} from '../src/index.js';

describe('analytical B-plane projection and obliquity constant', () => {
  it('computes orthogonal LEO encounter B-plane geometry and Alfano covariance', () => {
    const res = computeBPlaneEncounter(
      { x: 7000.5, y: 0, z: 0 },
      { x: 0, y: 7.5, z: 0 },
      { x: 7000.0, y: 0, z: 0 },
      { x: 0, y: 0, z: 7.5 },
      0.02,
      3.0,
    );

    expect(res.miss3dKm).toBeCloseTo(0.5, 6);
    expect(res.missPlanarKm).toBeCloseTo(0.5, 6);
    expect(Math.hypot(res.xiKm, res.zetaKm)).toBeCloseTo(0.5, 6);
    expect(res.relativeSpeedKmS).toBeCloseTo(Math.hypot(7.5, 7.5), 6);
    expect(res.closingAngleDeg).toBeCloseTo(90, 6);
    expect(res.hbrKm).toBe(0.02);
    expect(res.sigmaMajorKm).toBeCloseTo(0.5 / Math.SQRT2, 6);
    expect(res.sigmaMinorKm).toBeCloseTo(0.5 / (Math.SQRT2 * 3), 6);
    expect(Number.isFinite(res.ellipseAngleDeg)).toBe(true);
    expect(res.maxPc).toBeGreaterThan(1e-4);
    expect(res.isContact).toBe(false);
  });

  it('handles co-moving zero-relative-velocity degeneracy without NaN', () => {
    const res = computeBPlaneEncounter(
      { x: 7000.5, y: 0, z: 0 },
      { x: 0, y: 7.5, z: 0 },
      { x: 7000.0, y: 0, z: 0 },
      { x: 0, y: 7.5, z: 0 },
    );

    expect(res.relativeSpeedKmS).toBe(0);
    expect(res.closingAngleDeg).toBeCloseTo(0, 6);
    expect(Number.isFinite(res.missPlanarKm)).toBe(true);
    expect(Number.isFinite(res.ellipseAngleDeg)).toBe(true);
    expect(Number.isFinite(res.maxPc)).toBe(true);
    expect(Number.isNaN(res.missPlanarKm)).toBe(false);
    expect(Number.isNaN(res.ellipseAngleDeg)).toBe(false);
    expect(Number.isNaN(res.maxPc)).toBe(false);
  });

  it('marks direct contact when miss distance is below HBR', () => {
    const res = computeBPlaneEncounter(
      { x: 7000.01, y: 0, z: 0 },
      { x: 0, y: 7.5, z: 0 },
      { x: 7000.0, y: 0, z: 0 },
      { x: 0, y: 0, z: 7.5 },
      0.02,
      3.0,
    );

    expect(res.miss3dKm).toBeLessThan(0.02);
    expect(res.isContact).toBe(true);
    expect(res.maxPc).toBe(1);
  });

  it('exports OBLIQUITY_J2000_RAD matching IAU 1980 J2000 obliquity', () => {
    expect(OBLIQUITY_J2000_RAD).toBeCloseTo((23.4392911 * Math.PI) / 180, 6);
  });
});
