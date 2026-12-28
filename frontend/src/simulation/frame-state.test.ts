import { describe, expect, it } from 'vitest';
import { createPropagationPool, createInProcessRunner, type PropagationPool } from '../propagation/worker-pool.js';
import { buildPackedSegments, sampleSegment } from '../propagation/segment-builder.js';
import { rebuildRing, createEmptyRing } from './keyframe-ring.js';
import { createFrameState, evaluateFrame, Flag } from './frame-state.js';
import { makeTestCatalog } from './test-fixtures.js';

const { objects, satrecs } = makeTestCatalog(10);
const T0_MS = Date.parse('2026-01-01T00:00:00.000Z');
const T1_MS = T0_MS + 60_000;

async function buildTestRing() {
  const pool = createPropagationPool([createInProcessRunner(satrecs)]);
  const result = await rebuildRing(createEmptyRing(), pool, objects, T0_MS, T1_MS);
  return result.ring;
}

describe('evaluateFrame', () => {
  it('never reallocates its buffers across 600 evaluations — DoD: zero allocations after warm-up', async () => {
    const ring = await buildTestRing();
    const frameState = createFrameState(objects.length);
    const positionsRef = frameState.positions;
    const velocitiesRef = frameState.velocities;
    const flagsRef = frameState.flags;

    for (let i = 0; i < 600; i++) {
      const result = evaluateFrame(frameState, ring, objects, T0_MS + i * 100);
      expect(result).toBe(frameState);
      expect(result.positions).toBe(positionsRef);
      expect(result.velocities).toBe(velocitiesRef);
      expect(result.flags).toBe(flagsRef);
    }
  });

  it('is a pure function of (ring, objects, epoch) — two independent buffers at the same epoch are bit-identical', async () => {
    const ring = await buildTestRing();
    const a = evaluateFrame(createFrameState(objects.length), ring, objects, T0_MS + 12_345);
    const b = evaluateFrame(createFrameState(objects.length), ring, objects, T0_MS + 12_345);
    expect(a.positions).toEqual(b.positions);
    expect(a.velocities).toEqual(b.velocities);
    expect(a.flags).toEqual(b.flags);
  });

  // The enum's value changed in M1.7a (1 << 0 -> 1 << 2). A test that only
  // checks the constants would not catch evaluateFrame writing one bit while
  // a consumer reads another, so pin the round trip through the real path.
  it('still flags an uncovered object Stale after the M1.7a renumbering', () => {
    // `Flag` is a const enum, so an assertion against `Flag.Stale` is inlined
    // at compile time and would pass whatever the bit is. Assert the literal.
    const result = evaluateFrame(createFrameState(objects.length), createEmptyRing(), objects, T0_MS);
    expect(result.flags[0]).toBe(4); // 1 << 2, the brief's bit — not 1
  });

  it('clears Stale when a segment does cover the epoch', async () => {
    const ring = await buildTestRing();
    const frameState = createFrameState(objects.length);
    const result = evaluateFrame(frameState, ring, objects, T0_MS);
    expect(result.flags[0] & Flag.Stale).toBe(0);
  });

  it('flags an object Stale, never NaN, when no segment covers it yet', async () => {
    const frameState = createFrameState(objects.length);
    evaluateFrame(frameState, createEmptyRing(), objects, T0_MS);
    for (let i = 0; i < objects.length; i++) {
      expect(frameState.flags[i]).toBe(Flag.Stale);
      expect(Number.isNaN(frameState.positions[i * 3])).toBe(false);
    }
  });

  // D-C: the ring can hold a segment for an object while the clock has
  // moved past that segment's own window — the gap between "needsRebuild
  // became true" and the async rebuild resolving. Brief: "no segment
  // covers this epoch" must flag Stale, not silently freeze as Flag.None.
  it('flags Stale when the ring has a segment but the epoch has moved past its window', async () => {
    const ring = await buildTestRing();
    const frameState = createFrameState(objects.length);
    evaluateFrame(frameState, ring, objects, T0_MS + 100); // inside the window
    const lastGoodX = frameState.positions[0];
    expect(frameState.flags[0] & Flag.Stale).toBe(0);

    evaluateFrame(frameState, ring, objects, T1_MS + 5_000); // 5s past t1Ms
    expect(frameState.flags[0]).toBe(Flag.Stale);
    // Position is left untouched at its last-written value, never NaN.
    expect(frameState.positions[0]).toBe(lastGoodX);
    expect(Number.isNaN(frameState.positions[0])).toBe(false);
  });

  it('is not Stale exactly at the segment boundary (inclusive)', async () => {
    const ring = await buildTestRing();
    const frameState = createFrameState(objects.length);
    evaluateFrame(frameState, ring, objects, T1_MS); // exactly t1Ms
    expect(frameState.flags[0] & Flag.Stale).toBe(0);
  });

  it('matches sampleSegment on a packed SoA ring and leaves stale slots untouched', async () => {
    const skipIndex = 3;
    const packedPool: PropagationPool = {
      buildSegments: createPropagationPool([createInProcessRunner(satrecs)]).buildSegments,
      async buildPacked(objs, t0Ms, t1Ms) {
        const items = objs
          .map((o, index) => ({ index, satrec: satrecs.get(o.norad)!, noradId: o.norad }))
          .filter((item) => item.index !== skipIndex);
        return [buildPackedSegments(items, new Date(t0Ms), new Date(t1Ms))];
      },
      terminate() {},
    };

    const { ring, ok } = await rebuildRing(createEmptyRing(), packedPool, objects, T0_MS, T1_MS);
    expect(ok).toBe(true);
    expect(ring.count).toBe(objects.length);
    expect(ring.validCount).toBe(objects.length - 1);
    expect(ring.valid[skipIndex]).toBe(0);

    const frameState = createFrameState(objects.length);
    const mutablePositions = frameState.positions as Float32Array;
    mutablePositions[skipIndex * 3] = 1234.5;
    mutablePositions[skipIndex * 3 + 1] = -234.5;
    mutablePositions[skipIndex * 3 + 2] = 56.25;

    const epochMs = T0_MS + 17_500;
    evaluateFrame(frameState, ring, objects, epochMs);

    expect(frameState.flags[skipIndex]).toBe(Flag.Stale);
    expect(frameState.positions[skipIndex * 3]).toBe(1234.5);
    expect(frameState.positions[skipIndex * 3 + 1]).toBe(-234.5);
    expect(frameState.positions[skipIndex * 3 + 2]).toBe(56.25);

    const lazyMap = ring.segments;
    expect(ring.segments).toBe(lazyMap);
    expect(lazyMap.size).toBe(objects.length - 1);

    for (let i = 0; i < objects.length; i++) {
      if (i === skipIndex) continue;
      expect(frameState.flags[i]).toBe(Flag.None);
      const sampled = sampleSegment(lazyMap.get(objects[i].norad)!, epochMs);
      expect(Math.abs(frameState.positions[i * 3] - Math.fround(sampled.position.x))).toBe(0);
      expect(Math.abs(frameState.positions[i * 3 + 1] - Math.fround(sampled.position.y))).toBe(0);
      expect(Math.abs(frameState.positions[i * 3 + 2] - Math.fround(sampled.position.z))).toBe(0);
      expect(Math.abs(frameState.positions[i * 3] - sampled.position.x)).toBeLessThan(1e-3);
      expect(Math.abs(frameState.velocities[i * 3] - Math.fround(sampled.velocity.x))).toBe(0);
      expect(Math.abs(frameState.velocities[i * 3 + 1] - Math.fround(sampled.velocity.y))).toBe(0);
      expect(Math.abs(frameState.velocities[i * 3 + 2] - Math.fround(sampled.velocity.z))).toBe(0);
    }
  });
});
