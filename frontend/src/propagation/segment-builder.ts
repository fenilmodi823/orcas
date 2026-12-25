import type { SatRec } from 'satellite.js';
import { propagate, temeToJ2000Matrix, applyMat3, type SatState } from '@orcas/physics';
import { hermiteState, type Vec3, type HermiteEndpoint } from './hermite.js';

export const SEGMENT_STRIDE = 12;

export interface PackedSegmentBatch {
  readonly indices: Int32Array;
  readonly values: Float64Array;
}

export interface IndexedSatrecItem {
  readonly index: number;
  readonly satrec: SatRec;
  readonly noradId: string;
}

/** One Hermite segment: SGP4-evaluated endpoints, rotated to
 * approximate-J2000 (see @orcas/physics's frames.ts). Position km,
 * velocity km/s. */
export interface PropagationSegment {
  readonly noradId: string;
  readonly t0Ms: number;
  readonly t1Ms: number;
  readonly p0: Vec3;
  readonly v0: Vec3;
  readonly p1: Vec3;
  readonly v1: Vec3;
}

export class SegmentBuildFailedError extends Error {
  constructor(noradId: string, cause: unknown) {
    super(`Failed to build a propagation segment for ${noradId}: ${String(cause)}`);
    this.name = 'SegmentBuildFailedError';
    this.cause = cause;
  }
}

function toJ2000(state: SatState): { position: Vec3; velocity: Vec3 } {
  const matrix = temeToJ2000Matrix(state.at);
  return {
    position: applyMat3(matrix, state.positionEciKm),
    velocity: applyMat3(matrix, state.velocityEciKmS),
  };
}

/**
 * Build one Hermite segment for `satrec` spanning [t0, t1]. Calls SGP4
 * exactly twice — once per endpoint — and rotates each endpoint from
 * TEME into approximate-J2000 once, per brief §A.5 "Frames of
 * reference": recompute the rotation once per segment endpoint, not per
 * object per frame.
 */
export function buildSegment(satrec: SatRec, noradId: string, t0: Date, t1: Date): PropagationSegment {
  try {
    const s0 = toJ2000(propagate(satrec, t0, noradId));
    const s1 = toJ2000(propagate(satrec, t1, noradId));
    return {
      noradId,
      t0Ms: t0.getTime(),
      t1Ms: t1.getTime(),
      p0: s0.position,
      v0: s0.velocity,
      p1: s1.position,
      v1: s1.velocity,
    };
  } catch (cause) {
    throw new SegmentBuildFailedError(noradId, cause);
  }
}

/**
 * Build segments for many objects, skipping any SGP4 cannot propagate over
 * [t0, t1] — a decaying object, a malformed element set. One such object used
 * to fail the whole rebuild, and every object in the catalogue then kept its
 * stale position (seen live 2026-10-03). A skipped object simply has no
 * segment: `evaluateFrame` marks it Stale. The skipped ids are logged once per
 * call, with the time, so the gap is never silent.
 */
export function buildSegmentsSkippingFailures(
  items: readonly { readonly satrec: SatRec; readonly noradId: string }[],
  t0: Date,
  t1: Date,
): PropagationSegment[] {
  const segments: PropagationSegment[] = [];
  const skipped: string[] = [];
  for (const { satrec, noradId } of items) {
    try {
      segments.push(buildSegment(satrec, noradId, t0, t1));
    } catch (error) {
      if (!(error instanceof SegmentBuildFailedError)) throw error;
      skipped.push(noradId);
    }
  }
  if (skipped.length > 0) {
    console.warn(`Segment build skipped ${skipped.length} object(s) SGP4 could not propagate at ${t0.toISOString()}: ${skipped.join(', ')}`);
  }
  return segments;
}

/**
 * Build packed SoA Hermite endpoints for a shard of pre-built SatRecs.
 * Computes the TEME-to-approximate-J2000 rotation matrix exactly twice
 * per call (once at `t0`, once at `t1`) rather than twice per object.
 * Layout per valid row (stride = SEGMENT_STRIDE = 12):
 * [p0x, p0y, p0z, v0x, v0y, v0z, p1x, p1y, p1z, v1x, v1y, v1z].
 * Skips unpropagatable objects and returns tight transferable buffers.
 */
