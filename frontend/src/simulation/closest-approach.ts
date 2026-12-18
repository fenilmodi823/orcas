export interface Approach {
  readonly etS: number;
  readonly distanceKm: number;
}

const INV_PHI = (Math.sqrt(5) - 1) / 2;
const REFINE_TOLERANCE_S = 1;

function inJump(etS: number, jumps: readonly (readonly [number, number])[]): boolean {
  for (const [a, b] of jumps) {
    if (etS >= a && etS <= b) return true;
  }
  return false;
}

function crossesJump(a: number, b: number, jumps: readonly (readonly [number, number])[]): boolean {
  for (const [ja, jb] of jumps) {
    if (a <= jb && b >= ja) return true;
  }
  return false;
}

/**
 * Minimum of `distanceAt` over [startEtS, endEtS], never across a jump.
 * Samples every `stepS`, finds the lowest strict interior minimum whose
 * neighbours both exist and do not cross a jump, then refines by golden-section
 * search to <= 1 s. Returns null if the minimum sits on an edge or no sample
 * has data.
 */
export function closestApproach(
  distanceAt: (etS: number) => number | null,
  startEtS: number,
  endEtS: number,
  stepS: number | ((etS: number) => number),
  jumps: readonly (readonly [number, number])[],
): Approach | null {
  if (!(endEtS > startEtS)) return null;
  if (typeof stepS === 'number' && !(stepS > 0)) return null;

  let bestT = NaN;
  let bestLo = NaN;
  let bestHi = NaN;
  let bestDist = Infinity;

  let count = 0;
  let t0 = 0;
  let d0: number | null = null;
  let t1 = 0;
  let d1: number | null = null;

  const pushSample = (t: number) => {
    const d = inJump(t, jumps) ? null : distanceAt(t);
    if (count >= 2 && d1 !== null && Number.isFinite(d1) && d0 !== null && d !== null && !crossesJump(t0, t, jumps)) {
      if (d1 <= d0 && d1 <= d && (d1 < d0 || d1 < d) && d1 < bestDist) {
        bestDist = d1;
        bestT = t1;
        bestLo = t0;
        bestHi = t;
      }
    }
    t0 = t1;
    d0 = d1;
    t1 = t;
    d1 = d;
    count++;
  };

  if (typeof stepS === 'number') {
    for (let k = 0; ; k++) {
      const t = startEtS + k * stepS;
      if (t >= endEtS) break;
      pushSample(t);
    }
  } else {
    let t = startEtS;
    while (t < endEtS) {
      pushSample(t);
      const dt = stepS(t);
      if (!(dt > 0) || !Number.isFinite(dt)) break;
      t += dt;
    }
  }
  if (count === 0 || t1 < endEtS - 1e-2) {
    pushSample(endEtS);
  }

  if (!Number.isFinite(bestDist)) return null;

  let lo = bestLo;
  let hi = bestHi;
  let x1 = hi - INV_PHI * (hi - lo);
  let x2 = lo + INV_PHI * (hi - lo);
  let f1 = distanceAt(x1);
  let f2 = distanceAt(x2);

  while (hi - lo > REFINE_TOLERANCE_S) {
    if (f1 === null || f2 === null || !Number.isFinite(f1) || !Number.isFinite(f2)) break;
    if (f1 < f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - INV_PHI * (hi - lo);
      f1 = distanceAt(x1);
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + INV_PHI * (hi - lo);
      f2 = distanceAt(x2);
    }
  }

  const mid = 0.5 * (lo + hi);
  const dMid = distanceAt(mid);
  if (dMid !== null && Number.isFinite(dMid) && dMid <= bestDist) {
    return { etS: mid, distanceKm: dMid };
  }
  return { etS: bestT, distanceKm: bestDist };
}
