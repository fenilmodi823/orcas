// frontend/src/renderer/solar/spacecraft-path.ts
import type { HorizonsIndex, Span } from '../../data/horizons-index.js';
import { etSecondsFromUtcMs } from '../../data/planet-ephemeris.js';
import { osculatingPeriodS } from './moon-trails.js';
import { SEGMENT_FLOWN, SEGMENT_HIDDEN, SEGMENT_PREDICTED, centreGmKm3S2 } from './spacecraft-trail.js';
import {
  buildAdaptiveTimes,
  centreSpanAt,
  isPositionDiscontinuity,
  isSegmentJumpHidden,
  spacecraftBoundPeriodS,
} from './spacecraft-sampling.js';

/** Points in a selected spacecraft's full hyperbolic mission path. */
export const MISSION_PATH_MAX_POINTS = 8192;
/** Curvature-adaptive points for a windowed bound path (−1 orbit to +1 orbit ≈ 1.4°/segment). */
export const WINDOWED_PATH_POINTS = 513;
/** Half-window cap (45 d) for planet/moon-centred hyperbolic flyby approaches (e.g. Europa Clipper Earth flyby, Juno arrival). */
const FLYBY_HALF_WINDOW_S = 45 * 86400;
/** Fewer samples than this per osculating orbit and the segments are chords, not the orbit: hidden. */
export const MIN_SAMPLES_PER_ORBIT = 16;

const _s = new Float64Array(6);
const _winTimes = new Float64Array(WINDOWED_PATH_POINTS);

/**
 * How long the path takes to curve through a full turn at this state (ICRF km, km/s about a centre of μ km³/s²), s:
 * the osculating period on an ellipse; on a hyperbola, 2π over the velocity's turning rate μh/(r³v²), which is long on
 * a near-straight approach and short at a flyby's closest point.
 */
function curveTimeS(s: Float64Array, gm: number): number {
  const [x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0] = s;
  const r = Math.hypot(x, y, z);
  const v2 = vx * vx + vy * vy + vz * vz;
  if (v2 / 2 - gm / r < 0) return osculatingPeriodS(s, gm);
  const h = Math.hypot(y * vz - z * vy, z * vx - x * vz, x * vy - y * vx);
  return (2 * Math.PI * r * r * r * v2) / (gm * h);
}

/** Clip `spans` to `[lo, hi]`, dropping empty intervals. */
function clipSpans(spans: readonly Span[], lo: number, hi: number): Span[] {
  const out: Span[] = [];
  for (let i = 0; i < spans.length; i++) {
    const a = Math.max(spans[i]![0], lo);
    const b = Math.min(spans[i]![1], hi);
    if (b > a) out.push([a, b]);
  }
  return out;
}

/**
 * The selected spacecraft's trajectory in the frame it is in now: points in ICRF km relative to `centre` (NAIF id),
 * 3 per point in time order, and one kind per segment.
 *
 * When `epochMs` is given and the spacecraft is on a bound orbit in `centre` (e.g. Parker Solar Probe, OSIRIS-REx,
 * Psyche, Europa Clipper, Lucy, JWST, Juno in orbit, LRO), windows the trajectory to `−1 T .. +1 T` (one orbit
 * behind + one orbit ahead) sampled curvature-adaptively (`WINDOWED_PATH_POINTS`), avoiding multi-year overlapping
 * spaghetti and faceted perihelia. Escaping hyperbolic craft (Voyager 1/2, Pioneer 10/11, New Horizons, flyby
 * approaches) keep their full mission span (`halfWindowOut[0] = 0`). Genuine position teleports and narrow jumps
 * (≤ 3 d) hide only the broken segment instead of 256-day cruise chunks.
 */
