import { describe, it, expect } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import {
  modelScaleKm,
  modelFrameRadiusKm,
  nadirPose,
  antennaToEarthPose,
  sunPointingPose,
  cameraRelative,
} from './model-placement.js';

describe('model placement (Stage E Task 2)', () => {
  it('scales the longest axis to the real size', () => {
    expect(modelScaleKm({ realSizeM: 109, nativeLongestM: 1.09 })).toBeCloseTo(0.1, 12);
  });

  it('frame radius from the model, not the placeholder', () => {
    expect(modelFrameRadiusKm({ realSizeM: 109 })).toBeCloseTo(0.0545, 12);
  });

  it('nadir pose points the axis at Earth', () => {
    const q = nadirPose(new Vector3(7000, 0, 0), [0, 1, 0], new Quaternion());
    const axis = new Vector3(0, 1, 0).applyQuaternion(q);
    expect(axis.x).toBeCloseTo(-1, 9);
    expect(axis.y).toBeCloseTo(0, 9);
    expect(axis.z).toBeCloseTo(0, 9);
  });

  it('antenna pose points the axis from the craft to Earth', () => {
    const q = antennaToEarthPose(new Vector3(0, 1.5e6, 0), [0, 0, 1], new Quaternion());
    const axis = new Vector3(0, 0, 1).applyQuaternion(q);
    expect(axis.x).toBeCloseTo(0, 9);
    expect(axis.y).toBeCloseTo(-1, 9);
    expect(axis.z).toBeCloseTo(0, 9);
  });

  it('sun-pointing pose aligns Parker Solar Probe heat shield (-Z) toward the Sun even when Earth is opposite', () => {
    // Craft at 0.5 AU along +X, Sun at 1.0 AU along +X, Earth at origin: Sun is +X, Earth is -X.
    const craftKm = new Vector3(7.5e7, 0, 0);
    const sunKm = new Vector3(1.5e8, 0, 0);
    const q = sunPointingPose(craftKm, sunKm, [0, 0, -1], new Quaternion());
    const shieldDir = new Vector3(0, 0, -1).applyQuaternion(q);
    expect(shieldDir.x).toBeCloseTo(1, 9);
    expect(shieldDir.y).toBeCloseTo(0, 9);
    expect(shieldDir.z).toBeCloseTo(0, 9);
    // Anti-parallel case (Sun at -Z relative to craft, poseAxis +Z) stays finite.
    const qAnti = sunPointingPose(new Vector3(0, 0, 1e7), new Vector3(0, 0, 0), [0, 0, 1], new Quaternion());
    const dirAnti = new Vector3(0, 0, 1).applyQuaternion(qAnti);
    expect(Number.isFinite(dirAnti.x) && Number.isFinite(dirAnti.y) && Number.isFinite(dirAnti.z)).toBe(true);
    expect(dirAnti.z).toBeCloseTo(-1, 6);
  });

  it('handles anti-parallel vectors without NaN', () => {
    const q = nadirPose(new Vector3(0, 7000, 0), [0, 1, 0], new Quaternion());
    const axis = new Vector3(0, 1, 0).applyQuaternion(q);
    expect(Number.isFinite(axis.x) && Number.isFinite(axis.y) && Number.isFinite(axis.z)).toBe(true);
    expect(axis.y).toBeCloseTo(-1, 6);
  });

  it('camera-relative offset is small even 40,000 km out (Review Focus 3)', () => {
    const off = cameraRelative(new Vector3(42164, 0, 0), new Vector3(42164.05, 0, 0), new Vector3());
    expect(Math.abs(off.x + 0.05)).toBeLessThan(1e-9);
    expect(off.y).toBe(0);
    expect(off.z).toBe(0);
  });
});
