// frontend/src/renderer/solar/spacecraft-sampling.ts
import { GM_EARTH, GM_MOON, GM_SUN } from '@orcas/physics';
import type { HorizonsIndex, Span } from '../../data/horizons-index.js';
import { PLANETS } from './planets.js';

/** Sun–Earth L1/L2 halo orbit period (~180 d): 2-body Earth osculating period is invalid in the 3-body halo potential. */
export const HALO_ORBIT_PERIOD_S = 180 * 86400;
/** Beyond 500,000 km from Earth (past Moon & cislunar Artemis) a slow (< 1.5 km/s) craft is on an L1/L2 halo orbit. */
const EARTH_HALO_RADIUS_KM = 500_000;
const EARTH_HALO_MAX_SPEED_KM_S = 1.5;
const TOUCH_S = 1e-3;
/** Jump spans up to 3 days are honored directly (Artemis/lunar burns); wider 256-day cruise chunks use local continuity. */
const NARROW_JUMP_MAX_S = 3 * 86400;
/** Coarse/refined probe intervals for 2-pass cumulative velocity-angle CDF sampling (zero per-call allocation). */
const PROBE_STEPS = 512;

const _s = new Float64Array(6);
const _tA = new Float64Array(PROBE_STEPS + 1);
const _tB = new Float64Array(PROBE_STEPS + 1);
const _cdf = new Float64Array(PROBE_STEPS + 1);

/** Gravitational parameter μ (km³/s²) for any Horizons centre including Solar System Barycentre (0 → GM_SUN). */
export function gravitationalMuKm3S2(centre: number): number | null {
  if (centre === 0) return GM_SUN;
  if (centre === 399) return GM_EARTH;
  if (centre === 301) return GM_MOON;
  for (let i = 0; i < PLANETS.length; i++) if (PLANETS[i]!.naifId === centre) return PLANETS[i]!.gmKm3S2;
  return null;
}

/**
 * Bound orbital period (s) for a spacecraft in `centre` from state `[x, y, z, vx, vy, vz]` (km, km/s).
 * Returns `HALO_ORBIT_PERIOD_S` for Earth-centred L1/L2 craft (JWST, SOHO, DSCOVR), the Keplerian osculating
 * period for bound orbits (`ε < 0`), or `null` for hyperbolic/escaping trajectories (Voyager 1/2, Pioneer, NH, flybys).
 */
export function spacecraftBoundPeriodS(state6: ArrayLike<number>, centre: number): number | null {
  const x = state6[0] ?? NaN;
  const y = state6[1] ?? NaN;
  const z = state6[2] ?? NaN;
  const vx = state6[3] ?? NaN;
  const vy = state6[4] ?? NaN;
  const vz = state6[5] ?? NaN;
  const r = Math.hypot(x, y, z);
  if (!(r > 0)) return null;
  const v2 = vx * vx + vy * vy + vz * vz;
  if (centre === 399 && r > EARTH_HALO_RADIUS_KM && v2 < EARTH_HALO_MAX_SPEED_KM_S * EARTH_HALO_MAX_SPEED_KM_S) {
    return HALO_ORBIT_PERIOD_S;
  }
  const mu = gravitationalMuKm3S2(centre);
  if (mu === null) return null;
  const energy = 0.5 * v2 - mu / r;
  if (!(energy < 0)) return null;
  const a = -mu / (2 * energy);
  const periodS = 2 * Math.PI * Math.sqrt((a * a * a) / mu);
  return Number.isFinite(periodS) && periodS > 0 ? periodS : null;
}

/**
 * True when consecutive states exhibit an unphysical position teleport (e.g. SPK file stitch) rather than a
 * smooth orbit or continuous planetary gravity-assist flyby.
 * On any continuous flyby where velocity turns by `Δv` over `dt`, the trapezoidal position residual stays below
 * `~0.75 * |Δv| * dt`, whereas a genuine SPK teleport exceeds `1.5 * |Δv| * dt` and `0.25 * |Δp|` by 50–250×.
 */
export function isPositionDiscontinuity(
  x0: number, y0: number, z0: number,
  vx0: number, vy0: number, vz0: number,
  x1: number, y1: number, z1: number,
  vx1: number, vy1: number, vz1: number,
  dtS: number,
): boolean {
  if (!(dtS > 0)) return false;
  const vMag = Math.hypot(vx0, vy0, vz0) + Math.hypot(vx1, vy1, vz1);
  if (!(vMag > 0)) return false; // synthetic zero-velocity test fixture
  const dpx = x1 - x0;
  const dpy = y1 - y0;
  const dpz = z1 - z0;
  const dp = Math.hypot(dpx, dpy, dpz);
  const err = Math.hypot(
    dpx - 0.5 * (vx0 + vx1) * dtS,
    dpy - 0.5 * (vy0 + vy1) * dtS,
    dpz - 0.5 * (vz0 + vz1) * dtS,
  );
  const dv = Math.hypot(vx1 - vx0, vy1 - vy0, vz1 - vz0);
  return err > Math.max(1.5 * dv * dtS, 0.25 * dp);
}

/**
 * Whether segment `[et0, et1]` should be hidden as a discontinuity.
 * Always hides locally detected position teleports and narrow manifest jumps (≤ 3 days, e.g. Artemis/lunar burns),
 * while ignoring coarse 256-day cruise chunk flags that otherwise erase 8–17 months around smooth planetary flybys.
 */
