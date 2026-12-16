import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createRig } from './camera-rig.js';
import { OBJECT_MIN_RADIUS_KM, objectMinRadiusKm, updateObjectRig } from './camera-rig-updates.js';

describe('camera-rig-updates object minimum radius (Stage E Task 3)', () => {
  it('uses max(OBJECT_MIN_RADIUS_KM, 1.8 * frameRadiusKm) for modelled objects', () => {
    expect(objectMinRadiusKm()).toBe(OBJECT_MIN_RADIUS_KM);
    expect(objectMinRadiusKm(0.002)).toBe(OBJECT_MIN_RADIUS_KM);
    expect(objectMinRadiusKm(0.0545)).toBeCloseTo(0.0545 * 1.8, 12);
  });

  it('clamps updateObjectRig to the modelled object minimum radius', () => {
    const rig = createRig();
    const target = createRig();
    rig.radiusKm = 0.02;
    target.radiusKm = 0.02;
    const minKm = objectMinRadiusKm(0.0545);
    updateObjectRig(rig, target, new Vector3(0, 0, 1), new Vector3(7000, 0, 0), 0.016, minKm);
    expect(rig.radiusKm).toBeCloseTo(minKm, 12);
  });
});
