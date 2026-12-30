// frontend/src/renderer/solar/spacecraft-sampling.test.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHorizonsEphemeris } from '../../data/horizons-ephemeris.js';
import { createHorizonsIndex, type HorizonsIndex } from '../../data/horizons-index.js';
import { etSecondsFromUtcMs } from '../../data/planet-ephemeris.js';
import {
  HALO_ORBIT_PERIOD_S,
  buildAdaptiveTimes,
  isPositionDiscontinuity,
  isSegmentJumpHidden,
  spacecraftBoundPeriodS,
} from './spacecraft-sampling.js';

function loadSpacecraftIndex(): HorizonsIndex {
  const f = readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/spacecraft.bin'));
  return createHorizonsIndex(parseHorizonsEphemeris(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)));
}

describe('spacecraftBoundPeriodS', () => {
  it('computes ~89.1 day bound heliocentric period for Parker Solar Probe (centre 0)', () => {
    const idx = loadSpacecraftIndex();
    const s = new Float64Array(6);
    const et = etSecondsFromUtcMs(Date.UTC(2026, 11, 30, 6, 3, 15));
    expect(idx.stateInto(-96, et, s)).toBe(0);
    const periodS = spacecraftBoundPeriodS(s, 0);
    expect(periodS).not.toBeNull();
    expect(periodS! / 86400).toBeGreaterThan(85);
    expect(periodS! / 86400).toBeLessThan(93);
  });

  it('returns null for escaping hyperbolic Voyager 1 (centre 0)', () => {
    const idx = loadSpacecraftIndex();
    const s = new Float64Array(6);
    const et = etSecondsFromUtcMs(Date.UTC(2026, 11, 30, 6, 3, 15));
    expect(idx.stateInto(-31, et, s)).toBe(0);
    expect(spacecraftBoundPeriodS(s, 0)).toBeNull();
  });

  it('returns the ~180-day halo period for Earth-centred L1/L2 craft (JWST at 1.69M km) but null for fast hyperbolic Earth flybys', () => {
    const jwst = new Float64Array([1_690_000, 0, 0, 0, 0.087, 0]);
    expect(spacecraftBoundPeriodS(jwst, 399)).toBe(HALO_ORBIT_PERIOD_S);
    // Europa Clipper on 2026-12-06 Earth flyby: r = 2.66M km, v ~ 9.5 km/s (hyperbolic, NOT an L2 halo orbiter!)
    const clipperFlyby = new Float64Array([2_660_000, 0, 0, 9.5, 0, 0]);
    expect(spacecraftBoundPeriodS(clipperFlyby, 399)).toBeNull();
  });
});

describe('isPositionDiscontinuity & isSegmentJumpHidden', () => {
  it('treats smooth planetary gravity-assist flybys as continuous (no false positive)', () => {
    // Europa Clipper 2026-12-03 Earth flyby: dv = 5.82 km/s over 86,400 s, trapezoid residual ~165,828 km.
    const dt = 86400;
    const p0 = [0, 0, 0];
    const v0 = [30, 0, 0];
    const v1 = [30, 5.82, 0];
    const p1 = [30 * dt, 0.5 * 5.82 * dt + 165_828, 0];
    expect(isPositionDiscontinuity(p0[0]!, p0[1]!, p0[2]!, v0[0]!, v0[1]!, v0[2]!, p1[0]!, p1[1]!, p1[2]!, v1[0]!, v1[1]!, v1[2]!, dt)).toBe(false);
  });

  it('flags genuine SPK position teleports (Psyche 2027-02-01 1.62M km stitch, Parker 79,743 km jump)', () => {
    const dt = 86400;
    // Psyche 2027-02-01: dv = 0.546 km/s, residual = 1,622,194 km.
    expect(isPositionDiscontinuity(0, 0, 0, 21, 0, 0, 21 * dt + 1_622_194, 0, 0, 21.546, 0, 0, dt)).toBe(true);
    // Parker 2025-06-25: dv = 0.175 km/s over 3600 s, residual = 79,743 km.
    expect(isPositionDiscontinuity(0, 0, 0, 40, 0, 0, 40 * 3600 + 79_743, 0, 0, 40.175, 0, 0, 3600)).toBe(true);
  });

  it('honors narrow jump spans (<= 3 days) verbatim, and only hides actual discontinuous segments inside 256-day cruise chunks', () => {
    const narrowJump: readonly (readonly [number, number])[] = [[1000, 1200]];
    expect(isSegmentJumpHidden(900, 1300, narrowJump, false)).toBe(true);
    expect(isSegmentJumpHidden(1050, 1150, narrowJump, false)).toBe(true);

    // 256-day coarse chunk: smooth segments inside stay visible; true discontinuity segment is hidden.
    const coarseChunk: readonly (readonly [number, number])[] = [[0, 256 * 86400]];
    expect(isSegmentJumpHidden(100 * 86400, 101 * 86400, coarseChunk, false)).toBe(false);
    expect(isSegmentJumpHidden(100 * 86400, 101 * 86400, coarseChunk, true)).toBe(true);
  });
});

describe('buildAdaptiveTimes', () => {
  it('resolves Parker Solar Probe perihelion smoothly (< 8 deg max turn angle vs 77.8 deg uniform)', () => {
    const idx = loadSpacecraftIndex();
    const etNow = etSecondsFromUtcMs(Date.UTC(2026, 11, 30, 6, 3, 15));
    const s = new Float64Array(6);
    idx.stateInto(-96, etNow, s);
    const periodS = spacecraftBoundPeriodS(s, 0)!;
    const n = 181;
    const times = new Float64Array(n);
    buildAdaptiveTimes(idx, -96, 0, etNow - periodS, etNow, n, times);

    expect(times[0]).toBeCloseTo(etNow - periodS, 6);
    expect(times[n - 1]).toBeCloseTo(etNow, 6);

    const pts: [number, number, number][] = [];
    let minR = Infinity;
    for (let i = 0; i < n; i++) {
      if (i > 0) expect(times[i]!).toBeGreaterThan(times[i - 1]!);
      expect(idx.stateInto(-96, times[i]!, s)).toBe(0);
      pts.push([s[0]!, s[1]!, s[2]!]);
      minR = Math.min(minR, Math.hypot(s[0]!, s[1]!, s[2]!));
    }
    // Must reach true SSB perihelion (~6.50M km on 2026-12-01), never cutting a chord across the Sun.
    expect(minR).toBeLessThan(6.6e6);

    let maxTurnDeg = 0;
    for (let i = 1; i < n - 1; i++) {
      const a = [pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]];
      const b = [pts[i + 1]![0] - pts[i]![0], pts[i + 1]![1] - pts[i]![1], pts[i + 1]![2] - pts[i]![2]];
      const cos = (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (Math.hypot(...a) * Math.hypot(...b));
      const deg = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
      maxTurnDeg = Math.max(maxTurnDeg, deg);
    }
    expect(maxTurnDeg).toBeLessThan(4);
  });

  it('stays uniform on a constant-speed circular orbit', () => {
    const r = 7000;
    const w = 0.001;
    const circular: HorizonsIndex = {
      targets: [-1],
      spans: () => [[0, 6000]],
      stateInto(_t, etS, out) {
        out.set([r * Math.cos(w * etS), r * Math.sin(w * etS), 0, -r * w * Math.sin(w * etS), r * w * Math.cos(w * etS), 0]);
        return 399;
      },
    };
    const times = new Float64Array(61);
    buildAdaptiveTimes(circular, -1, 399, 0, 6000, 61, times);
    for (let i = 0; i < 61; i++) expect(times[i]).toBeCloseTo(i * 100, 3);
  });
});
