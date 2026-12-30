// frontend/src/renderer/solar/spacecraft-trail.ts
import { GM_EARTH, GM_MOON } from '@orcas/physics';
import type { HorizonsIndex, Span } from '../../data/horizons-index.js';
import { etSecondsFromUtcMs } from '../../data/planet-ephemeris.js';
import { osculatingPeriodS } from './moon-trails.js';
import { PLANETS } from './planets.js';
import {
  buildAdaptiveTimes,
  isPositionDiscontinuity,
  isSegmentJumpHidden,
  spacecraftBoundPeriodS,
} from './spacecraft-sampling.js';

/** Segment kinds: flown is drawn solid, predicted dashed, hidden never (a gap, a change of centre, a jump). */
export const SEGMENT_FLOWN = 0;
export const SEGMENT_PREDICTED = 1;
export const SEGMENT_HIDDEN = 2;

/** Points per trail, oldest first, the spacecraft last. */
export const SPACECRAFT_TRAIL_SAMPLES = 181;
/** Upper cap for a heliocentric cruise trail (centre = the barycentre), s. */
export const CRUISE_TRAIL_S = 365.25 * 86400;

const _s = new Float64Array(6);
const _times = new Float64Array(SPACECRAFT_TRAIL_SAMPLES);

/** μ about a Horizons centre, km³/s²; null for the barycentre, which a cruise trail measures by the year instead. */
export function centreGmKm3S2(centre: number): number | null {
  if (centre === 399) return GM_EARTH;
  if (centre === 301) return GM_MOON;
  for (let i = 0; i < PLANETS.length; i++) if (PLANETS[i]!.naifId === centre) return PLANETS[i]!.gmKm3S2;
  return null;
}

export function inJump(etS: number, jumps: readonly Span[]): boolean {
  for (let i = 0; i < jumps.length; i++) if (etS >= jumps[i]![0] && etS <= jumps[i]![1]) return true;
  return false;
}
export function straddles(e0: number, e1: number, jumps: readonly Span[]): boolean {
  for (let i = 0; i < jumps.length; i++) if (e0 < jumps[i]![0] && e1 > jumps[i]![1]) return true;
  return false;
}

/**
 * A spacecraft's trail (NASA Eyes `TrailComponent`): up to one orbit about its centre now (capped at one year
 * for outer bound/hyperbolic cruise, ~180 d for Earth L1/L2 halo craft), sampled adaptively by velocity turning
 * angle so eccentric perihelia (e.g. Parker Solar Probe at 8.86 R_sun) stay smooth (~2°/segment). Points are
 * ICRF km relative to `centre` (`outKm`, 3 per point, oldest first, the spacecraft last) with one kind per segment.
 * Genuine position teleports and narrow manifest jumps (≤ 3 d) hide only the broken segment instead of blacking
 * out 256-day cruise chunks around smooth planetary flybys.
 */
export function writeSpacecraftTrail(
  index: HorizonsIndex,
  naifId: number,
  epochMs: number,
  flownUntilUtcMs: number,
  jumps: readonly Span[],
  outKm: Float64Array,
  kinds: Uint8Array,
  lengthOut?: Float64Array,
): number | null {
  const etNow = etSecondsFromUtcMs(epochMs);
  const centre = index.stateInto(naifId, etNow, _s);
  if (centre === null) return null;
  const gm = centreGmKm3S2(centre);
  const boundS = spacecraftBoundPeriodS(_s, centre);
  const lengthS =
    centre === 0
      ? boundS !== null
        ? Math.min(boundS, CRUISE_TRAIL_S)
        : CRUISE_TRAIL_S
      : (boundS ?? osculatingPeriodS(_s, gm!));
  if (lengthOut) lengthOut[0] = lengthS;
  const last = SPACECRAFT_TRAIL_SAMPLES - 1;
  buildAdaptiveTimes(index, naifId, centre, etNow - lengthS, etNow, SPACECRAFT_TRAIL_SAMPLES, _times);
  const flownUntilEtS = etSecondsFromUtcMs(flownUntilUtcMs);
  let firstValid = -1;
  let prevEtS = NaN;
  let prevOk = false;
  let px = 0, py = 0, pz = 0, pvx = 0, pvy = 0, pvz = 0;
  for (let i = 0; i <= last; i++) {
    const etS = _times[i]!;
    const ok = index.stateInto(naifId, etS, _s) === centre;
    const x = _s[0] ?? NaN, y = _s[1] ?? NaN, z = _s[2] ?? NaN;
    const vx = _s[3] ?? 0, vy = _s[4] ?? 0, vz = _s[5] ?? 0;
    if (ok) {
      if (firstValid < 0) firstValid = i;
      outKm[i * 3] = x;
      outKm[i * 3 + 1] = y;
      outKm[i * 3 + 2] = z;
    } else if (firstValid >= 0) {
      outKm.copyWithin(i * 3, (i - 1) * 3, i * 3);
    }
    if (i > 0) {
      const discontinuous = ok && prevOk && isPositionDiscontinuity(px, py, pz, pvx, pvy, pvz, x, y, z, vx, vy, vz, etS - prevEtS);
      const hidden = !ok || !prevOk || isSegmentJumpHidden(prevEtS, etS, jumps, discontinuous);
      kinds[i - 1] = hidden ? SEGMENT_HIDDEN : etS > flownUntilEtS ? SEGMENT_PREDICTED : SEGMENT_FLOWN;
    }
    prevEtS = etS;
    prevOk = ok;
    if (ok) {
      px = x; py = y; pz = z; pvx = vx; pvy = vy; pvz = vz;
    }
  }
  for (let i = 0; i < firstValid; i++) outKm.copyWithin(i * 3, firstValid * 3, firstValid * 3 + 3);
  return centre;
}
