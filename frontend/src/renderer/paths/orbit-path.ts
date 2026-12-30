import {
  propagate,
  PropagationFailedError,
  temeToJ2000Matrix,
  applyMat3,
  type OmmRecord,
} from '@orcas/physics';
import type { SatRec } from 'satellite.js';

/**
 * Sampling one object's orbit into a polyline (brief §I M1.7, "orbit paths").
 *
 * ⭐ The path is **propagated, not drawn as an ellipse.** A two-body ellipse
 * from the Keplerian elements would be cheaper and wrong: SGP4 carries J2
 * oblateness and drag, so a real orbit precesses and decays. Sampling the
 * same propagator the object itself uses is the only way the path and the
 * satellite agree — a satellite visibly off its own orbit line is the most
 * obvious possible rendering bug, and it is what a Kepler path produces.
 *
 * ⚠️ **A real orbit does not close.** After exactly one period the object is
 * not back where it started: nodal regression and drag have moved it. This
 * module therefore never joins the last sample to the first. The gap is
 * real, it is usually sub-pixel, and closing it would be inventing a
 * position — the same class of error as inventing a size.
 *
 * Samples are returned in **approximate-J2000** km — each SGP4 (TEME)
 * result is rotated with the same per-instant matrix `segment-builder.ts`
 * uses, so a path and the points it sits among share a frame. Skipping
 * that rotation leaves the path ~35 km off its own satellite at LEO in
 * 2026 (full IAU-1976 precession since J2000).
 *
 * Samples are spaced uniformly in **eccentric anomaly** `E` (rad), mapping
 * each `E_i = E_0 - π + 2πi / (N - 1)` back to UTC sample time `at` (ms) via
 * Kepler's equation `M = E - e sin E`. This concentrates vertices around
 * high-curvature perigee on HEO / Molniya / GTO orbits while keeping the span
 * equal to exactly one mean orbital period (`periodMs`, since
 * `sin(E_0 + π) = sin(E_0 - π)`), placing odd-sample midpoints exactly at
 * `atMs`, and reducing to uniform time stepping as `e → 0`.
 */

/** Enough to keep a LEO orbit's curvature under a pixel at typical framing,
 * cheap enough to redo for every focus change. Brief §I asks for resampling
 * at 0.2 Hz, not per frame — that cadence is the caller's job. */
export const DEFAULT_PATH_SAMPLES = 180;

const SECONDS_PER_DAY = 86_400;
const TWO_PI = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;
const MAX_ECCENTRICITY = 0.9899;
const KEPLER_MAX_ITERATIONS = 12;
const KEPLER_TOLERANCE_RAD = 1e-11;

/**
 * Solve Kepler's equation `M = E - e sin E` for eccentric anomaly `E` (rad)
 * using Newton-Raphson (up to 12 iterations, stopping when `|ΔE| < 1e-11` rad).
 * Up to 12 iterations guarantees convergence across `e ∈ [0, 0.9899]` even near
 * `M = 0` / `2π` where initializing at `E = π` takes ~9–11 steps.
 *
 * Frame-independent orbital-element helper (pure scalar math).
 *
 * @param meanAnomalyRad Mean anomaly `M` (rad); wrapped into `[0, 2π)`.
 * @param eccentricity Orbital eccentricity (dimensionless); clamped to `[0, 0.9899]`.
 * @returns Eccentric anomaly `E` (rad).
 */
export function solveEccentricAnomalyRad(meanAnomalyRad: number, eccentricity: number): number {
  const e = Math.min(MAX_ECCENTRICITY, Math.max(0, eccentricity));
  const m = ((meanAnomalyRad % TWO_PI) + TWO_PI) % TWO_PI;
  if (e < 1e-8) return m;

  let E = e > 0.8 ? Math.PI : m;
  for (let iter = 0; iter < KEPLER_MAX_ITERATIONS; iter++) {
    const delta = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    E -= delta;
    if (Math.abs(delta) < KEPLER_TOLERANCE_RAD) break;
  }
  return E;
}

export class OrbitPathError extends Error {
  constructor(
    readonly noradId: string,
    readonly cause: unknown,
  ) {
    super(`could not sample an orbit path for ${noradId}`);
    this.name = 'OrbitPathError';
  }
}

/**
 * Orbital period in seconds, from the record's own mean motion.
 *
 * `MEAN_MOTION` is revolutions per day, so the period is simply
 * `86400 / n`. This is the *mean* period the element set was fitted with,
 * which is exactly the span one path should cover — not a period derived
 * from the semi-major axis, which the record does not carry.
 */
export function orbitalPeriodSec(record: OmmRecord): number {
  const revsPerDay = record.MEAN_MOTION;
  if (!Number.isFinite(revsPerDay) || revsPerDay <= 0) {
    throw new RangeError(`MEAN_MOTION must be a positive number of rev/day, got ${String(revsPerDay)}`);
  }
  return SECONDS_PER_DAY / revsPerDay;
}