export function isSegmentJumpHidden(
  et0: number,
  et1: number,
  jumps: readonly Span[],
  discontinuous: boolean,
): boolean {
  if (discontinuous) return true;
  for (let i = 0; i < jumps.length; i++) {
    const [a, b] = jumps[i]!;
    if (b - a > NARROW_JUMP_MAX_S) continue;
    if ((et0 >= a && et0 <= b) || (et1 >= a && et1 <= b) || (et0 < a && et1 > b)) return true;
  }
  return false;
}

/** Integrate exact velocity tangent turn angle `∠(\mathbf{v}_{i-1}, \mathbf{v}_i)` + baseline floor across `inTimes[0..m]` and invert the CDF into `outTimes[0..outCount-1]`. */
function redistributeByAngle(
  index: HorizonsIndex,
  naifId: number,
  centre: number,
  inTimes: Float64Array,
  inSteps: number,
  floor: number,
  outTimes: Float64Array,
  outCount: number,
): void {
  _cdf[0] = 0;
  let prevOk = index.stateInto(naifId, inTimes[0]!, _s) === centre;
  let pvx = _s[3] ?? 0, pvy = _s[4] ?? 0, pvz = _s[5] ?? 0;
  let pvm = Math.hypot(pvx, pvy, pvz);
  for (let i = 1; i <= inSteps; i++) {
    const t0 = inTimes[i - 1]!;
    const t1 = inTimes[i]!;
    const ok = index.stateInto(naifId, t1, _s) === centre;
    const vx = _s[3] ?? 0, vy = _s[4] ?? 0, vz = _s[5] ?? 0;
    const vm = Math.hypot(vx, vy, vz);
    let dAngle = 0;
    if (ok && prevOk && pvm > 0 && vm > 0) {
      const cos = Math.max(-1, Math.min(1, (pvx * vx + pvy * vy + pvz * vz) / (pvm * vm)));
      dAngle = Math.acos(cos);
    }
    _cdf[i] = _cdf[i - 1]! + dAngle + floor * (t1 - t0);
    prevOk = ok;
    pvx = vx; pvy = vy; pvz = vz; pvm = vm;
  }
  const total = _cdf[inSteps]!;
  outTimes[0] = inTimes[0]!;
  outTimes[outCount - 1] = inTimes[inSteps]!;
  if (!(total > 0)) {
    const t0 = inTimes[0]!;
    const span = inTimes[inSteps]! - t0;
    for (let i = 1; i < outCount - 1; i++) outTimes[i] = t0 + (span * i) / (outCount - 1);
    return;
  }
  let j = 0;
  for (let i = 1; i < outCount - 1; i++) {
    const target = (total * i) / (outCount - 1);
    while (j < inSteps - 1 && _cdf[j + 1]! < target) j++;
    const c0 = _cdf[j]!;
    const c1 = _cdf[j + 1]!;
    const frac = c1 > c0 ? (target - c0) / (c1 - c0) : 0;
    outTimes[i] = inTimes[j]! + frac * (inTimes[j + 1]! - inTimes[j]!);
  }
}

/**
 * Contiguous ET span of segments belonging to `(naifId, centre)` that covers `etS`, or null if unavailable.
 * Used for planet/moon-centred hyperbolic flybys (e.g. Europa Clipper's 6-day Dec 2026 Earth flyby) so adaptive
 * path sampling concentrates on the encounter instead of wasting 99.8% of points on cruise years in another centre.
 */
export function centreSpanAt(index: HorizonsIndex, naifId: number, centre: number, etS: number): Span | null {
  const segs = index.ephemeris?.segments.get(naifId);
  if (!segs) return null;
  const matching: [number, number][] = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]!;
    if (s.centre !== centre) continue;
    const kf = s.states.length / 6;
    matching.push([s.firstEtS, s.firstEtS + (kf - 1) * s.stepS]);
  }
  if (matching.length === 0) return null;
  matching.sort((a, b) => a[0] - b[0]);
  let start = matching[0]![0];
  let end = matching[0]![1];
  for (let i = 1; i < matching.length; i++) {
    const [a, b] = matching[i]!;
    if (a <= end + TOUCH_S) {
      if (b > end) end = b;
    } else {
      if (etS >= start - TOUCH_S && etS <= end + TOUCH_S) return [start, end];
      start = a;
      end = b;
    }
  }
  return etS >= start - TOUCH_S && etS <= end + TOUCH_S ? [start, end] : null;
}

/**
 * Fill `outTimes[0..count-1]` across `[tStart, tEnd]` spaced uniformly in cumulative velocity turning
 * angle `∫ d(∠v)` (NASA Eyes curvature-adaptive sampling). Resolves BOTH sharp perihelia AND sharp
 * aphelia of extreme eccentric orbits (e.g. Parker Solar Probe `e = 0.88` to ~2°/segment everywhere),
 * L1/L2 halo loops, and planetary gravity assists, while staying exact and uniform on circular orbits
 * and radial escape legs. Zero per-call heap allocations.
 */
export function buildAdaptiveTimes(
  index: HorizonsIndex,
  naifId: number,
  centre: number,
  tStart: number,
  tEnd: number,
  count: number,
  outTimes: Float64Array,
): void {
  if (count < 2) return;
  const span = tEnd - tStart;
  if (!(span > 0)) {
    outTimes.fill(tStart, 0, count);
    return;
  }
  const floor = (0.05 * 2 * Math.PI) / span;
  for (let i = 0; i <= PROBE_STEPS; i++) _tA[i] = tStart + (span * i) / PROBE_STEPS;
  redistributeByAngle(index, naifId, centre, _tA, PROBE_STEPS, floor, _tB, PROBE_STEPS + 1);
  redistributeByAngle(index, naifId, centre, _tB, PROBE_STEPS, floor, outTimes, count);
}
