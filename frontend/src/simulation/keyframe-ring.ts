import type { ObjectMeta } from '../data/catalog-types.js';
import type { PropagationPool } from '../propagation/worker-pool.js';
import {
  SEGMENT_STRIDE,
  type PackedSegmentBatch,
  type PropagationSegment,
} from '../propagation/segment-builder.js';

/** Per-object Hermite segment endpoints stored flat as SoA typed arrays
 * (stride = SEGMENT_STRIDE = 12). Deeply immutable: each rebuild replaces
 * buffers wholesale. `.segments` materializes a legacy Map lazily only when
 * read by tests or debug views — never during normal `rebuildRing`. */
export interface KeyframeRing {
  readonly count: number;
  readonly values: Float64Array;
  readonly valid: Uint8Array;
  readonly validCount: number;
  readonly segments: ReadonlyMap<string, PropagationSegment>;
  readonly windowT0Ms: number;
  readonly windowT1Ms: number;
  readonly generation: number;
}

const EMPTY_VALUES = new Float64Array(0);
const EMPTY_VALID = new Uint8Array(0);
const EMPTY_SEGMENTS: ReadonlyMap<string, PropagationSegment> = new Map();

export function createEmptyRing(): KeyframeRing {
  return {
    count: 0,
    values: EMPTY_VALUES,
    valid: EMPTY_VALID,
    validCount: 0,
    segments: EMPTY_SEGMENTS,
    windowT0Ms: 0,
    windowT1Ms: 0,
    generation: 0,
  };
}

export interface RebuildResult {
  readonly ring: KeyframeRing;
  readonly ok: boolean;
}

function makeRing(
  objects: readonly ObjectMeta[],
  values: Float64Array,
  valid: Uint8Array,
  validCount: number,
  windowT0Ms: number,
  windowT1Ms: number,
  generation: number,
): KeyframeRing {
  let cachedSegments: ReadonlyMap<string, PropagationSegment> | null = null;
  return {
    count: objects.length,
    values,
    valid,
    validCount,
    windowT0Ms,
    windowT1Ms,
    generation,
    get segments(): ReadonlyMap<string, PropagationSegment> {
      if (cachedSegments === null) {
        const map = new Map<string, PropagationSegment>();
        for (let i = 0; i < objects.length; i++) {
          if (valid[i] === 0) continue;
          const o = i * SEGMENT_STRIDE;
          map.set(objects[i].norad, {
            noradId: objects[i].norad,
            t0Ms: windowT0Ms,
            t1Ms: windowT1Ms,
            p0: { x: values[o], y: values[o + 1], z: values[o + 2] },
            v0: { x: values[o + 3], y: values[o + 4], z: values[o + 5] },
            p1: { x: values[o + 6], y: values[o + 7], z: values[o + 8] },
            v1: { x: values[o + 9], y: values[o + 10], z: values[o + 11] },
          });
        }
        cachedSegments = map;
      }
      return cachedSegments;
    },
  };
}

function copyPackedBatches(
  batches: readonly PackedSegmentBatch[],
  count: number,
  values: Float64Array,
  valid: Uint8Array,
): number {
  let validCount = 0;
  for (let b = 0; b < batches.length; b++) {
    const { indices, values: srcValues } = batches[b];
    for (let j = 0; j < indices.length; j++) {
      const idx = indices[j];
      if (idx < 0 || idx >= count) continue;
      const src = j * SEGMENT_STRIDE;
      const dst = idx * SEGMENT_STRIDE;
      for (let k = 0; k < SEGMENT_STRIDE; k++) values[dst + k] = srcValues[src + k];
      if (valid[idx] === 0) {
        valid[idx] = 1;
        validCount++;
      }
    }
  }
  return validCount;
}

function packSegments(
  built: readonly PropagationSegment[],
  objects: readonly ObjectMeta[],
  values: Float64Array,
  valid: Uint8Array,
): number {
  const indexByNorad = new Map<string, number>();
  for (let i = 0; i < objects.length; i++) indexByNorad.set(objects[i].norad, i);
  let validCount = 0;
  for (let i = 0; i < built.length; i++) {
    const s = built[i];
    const idx = indexByNorad.get(s.noradId);
    if (idx === undefined) continue;
    const dst = idx * SEGMENT_STRIDE;
    values[dst] = s.p0.x;
    values[dst + 1] = s.p0.y;
    values[dst + 2] = s.p0.z;
    values[dst + 3] = s.v0.x;
    values[dst + 4] = s.v0.y;
    values[dst + 5] = s.v0.z;
    values[dst + 6] = s.p1.x;
    values[dst + 7] = s.p1.y;
    values[dst + 8] = s.p1.z;
    values[dst + 9] = s.v1.x;
    values[dst + 10] = s.v1.y;
    values[dst + 11] = s.v1.z;
    if (valid[idx] === 0) {
      valid[idx] = 1;
      validCount++;
    }
  }
  return validCount;
}

/**
 * Rebuild the ring for `[t0Ms, t1Ms)`. Prefers `pool.buildPacked` (zero
 * `PropagationSegment` object allocation); falls back to `pool.buildSegments`
 * for test pools that omit it. On error, returns the previous ring unchanged.
 */
export async function rebuildRing(
  ring: KeyframeRing,
  pool: PropagationPool,
  objects: readonly ObjectMeta[],
  t0Ms: number,
  t1Ms: number,
): Promise<RebuildResult> {
  try {
    const count = objects.length;
    const values = new Float64Array(count * SEGMENT_STRIDE);
    const valid = new Uint8Array(count);
    const validCount = pool.buildPacked
      ? copyPackedBatches(await pool.buildPacked(objects, t0Ms, t1Ms), count, values, valid)
      : packSegments(await pool.buildSegments(objects, t0Ms, t1Ms), objects, values, valid);
    return {
      ring: makeRing(objects, values, valid, validCount, t0Ms, t1Ms, ring.generation + 1),
      ok: true,
    };
  } catch (cause) {
    console.error('rebuildRing: segment build failed, keeping the previous ring', cause);
    return { ring, ok: false };
  }
}
