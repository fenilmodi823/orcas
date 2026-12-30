// frontend/src/renderer/live/line-clip.ts
import type { Camera, InterleavedBufferAttribute, PerspectiveCamera } from 'three';
import type { LineGeometry } from 'three-stdlib';

/** Expand left/right/top/bottom clip planes past the viewport edge so fat-line end-caps stay off-screen. */
const FRUSTUM_MARGIN = 1.25;
/**
 * Clip near at 0.75 × camera.near: strictly in front of three-stdlib's LineMaterial `nearEstimate`
 * (−0.5 × near, patched for reversed depth in `line-trim.ts`) so its Float32 GPU `trimSegment()`
 * never executes on long segments, while still crossing −camera.near cleanly so WebGL clips at the
 * true near plane without showing a premature end-cap.
 */
const NEAR_CLIP_FACTOR = 0.75;
/** Trigger Float64 frustum clipping when a segment's length exceeds 4× its closest approach to the camera. */
const NEAR_LENGTH_RATIO_SQ = 16;

interface FrustumBasis {
  // Upper-left 3×3 rotation of camera.matrixWorldInverse (column-major).
  r00: number; r01: number; r02: number;
  r10: number; r11: number; r12: number;
  r20: number; r21: number; r22: number;
  clipNear: number;
  mx: number;
  my: number;
}

const _basis: FrustumBasis = {
  r00: 1, r01: 0, r02: 0,
  r10: 0, r11: 1, r12: 0,
  r20: 0, r21: 0, r22: 1,
  clipNear: 0,
  mx: 1,
  my: 1,
};

/**
 * Extract the view rotation and expanded 5-plane perspective frustum bounds from `camera`.
 * Returns false for non-perspective or uninitialized cameras so callers fall back to raw writes.
 */
export function extractFrustumBasis(camera: Camera | undefined, out: FrustumBasis): boolean {
  if (!camera) return false;
  const p = camera.projectionMatrix.elements;
  const near = (camera as PerspectiveCamera).near;
  if (p[11] !== -1 || !(p[0] > 0) || !(p[5] > 0) || !(near > 0) || !Number.isFinite(near)) {
    return false;
  }
  const m = camera.matrixWorldInverse.elements;
  // Column-major Three.js Matrix4: row 0 = (m0, m4, m8), row 1 = (m1, m5, m9), row 2 = (m2, m6, m10).
  const r00 = m[0] ?? 0, r01 = m[4] ?? 0, r02 = m[8] ?? 0;
  const r10 = m[1] ?? 0, r11 = m[5] ?? 0, r12 = m[9] ?? 0;
  const r20 = m[2] ?? 0, r21 = m[6] ?? 0, r22 = m[10] ?? 0;
  if (!Number.isFinite(r00 + r11 + r22)) return false;
  out.r00 = r00; out.r01 = r01; out.r02 = r02;
  out.r10 = r10; out.r11 = r11; out.r12 = r12;
  out.r20 = r20; out.r21 = r21; out.r22 = r22;
  out.clipNear = near * NEAR_CLIP_FACTOR;
  out.mx = FRUSTUM_MARGIN / p[0];
  out.my = FRUSTUM_MARGIN / p[5];
  return true;
}

/** Clip `[tMin, tMax]` against one half-space `f0 + t*(f1 - f0) >= 0`. Returns `[tMin, tMax]` or `null` if rejected. */
let _tMin = 0;
let _tMax = 1;

function clipHalfSpace(f0: number, f1: number): boolean {
  if (f0 < 0 && f1 < 0) return false;
  if (f0 < 0) {
    const t = -f0 / (f1 - f0);
    if (t > _tMin) _tMin = t;
  } else if (f1 < 0) {
    const t = -f0 / (f1 - f0);
    if (t < _tMax) _tMax = t;
  }
  return _tMin < _tMax;
}