export type PathFloatBuffer = Float32Array | Float64Array;

export interface SampleOrbitPathArgs<T extends PathFloatBuffer = Float32Array> {
  readonly satrec: SatRec;
  readonly record: OmmRecord;
  readonly noradId: string;
  /** Centre of the sampled span, ms since the Unix epoch. */
  readonly atMs: number;
  readonly samples?: number;
  /** Reused across calls to keep this allocation-free on the resample
   * cadence. Must hold `samples * 3` floats. */
  readonly out?: T;
}

/**
 * Sample one full orbital period into `out` as approximate-`J2000` positions
 * in `km` (three floats per sample), rotating each `TEME` (`km`) SGP4 state via
 * `temeToJ2000Matrix(at)` at its sample UTC instant (`ms` since Unix epoch).
 *
 * Samples are spaced uniformly in eccentric anomaly `E` (`rad`) centred on
 * `E_0` at `atMs` (`ms`), covering `[-π, +π]` in `E` and therefore exactly one
 * mean orbital period (`86400 / MEAN_MOTION` s, converted to `ms`). For odd
 * `samples`, the middle index `(samples - 1) / 2` lands at `dE = 0` (`atMs`).
 *
 * Throws `OrbitPathError` if any sample fails to propagate. Deliberately
 * all-or-nothing: a path silently missing its far half looks like a real
 * orbit that simply stops, which is worse than no path at all. The caller
 * draws nothing for that object and the object keeps its point.
 */
export function sampleOrbitPath<T extends PathFloatBuffer = Float32Array>(args: SampleOrbitPathArgs<T>): T {
  const { satrec, record, noradId, atMs } = args;
  const samples = args.samples ?? DEFAULT_PATH_SAMPLES;
  if (samples < 2) throw new RangeError(`a path needs at least 2 samples, got ${samples}`);

  const out = (args.out ?? new Float32Array(samples * 3)) as T;
  if (out.length < samples * 3) {
    throw new RangeError(`out holds ${out.length} floats, need ${samples * 3}`);
  }

  const periodMs = orbitalPeriodSec(record) * 1000;
  const nRadPerMs = TWO_PI / periodMs;
  const e = Math.min(MAX_ECCENTRICITY, Math.max(0, record.ECCENTRICITY));
  const recordEpochMs = Date.parse(record.EPOCH);
  const m0Rad =
    record.MEAN_ANOMALY * DEG_TO_RAD +
    (Number.isFinite(recordEpochMs) ? (atMs - recordEpochMs) * nRadPerMs : 0);
  const e0Rad = solveEccentricAnomalyRad(m0Rad, e);
  const mCenterUnwrapped = e0Rad - e * Math.sin(e0Rad);

  for (let i = 0; i < samples; i++) {
    // samples - 1 intervals, so E spans exactly [-π, +π] (one full period in M).
    const dE = -Math.PI + (TWO_PI * i) / (samples - 1);
    const Ei = e0Rad + dE;
    const dM = Ei - e * Math.sin(Ei) - mCenterUnwrapped;
    const at = new Date(atMs + dM / nRadPerMs);
    const toJ2000 = temeToJ2000Matrix(at);
    try {
      const state = propagate(satrec, at, noradId);
      const p = applyMat3(toJ2000, state.positionEciKm);
      out[i * 3] = p.x;
      out[i * 3 + 1] = p.y;
      out[i * 3 + 2] = p.z;
    } catch (error) {
      if (error instanceof PropagationFailedError) throw new OrbitPathError(noradId, error);
      throw error;
    }
  }

  return out;
}

/**
 * Expand `samples` positions into the vertex pairs a `LineSegments` draws:
 * `[p0,p1, p1,p2, p2,p3, ...]`, so one buffer carries the whole path with
 * no index buffer and no per-object draw call.
 *
 * `LineSegments` rather than `Line` because many paths merge into one
 * geometry that way; `Line` would need one object each, and the brief's
 * budget (§G) counts draw calls, not vertices.
 */
export function toLineSegments(positions: Float32Array, samples: number, out?: Float32Array): Float32Array {
  const segments = samples - 1;
  const target = out ?? new Float32Array(segments * 6);
  if (target.length < segments * 6) {
    throw new RangeError(`out holds ${target.length} floats, need ${segments * 6}`);
  }
  for (let i = 0; i < segments; i++) {
    target[i * 6] = positions[i * 3];
    target[i * 6 + 1] = positions[i * 3 + 1];
    target[i * 6 + 2] = positions[i * 3 + 2];
    target[i * 6 + 3] = positions[(i + 1) * 3];
    target[i * 6 + 4] = positions[(i + 1) * 3 + 1];
    target[i * 6 + 5] = positions[(i + 1) * 3 + 2];
  }
  return target;
}
