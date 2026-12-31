import { describe, it, expect } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import {
  modelScaleKm,
  modelFrameRadiusKm,
  nadirPose,
  lvlhModelPose,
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

  it('lvlhModelPose keeps nadir exact and rotates local wing axis by 90 deg for orthogonal velocities', () => {
    const pos = new Vector3(6800, 0, 0);
    const qA = lvlhModelPose(pos, new Vector3(0, 7.66, 0), [0, 0, -1], new Quaternion());
    const qB = lvlhModelPose(pos, new Vector3(0, 0, 7.66), [0, 0, -1], new Quaternion());

    const nadirA = new Vector3(0, 0, -1).applyQuaternion(qA);
    const nadirB = new Vector3(0, 0, -1).applyQuaternion(qB);
    expect(nadirA.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);
    expect(nadirB.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);

    const wingA = new Vector3(1, 0, 0).applyQuaternion(qA);
    const wingB = new Vector3(1, 0, 0).applyQuaternion(qB);
    expect(Math.abs(wingA.dot(wingB))).toBeLessThan(1e-6);
  });

  it('lvlhModelPose handles antiparallel velocities without perturbing nadir or producing NaN', () => {
    const pos = new Vector3(6800, 0, 0);
    const qPos = lvlhModelPose(pos, new Vector3(0, 7.66, 0), [0, 0, -1], new Quaternion());
    const qNeg = lvlhModelPose(pos, new Vector3(0, -7.66, 0), [0, 0, -1], new Quaternion());

    const nadirPos = new Vector3(0, 0, -1).applyQuaternion(qPos);
    const nadirNeg = new Vector3(0, 0, -1).applyQuaternion(qNeg);
    expect(nadirPos.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);
    expect(nadirNeg.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);

    const wingPos = new Vector3(1, 0, 0).applyQuaternion(qPos);
    const wingNeg = new Vector3(1, 0, 0).applyQuaternion(qNeg);
    expect(Number.isFinite(wingNeg.x) && Number.isFinite(wingNeg.y) && Number.isFinite(wingNeg.z)).toBe(true);
    expect(wingPos.dot(wingNeg)).toBeCloseTo(-1, 6);
  });

  it('lvlhModelPose falls back cleanly to nadirPose when velocity is null, zero, radial, or non-finite', () => {
    const pos = new Vector3(6800, 0, 0);
    const qExpected = nadirPose(pos, [0, -1, 0], new Quaternion());

    for (const vel of [null, new Vector3(0, 0, 0), new Vector3(5, 0, 0), new Vector3(Number.NaN, 1, 0)]) {
      const q = lvlhModelPose(pos, vel, [0, -1, 0], new Quaternion());
      expect(q.angleTo(qExpected)).toBeLessThan(1e-6);
    }
  });

  it('lvlhModelPose handles poseAxis along +/-X using Y fallback forward axis', () => {
    const pos = new Vector3(0, 6800, 0);
    const qA = lvlhModelPose(pos, new Vector3(7.66, 0, 0), [1, 0, 0], new Quaternion());
    const qB = lvlhModelPose(pos, new Vector3(0, 0, 7.66), [1, 0, 0], new Quaternion());
    const nadirA = new Vector3(1, 0, 0).applyQuaternion(qA);
    const nadirB = new Vector3(1, 0, 0).applyQuaternion(qB);
    expect(nadirA.distanceTo(new Vector3(0, -1, 0))).toBeLessThan(1e-6);
    expect(nadirB.distanceTo(new Vector3(0, -1, 0))).toBeLessThan(1e-6);
    const fwdA = new Vector3(0, 1, 0).applyQuaternion(qA);
    const fwdB = new Vector3(0, 1, 0).applyQuaternion(qB);
    expect(Math.abs(fwdA.dot(fwdB))).toBeLessThan(1e-6);
  });
});