/**
 * Write camera-relative segments (`points + offset` in Float64) directly into a `LineGeometry`'s
 * interleaved `instanceStart`/`instanceEnd` buffer, clipping any near-plane-crossing or close-up
 * long segment against the camera's 5-plane frustum in Float64 before the Float32 store.
 *
 * Prevents Float32 endpoint quantization jitter, GPU `LineMaterial.trimSegment()` catastrophic
 * cancellation, and off-screen guard-band rasterizer overflow when zoomed into small spacecraft,
 * satellites, moons, or planets sitting on long orbital segments. Zero per-call allocations.
 */
export function writeClippedSegments(
  geometry: LineGeometry,
  points: Float64Array,
  count: number,
  offset: { readonly x: number; readonly y: number; readonly z: number },
  camera?: Camera,
): void {
  const data = (geometry.getAttribute('instanceStart') as InterleavedBufferAttribute).data;
  const out = data.array as Float32Array;
  const hasFrustum = extractFrustumBasis(camera, _basis);
  const ox = offset.x;
  const oy = offset.y;
  const oz = offset.z;

  const { r00, r01, r02, r10, r11, r12, r20, r21, r22, clipNear, mx, my } = _basis;

  for (let i = 0; i < count - 1; i++) {
    const p = i * 3;
    const v0x = (points[p] ?? 0) + ox;
    const v0y = (points[p + 1] ?? 0) + oy;
    const v0z = (points[p + 2] ?? 0) + oz;
    const v1x = (points[p + 3] ?? 0) + ox;
    const v1y = (points[p + 4] ?? 0) + oy;
    const v1z = (points[p + 5] ?? 0) + oz;
    const base = i * 6;

    if (hasFrustum) {
      const cz0 = r20 * v0x + r21 * v0y + r22 * v0z;
      const cz1 = r20 * v1x + r21 * v1y + r22 * v1z;
      const crossesNear = (cz0 > -clipNear) !== (cz1 > -clipNear);

      const dx = v1x - v0x;
      const dy = v1y - v0y;
      const dz = v1z - v0z;
      const segLenSq = dx * dx + dy * dy + dz * dz;

      let needsClip = crossesNear;
      if (!needsClip && segLenSq > 0) {
        let u = -(v0x * dx + v0y * dy + v0z * dz) / segLenSq;
        if (u < 0) u = 0;
        else if (u > 1) u = 1;
        const nx = v0x + u * dx;
        const ny = v0y + u * dy;
        const nz = v0z + u * dz;
        const closestDistSq = nx * nx + ny * ny + nz * nz;
        needsClip = segLenSq > NEAR_LENGTH_RATIO_SQ * closestDistSq;
      }

      if (needsClip) {
        const cx0 = r00 * v0x + r01 * v0y + r02 * v0z;
        const cy0 = r10 * v0x + r11 * v0y + r12 * v0z;
        const cx1 = r00 * v1x + r01 * v1y + r02 * v1z;
        const cy1 = r10 * v1x + r11 * v1y + r12 * v1z;

        _tMin = 0;
        _tMax = 1;
        const visible =
          clipHalfSpace(-cz0 - clipNear, -cz1 - clipNear) &&
          clipHalfSpace(cx0 - mx * cz0, cx1 - mx * cz1) &&
          clipHalfSpace(-cx0 - mx * cz0, -cx1 - mx * cz1) &&
          clipHalfSpace(cy0 - my * cz0, cy1 - my * cz1) &&
          clipHalfSpace(-cy0 - my * cz0, -cy1 - my * cz1);

        if (visible) {
          out[base] = v0x + _tMin * dx;
          out[base + 1] = v0y + _tMin * dy;
          out[base + 2] = v0z + _tMin * dz;
          out[base + 3] = v0x + _tMax * dx;
          out[base + 4] = v0y + _tMax * dy;
          out[base + 5] = v0z + _tMax * dz;
        } else {
          out[base] = 0;
          out[base + 1] = 0;
          out[base + 2] = 0;
          out[base + 3] = 0;
          out[base + 4] = 0;
          out[base + 5] = 0;
        }
        continue;
      }
    }

    out[base] = v0x;
    out[base + 1] = v0y;
    out[base + 2] = v0z;
    out[base + 3] = v1x;
    out[base + 4] = v1y;
    out[base + 5] = v1z;
  }

  data.needsUpdate = true;
}
