import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { iauPoleJ2000 } from '@orcas/physics';
import type { ModelManifest } from '../../data/model-manifest.js';
import { BodyCamera } from '../camera/body-camera.js';
import { arrivalDistanceKm } from '../camera/body-flight.js';
import { createRig } from '../camera/camera-rig.js';
import { modelFrameRadiusKm } from '../models/model-placement.js';
import { SPACECRAFT_PROXY_SCALE_KM } from '../models/spacecraft-proxy.js';
import { bodyById, bodyFrameRadiusKm } from './bodies.js';
import { bodyTarget, ECLIPTIC_NORTH_J2000, homeOffsetKm, HOME_DISTANCE_KM } from './body-target.js';

const AT_MS = Date.UTC(2026, 9, 6, 12);
const DEG = Math.PI / 180;

describe('homeOffsetKm (NASA Eyes #/home, Reference §4.5)', () => {
  it('sits 7.0 × 10⁸ km from the Sun, 25.0° above the ecliptic', () => {
    const out = homeOffsetKm(new Vector3(1.4e8, -3e7, 1e7), new Vector3(1.5e8, 0, 0), new Vector3());
    expect(out.length()).toBeCloseTo(HOME_DISTANCE_KM, -1);
    const elevationDeg = Math.asin(out.clone().normalize().dot(ECLIPTIC_NORTH_J2000)) / DEG;
    expect(elevationDeg).toBeCloseTo(25, 9);
  });

  it('keeps the camera’s ecliptic longitude around the Sun, so the view does not swing round', () => {
    const sun = new Vector3(1.5e8, 0, 0);
    const camera = new Vector3(1.5e8, 2e8, 0); // due ecliptic "y" of the Sun, near its plane
    const out = homeOffsetKm(camera, sun, new Vector3());
    const flat = out.clone().addScaledVector(ECLIPTIC_NORTH_J2000, -out.dot(ECLIPTIC_NORTH_J2000)).normalize();
    const was = camera.clone().sub(sun);
    const wasFlat = was.addScaledVector(ECLIPTIC_NORTH_J2000, -was.dot(ECLIPTIC_NORTH_J2000)).normalize();
    expect(flat.dot(wasFlat)).toBeCloseTo(1, 9);
  });
});

describe('bodyTarget', () => {
  it('gives the camera a body’s IAU pole and the Sun for its lit side', () => {
    const mars = bodyById('mars');
    if (!mars) throw new Error('no Mars');
    const target = bodyTarget(mars, { current: null });
    const p = iauPoleJ2000(499, new Date(AT_MS));
    const pole = target.poleJ2000(AT_MS, new Vector3());
    expect(pole.x).toBeCloseTo(p?.x ?? NaN, 12);
    expect(target.sunKm(AT_MS, new Vector3())).not.toBeNull(); // the analytic Sun, before the bake loads
    expect(target.positionKm(AT_MS, new Vector3())).toBeNull(); // but no Mars until it does
  });

  it('gives the Sun no lit side to swing to', () => {
    const sun = bodyById('sun');
    if (!sun) throw new Error('no Sun');
    expect(bodyTarget(sun, { current: null }).sunKm(AT_MS, new Vector3())).toBeNull();
  });

  it('frames a modelled spacecraft by its real extent and unmodelled ones by SPACECRAFT_PROXY_SCALE_KM (Review Focus 4)', () => {
    const jwst = bodyById('jwst');
    const psyche = bodyById('psyche');
    if (!jwst || !psyche) throw new Error('missing spacecraft');
    const manifest: ModelManifest = {
      version: 1,
      models: [{
        key: { kind: 'spacecraft', id: 'jwst' },
        file: '/models/jwst.glb',
        sourceUrl: 'https://science.nasa.gov/3d-resources/james-webb-space-telescope-b/',
        licence: 'NASA',
        credit: 'NASA',
        logo: 'none found',
        realSizeM: 21.197,
        realSizeCitation: 'https://science.nasa.gov/mission/webb/fact-sheet/',
        nativeLongestM: 21,
        poseAxis: [0, -1, 0],
        trianglesBefore: 1000,
        trianglesAfter: 1000,
        drawCalls: 1,
        bytesBefore: 1000,
        bytesAfter: 1000,
      }],
    };
    const expectedRadius = modelFrameRadiusKm({ realSizeM: 21.197 });
    expect(bodyFrameRadiusKm(jwst, manifest)).toBeCloseTo(expectedRadius, 12);
    expect(bodyFrameRadiusKm(psyche, manifest)).toBe(SPACECRAFT_PROXY_SCALE_KM);
    expect(bodyFrameRadiusKm(psyche, null)).toBe(SPACECRAFT_PROXY_SCALE_KM);

    // Review Focus 4: flight from 1.5e8 km to JWST ends at JWST's real frame distance
    const rig = createRig();
    const targetRig = createRig();
    rig.radiusKm = 1.5e8;
    targetRig.radiusKm = 1.5e8;
    const base = bodyTarget(jwst, { current: null }, manifest);
    const jwstPos = new Vector3(1.5e6, 0, 0);
    const cam = new BodyCamera();
    cam.begin(
      { ...base, positionKm: (_t, out) => out.copy(jwstPos) },
      { rig, targetRig, refUp: new Vector3(0, 0, 1), epochMs: AT_MS, reducedMotion: true },
    );
    expect(rig.radiusKm).toBeCloseTo(arrivalDistanceKm(expectedRadius, rig.fovDeg), 9);

    // Unmodelled deep-space spacecraft flight ends at procedural proxy frame distance
    const psycheRig = createRig();
    const psycheTargetRig = createRig();
    psycheRig.radiusKm = 1.5e8;
    psycheTargetRig.radiusKm = 1.5e8;
    const psycheBase = bodyTarget(psyche, { current: null }, manifest);
    const psychePos = new Vector3(2.5e8, 0, 0);
    const psycheCam = new BodyCamera();
    psycheCam.begin(
      { ...psycheBase, positionKm: (_t, out) => out.copy(psychePos) },
      { rig: psycheRig, targetRig: psycheTargetRig, refUp: new Vector3(0, 0, 1), epochMs: AT_MS, reducedMotion: true },
    );
    expect(psycheRig.radiusKm).toBeCloseTo(arrivalDistanceKm(SPACECRAFT_PROXY_SCALE_KM, psycheRig.fovDeg), 6);
  });
});