export function writeMissionPath(
  index: HorizonsIndex,
  naifId: number,
  centre: number,
  flownUntilUtcMs: number,
  jumps: readonly Span[],
  outKm: Float64Array,
  kinds: Uint8Array,
  epochMs?: number,
  halfWindowOut?: Float64Array,
): number {
  const rawSpans = index.spans(naifId);
  if (rawSpans.length === 0) return 0;

  let spans: readonly Span[] = rawSpans;
  let adaptive = false;
  let budget = MISSION_PATH_MAX_POINTS;
  let halfWindowS = 0;

  if (epochMs !== undefined) {
    const etNow = etSecondsFromUtcMs(epochMs);
    const boundS = index.stateInto(naifId, etNow, _s) === centre ? spacecraftBoundPeriodS(_s, centre) : null;
    if (boundS !== null) {
      const clipped = clipSpans(rawSpans, etNow - boundS, etNow + boundS);
      if (clipped.length > 0) {
        spans = clipped;
        adaptive = true;
        budget = WINDOWED_PATH_POINTS;
        halfWindowS = boundS;
      }
    } else if (centre !== 0) {
      const encounter = centreSpanAt(index, naifId, centre, etNow);
      if (encounter) {
        const clipped = clipSpans([encounter], etNow - FLYBY_HALF_WINDOW_S, etNow + FLYBY_HALF_WINDOW_S);
        if (clipped.length > 0) {
          spans = clipped;
          adaptive = true;
          budget = WINDOWED_PATH_POINTS;
          halfWindowS = encounter[1] - encounter[0] > 2 * FLYBY_HALF_WINDOW_S ? FLYBY_HALF_WINDOW_S : 0;
        }
      }
    }
  }
  if (halfWindowOut) halfWindowOut[0] = halfWindowS;

  const total = spans.reduce((sum, [a, b]) => sum + (b - a), 0);
  const flownUntilEtS = etSecondsFromUtcMs(flownUntilUtcMs);
  const gm = centreGmKm3S2(centre);
  const counts = spans.map(([a, b]) => Math.max(2, Math.round((budget * (b - a)) / (total || 1))));
  // Take any overshoot from the largest spans, one point at a time, so every span keeps at least 2.
  for (let excess = counts.reduce((x, y) => x + y, 0) - budget; excess > 0; excess--) {
    let big = 0;
    for (let i = 1; i < counts.length; i++) if (counts[i]! > counts[big]!) big = i;
    if (counts[big]! <= 2) break;
    counts[big]!--;
  }
  let k = 0;
  let firstValid = -1;
  let prevEtS = NaN;
  let prevOk = false;
  let px = 0, py = 0, pz = 0, pvx = 0, pvy = 0, pvz = 0;
  spans.forEach(([a, b], s) => {
    const n = counts[s]!;
    const stepS = (b - a) / (n - 1);
    if (adaptive) buildAdaptiveTimes(index, naifId, centre, a, b, n, _winTimes);
    for (let j = 0; j < n; j++, k++) {
      const etS = adaptive ? _winTimes[j]! : a + ((b - a) * j) / (n - 1);
      const valid = index.stateInto(naifId, etS, _s) === centre;
      const dtS = j > 0 ? etS - prevEtS : stepS;
      const ok = valid && (gm === null || adaptive || dtS * MIN_SAMPLES_PER_ORBIT <= curveTimeS(_s, gm));
      const x = _s[0] ?? NaN, y = _s[1] ?? NaN, z = _s[2] ?? NaN;
      const vx = _s[3] ?? 0, vy = _s[4] ?? 0, vz = _s[5] ?? 0;
      if (valid) {
        if (firstValid < 0) firstValid = k;
        outKm[k * 3] = x;
        outKm[k * 3 + 1] = y;
        outKm[k * 3 + 2] = z;
      } else if (firstValid >= 0) {
        outKm.copyWithin(k * 3, (k - 1) * 3, k * 3);
      }
      if (k > 0) {
        const discontinuous = ok && prevOk && isPositionDiscontinuity(px, py, pz, pvx, pvy, pvz, x, y, z, vx, vy, vz, etS - prevEtS);
        const hidden = !ok || !prevOk || (j === 0 && s > 0) || isSegmentJumpHidden(prevEtS, etS, jumps, discontinuous);
        kinds[k - 1] = hidden ? SEGMENT_HIDDEN : etS > flownUntilEtS ? SEGMENT_PREDICTED : SEGMENT_FLOWN;
      }
      prevEtS = etS;
      prevOk = ok;
      if (ok) {
        px = x; py = y; pz = z; pvx = vx; pvy = vy; pvz = vz;
      }
    }
  });
  if (firstValid < 0) return 0;
  for (let i = 0; i < firstValid; i++) outKm.copyWithin(i * 3, firstValid * 3, firstValid * 3 + 3);
  return k;
}