export function buildPackedSegments(
  items: readonly IndexedSatrecItem[],
  t0: Date,
  t1: Date,
): PackedSegmentBatch {
  const [m00, m01, m02, m03, m04, m05, m06, m07, m08] = temeToJ2000Matrix(t0).m;
  const [m10, m11, m12, m13, m14, m15, m16, m17, m18] = temeToJ2000Matrix(t1).m;
  const outIndices = new Int32Array(items.length);
  const outValues = new Float64Array(items.length * SEGMENT_STRIDE);
  const skipped: string[] = [];
  let count = 0;

  for (let i = 0; i < items.length; i++) {
    const { index, satrec, noradId } = items[i];
    let s0: SatState;
    let s1: SatState;
    try {
      s0 = propagate(satrec, t0, noradId);
      s1 = propagate(satrec, t1, noradId);
    } catch {
      skipped.push(noradId);
      continue;
    }

    const p0 = s0.positionEciKm;
    const v0 = s0.velocityEciKmS;
    const p1 = s1.positionEciKm;
    const v1 = s1.velocityEciKmS;
    const o = count * SEGMENT_STRIDE;

    outValues[o] = m00 * p0.x + m01 * p0.y + m02 * p0.z;
    outValues[o + 1] = m03 * p0.x + m04 * p0.y + m05 * p0.z;
    outValues[o + 2] = m06 * p0.x + m07 * p0.y + m08 * p0.z;
    outValues[o + 3] = m00 * v0.x + m01 * v0.y + m02 * v0.z;
    outValues[o + 4] = m03 * v0.x + m04 * v0.y + m05 * v0.z;
    outValues[o + 5] = m06 * v0.x + m07 * v0.y + m08 * v0.z;

    outValues[o + 6] = m10 * p1.x + m11 * p1.y + m12 * p1.z;
    outValues[o + 7] = m13 * p1.x + m14 * p1.y + m15 * p1.z;
    outValues[o + 8] = m16 * p1.x + m17 * p1.y + m18 * p1.z;
    outValues[o + 9] = m10 * v1.x + m11 * v1.y + m12 * v1.z;
    outValues[o + 10] = m13 * v1.x + m14 * v1.y + m15 * v1.z;
    outValues[o + 11] = m16 * v1.x + m17 * v1.y + m18 * v1.z;

    outIndices[count] = index;
    count++;
  }

  if (skipped.length > 0) {
    console.warn(`Segment build skipped ${skipped.length} object(s) SGP4 could not propagate at ${t0.toISOString()}: ${skipped.join(', ')}`);
  }

  if (count === items.length) {
    return { indices: outIndices, values: outValues };
  }
  return {
    indices: outIndices.slice(0, count),
    values: outValues.slice(0, count * SEGMENT_STRIDE),
  };
}

/** Sample a built segment at an instant inside [t0Ms, t1Ms] (clamped). */
export function sampleSegment(segment: PropagationSegment, atMs: number): HermiteEndpoint {
  const hSeconds = (segment.t1Ms - segment.t0Ms) / 1000;
  const rawS = (atMs - segment.t0Ms) / (segment.t1Ms - segment.t0Ms);
  const s = Math.min(1, Math.max(0, rawS));
  return hermiteState(
    { position: segment.p0, velocity: segment.v0 },
    { position: segment.p1, velocity: segment.v1 },
    hSeconds,
    s,
  );
}

/** Build contiguous segments covering [startMs, endMs] at a fixed step. */
export function buildSegmentChain(
  satrec: SatRec,
  noradId: string,
  startMs: number,
  endMs: number,
  hMs: number,
): PropagationSegment[] {
  const segments: PropagationSegment[] = [];
  for (let t0Ms = startMs; t0Ms < endMs; t0Ms += hMs) {
    const t1Ms = Math.min(t0Ms + hMs, endMs);
    segments.push(buildSegment(satrec, noradId, new Date(t0Ms), new Date(t1Ms)));
  }
  return segments;
}

/** Sample a chain of segments at an arbitrary instant covered by it. */
export function sampleChain(segments: readonly PropagationSegment[], atMs: number): HermiteEndpoint {
  const segment = segments.find((s) => atMs >= s.t0Ms && atMs <= s.t1Ms) ?? segments[segments.length - 1];
  return sampleSegment(segment, atMs);
}
