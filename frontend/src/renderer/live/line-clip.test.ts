// frontend/src/renderer/live/line-clip.test.ts
import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { LineGeometry } from 'three-stdlib';
import { writeClippedSegments } from './line-clip.js';

function makeGeometry(points: number): LineGeometry {
  const g = new LineGeometry();
  g.setPositions(new Float32Array(points * 3));
  return g;
}

function readSegments(g: LineGeometry): Float32Array {
  return (g.getAttribute('instanceStart') as { data: { array: Float32Array } }).data.array;
}

function makeCamera(pos: [number, number, number], target: [number, number, number], near = 5e-5, far = 1e11): PerspectiveCamera {
  const c = new PerspectiveCamera(35, 16 / 9, near, far);
  c.position.set(pos[0], pos[1], pos[2]);
  c.lookAt(target[0], target[1], target[2]);
  c.updateMatrixWorld(true);
  c.updateProjectionMatrix();
  return c;
}

/** Distance from point `p` to infinite line through `a` along unit direction `dir`. */
function pointToLineDist(p: Vector3, a: Vector3, dir: Vector3): number {
  return p.clone().sub(a).cross(dir).length();
}

describe('writeClippedSegments', () => {
  it('clips a 4.95e6 km near-straddling Voyager segment 40 m from the camera to sub-millimetre accuracy', () => {
    const near = 5e-5; // 5 cm, MODEL_NEAR_FLOOR_KM
    const cam = makeCamera([0, 0, 0], [0, 0, -1], near);
    const half = 2.475e6;
    const anchor = new Vector3(0, 0, -0.04); // 40 m in front of camera
    const dir = new Vector3(1, 0, -1).normalize(); // 45 deg crossing the near plane
    const p0 = anchor.clone().addScaledVector(dir, -half);
    const p1 = anchor.clone().addScaledVector(dir, half);
    const points = new Float64Array([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z]);
    const g = makeGeometry(2);

    writeClippedSegments(g, points, 2, { x: 0, y: 0, z: 0 }, cam);

    const seg = readSegments(g);
    const a = new Vector3(seg[0], seg[1], seg[2]);
    const b = new Vector3(seg[3], seg[4], seg[5]);
    expect(a.distanceTo(b)).toBeGreaterThan(1e-4);
    // Both ends strictly in front of LineMaterial's nearEstimate (-0.5 * near), so GPU trimSegment never triggers.
    expect(a.z).toBeLessThan(-0.5 * near);
    expect(b.z).toBeLessThan(-0.5 * near);
    // Perpendicular accuracy better than 1 mm (1e-6 km), vs 40–250 m Float32 jitter without CPU clipping.
    expect(pointToLineDist(a, anchor, dir)).toBeLessThan(1e-6);
    expect(pointToLineDist(b, anchor, dir)).toBeLessThan(1e-6);
    // Projected NDC stays inside the 1.25× guard-band margin (no GPU rasterizer overflow).
    for (const v of [a, b]) {
      const ndc = v.clone().project(cam);
      expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1.26);
      expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1.26);
    }
    g.dispose();
  });

  it('clips a sideways 4.95e6 km segment 40 m ahead of the camera into the 1.25× frustum margin', () => {
    const cam = makeCamera([0, 0, 0], [0, 0, -1], 5e-5);
    const points = new Float64Array([-2.475e6, 0, -0.04, 2.475e6, 0, -0.04]);
    const g = makeGeometry(2);

    writeClippedSegments(g, points, 2, { x: 0, y: 0, z: 0 }, cam);

    const seg = readSegments(g);
    const a = new Vector3(seg[0], seg[1], seg[2]);
    const b = new Vector3(seg[3], seg[4], seg[5]);
    expect(a.x).toBeLessThan(0);
    expect(b.x).toBeGreaterThan(0);
    expect(Math.abs(a.x + b.x)).toBeLessThan(1e-6);
    expect(Math.abs(a.z - -0.04)).toBeLessThan(1e-6);
    expect(Math.abs(b.z - -0.04)).toBeLessThan(1e-6);
    for (const v of [a, b]) {
      const ndc = v.clone().project(cam);
      expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1.26);
      expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1.26);
    }
    g.dispose();
  });

  it('collapses a near-straddling segment that misses the frustum completely to zero length', () => {
    const cam = makeCamera([0, 0, 0], [0, 0, -1], 5e-5);
    // Passes at x = +10 km from z = +10 km to z = -1 km: crosses near plane, never enters the 35° frustum cone.
    const points = new Float64Array([10, 0, 10, 10, 0, -1]);
    const g = makeGeometry(2);

    writeClippedSegments(g, points, 2, { x: 0, y: 0, z: 0 }, cam);

    const seg = readSegments(g);
    expect(Array.from(seg)).toEqual([0, 0, 0, 0, 0, 0]);
    g.dispose();
  });

  it('preserves Float64 cancellation precision at Voyager distance (~2.5e10 km) before clipping', () => {
    const origin = new Vector3(1.8e10, -1.2e10, 1.4e10);
    const cam = makeCamera([origin.x, origin.y, origin.z], [origin.x, origin.y, origin.z - 1], 5e-5);
    const anchor = new Vector3(origin.x, origin.y, origin.z - 0.04);
    const dir = new Vector3(0.6, 0.2, -0.8).normalize();
    const half = 2.5e6;
    const p0 = anchor.clone().addScaledVector(dir, -half);
    const p1 = anchor.clone().addScaledVector(dir, half);
    const points = new Float64Array([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z]);
    const g = makeGeometry(2);

    writeClippedSegments(g, points, 2, { x: -cam.position.x, y: -cam.position.y, z: -cam.position.z }, cam);

    const seg = readSegments(g);
    const a = new Vector3(seg[0], seg[1], seg[2]);
    const b = new Vector3(seg[3], seg[4], seg[5]);
    const relAnchor = new Vector3(0, 0, -0.04);
    expect(a.distanceTo(b)).toBeGreaterThan(1e-4);
    expect(pointToLineDist(a, relAnchor, dir)).toBeLessThan(1e-5);
    expect(pointToLineDist(b, relAnchor, dir)).toBeLessThan(1e-5);
    g.dispose();
  });

  it('passes far overview segments through unchanged even when behind an un-aimed camera', () => {
    const cam = makeCamera([0, 0, 7e8], [0, 0, 0], 1, 1e10);
    const points = new Float64Array([1e10, 0, 1.5e10, 1e10 + 3e6, 0, 1.5e10]);
    const g = makeGeometry(2);

    writeClippedSegments(g, points, 2, { x: 0, y: 0, z: -7e8 }, cam);

    const seg = readSegments(g);
    expect(seg[0]).toBeCloseTo(1e10, -4);
    expect(seg[2]).toBeCloseTo(1.5e10 - 7e8, -4);
    expect(seg[3]).toBeCloseTo(1e10 + 3e6, -4);
    g.dispose();
  });

  it('falls back cleanly to raw Float64 offset writes when camera is omitted', () => {
    const points = new Float64Array([100, 200, 300, 400, 500, 600]);
    const g = makeGeometry(2);

    writeClippedSegments(g, points, 2, { x: -10, y: -20, z: -30 });

    expect(Array.from(readSegments(g))).toEqual([90, 180, 270, 390, 480, 570]);
    g.dispose();
  });
});
