import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { createRig } from './camera-rig.js';
import { OBJECT_MIN_RADIUS_KM, objectMinRadiusKm, updateObjectRig } from './camera-rig-updates.js';
import { applyNearFar } from './camera-output.js';
import { modelFrameRadiusKm } from '../models/model-placement.js';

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

  it('keeps camera.near in front of the nearest model surface at minRadiusKm (ISS, JWST, Parker)', () => {
    const cam = new PerspectiveCamera(35, 16 / 9, 1, 1e6);
    cam.position.set(6800, 0, 0);
    for (const realSizeM of [109, 21.197, 3]) {
      const extent = modelFrameRadiusKm({ realSizeM });
      const minRadius = 1.8 * extent;
      const surface = minRadius - extent;
      const nf = applyNearFar(cam, minRadius, extent);
      expect(nf.nearKm).toBeLessThan(surface);
    }
  });
});
