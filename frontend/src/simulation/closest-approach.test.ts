import { describe, expect, it } from 'vitest';
import { closestApproach } from './closest-approach.js';

const parabola = (t0: number, d0: number) => (t: number) => d0 + ((t - t0) / 1000) ** 2;

describe('closestApproach', () => {
  it('finds an interior minimum to 1 s', () => {
    const a = closestApproach(parabola(5_123, 100), 0, 20_000, 600, [])!;
    expect(a).not.toBeNull();
    expect(Math.abs(a.etS - 5_123)).toBeLessThanOrEqual(1);
    expect(a.distanceKm).toBeCloseTo(100, 3);
  });

  it('edge minimum is not an event', () => {
    expect(closestApproach((t) => 100 + t, 0, 20_000, 600, [])).toBeNull();
    expect(closestApproach((t) => 100 - t / 1000, 0, 20_000, 600, [])).toBeNull();
  });

  it('never across a jump', () => {
    // The true minimum sits inside a wide jump: it must not be reported, nor interpolated to.
    const a = closestApproach(parabola(10_000, 50), 0, 20_000, 600, [[9_000, 11_000]]);
    expect(a === null || a.etS < 9_000 || a.etS > 11_000).toBe(true);
  });

  it('rejects a narrow jump strictly between two grid samples and never probes inside it', () => {
    const probed: number[] = [];
    const fn = (t: number) => {
      probed.push(t);
      return parabola(10_000, 50)(t);
    };
    const a = closestApproach(fn, 0, 20_000, 600, [[9_900, 10_100]]);
    expect(a).toBeNull();
    expect(probed.every((t) => t < 9_900 || t > 10_100)).toBe(true);
  });

  it('finds a valid secondary interior minimum when a deeper global minimum sits inside a jump', () => {
    const fn = (t: number) => Math.min(parabola(5_000, 10)(t), parabola(15_200, 80)(t));
    const a = closestApproach(fn, 0, 20_000, 600, [[4_500, 5_500]])!;
    expect(a).not.toBeNull();
    expect(Math.abs(a.etS - 15_200)).toBeLessThanOrEqual(1);
    expect(a.distanceKm).toBeCloseTo(80, 2);
  });

  it('no data at all', () => {
    expect(closestApproach(() => null, 0, 20_000, 600, [])).toBeNull();
  });
});
