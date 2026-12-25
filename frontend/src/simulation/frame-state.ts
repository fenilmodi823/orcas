import type { ObjectMeta } from '../data/catalog-types.js';
import type { KeyframeRing } from './keyframe-ring.js';
import { SEGMENT_STRIDE } from '../propagation/segment-builder.js';
import { Flag } from './flags.js';

export { Flag };

/**
 * Hot, read-every-frame state — brief §A.3 "Structure-of-arrays for hot
 * data." Readonly at the type level for every consumer; `evaluateFrame`
 * mutates the SAME underlying buffers in place every call — they are
 * never reallocated (see frame-state.test.ts's zero-allocation check).
 */
export interface FrameState {
  readonly epochMs: number;
  readonly count: number;
  readonly generation: number;
  readonly positions: Float32Array; // 3N, km, J2000 (segment-builder.ts's frame)
  readonly velocities: Float32Array; // 3N, km/s, J2000
  readonly flags: Uint8Array; // N
}

/** Internal mutable view of the same object — never exported. The public
 * `FrameState` type is readonly so nothing outside this module can
 * reassign a field; this module is the one place allowed to mutate it,
 * in place, forever. */
interface MutableFrameState {
  epochMs: number;
  count: number;
  generation: number;
  readonly positions: Float32Array;
  readonly velocities: Float32Array;
  readonly flags: Uint8Array;
}

/** Allocate a FrameState's buffers once, for `count` objects. Called
 * exactly once per debug-route mount — every subsequent frame reuses
 * these same arrays via evaluateFrame. */
export function createFrameState(count: number): FrameState {
  const state: MutableFrameState = {
    epochMs: 0,
    count,
    generation: -1,
    positions: new Float32Array(3 * count),
    velocities: new Float32Array(3 * count),
    flags: new Uint8Array(count),
  };
  return state;
}

/** Whether the loop has written this object's slot yet. A slot it never
 * wrote is all zeros (createFrameState), and nothing in orbit sits at the
 * Earth's centre. */
export function hasPosition(frame: Pick<FrameState, 'positions'>, index: number): boolean {
  const p = frame.positions;
  return p[index * 3] !== 0 || p[index * 3 + 1] !== 0 || p[index * 3 + 2] !== 0;
}

/**
 * Evaluate every object's position/velocity at `epochMs` and write the
 * result into `frameState`'s existing buffers — zero allocation. An
 * object with no segment covering the ring's current window is flagged
 * `Stale` and left at its last-written value; it is never written with
 * `NaN`.
 */
export function evaluateFrame(
  frameState: FrameState,
  ring: KeyframeRing,
  objects: readonly ObjectMeta[],
  epochMs: number,
): FrameState {
  const mutable = frameState as unknown as MutableFrameState;
  mutable.epochMs = epochMs;
  mutable.generation = ring.generation;

  const count = objects.length;
  const spanMs = ring.windowT1Ms - ring.windowT0Ms;
  const inWindow = spanMs > 0 && epochMs >= ring.windowT0Ms && epochMs <= ring.windowT1Ms;
  if (!inWindow || ring.count < count) {
    // M1.7b D-C: outside the ring window (or before a valid build lands),
    // flag Stale and leave last-written positions untouched, never NaN.
    mutable.flags.fill(Flag.Stale, 0, count);
    return frameState;
  }

  const hSeconds = spanMs / 1000;
  const s = (epochMs - ring.windowT0Ms) / spanMs;
  const s2 = s * s;
  const s3 = s2 * s;

  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = (s3 - 2 * s2 + s) * hSeconds;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = (s3 - s2) * hSeconds;

  const dh00 = (6 * s2 - 6 * s) / hSeconds;
  const dh10 = 3 * s2 - 4 * s + 1;
  const dh01 = (-6 * s2 + 6 * s) / hSeconds;
  const dh11 = 3 * s2 - 2 * s;

  const { values, valid } = ring;
  const { positions, velocities, flags } = mutable;

  for (let i = 0; i < count; i++) {
    if (valid[i] === 0) {
      flags[i] = Flag.Stale;
      continue;
    }
    const o = i * SEGMENT_STRIDE;
    const p0x = values[o];
    const p0y = values[o + 1];
    const p0z = values[o + 2];
    const v0x = values[o + 3];
    const v0y = values[o + 4];
    const v0z = values[o + 5];
    const p1x = values[o + 6];
    const p1y = values[o + 7];
    const p1z = values[o + 8];
    const v1x = values[o + 9];
    const v1y = values[o + 10];
    const v1z = values[o + 11];

    const dst = i * 3;
    positions[dst] = h00 * p0x + h10 * v0x + h01 * p1x + h11 * v1x;
    positions[dst + 1] = h00 * p0y + h10 * v0y + h01 * p1y + h11 * v1y;
    positions[dst + 2] = h00 * p0z + h10 * v0z + h01 * p1z + h11 * v1z;

    velocities[dst] = dh00 * p0x + dh10 * v0x + dh01 * p1x + dh11 * v1x;
    velocities[dst + 1] = dh00 * p0y + dh10 * v0y + dh01 * p1y + dh11 * v1y;
    velocities[dst + 2] = dh00 * p0z + dh10 * v0z + dh01 * p1z + dh11 * v1z;

    flags[i] = Flag.None;
  }
  return frameState;
}
