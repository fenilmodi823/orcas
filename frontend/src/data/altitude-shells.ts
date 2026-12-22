import { GM_EARTH, WGS84_A_KM } from '@orcas/physics';
import { ObjType, OrbitClass, type ObjectMeta } from './catalog-types.js';

export const LEO_MIN_KM = 200;
export const LEO_MAX_KM = 2000;
export const LEO_STEP_KM = 50;
export const LEO_BIN_COUNT = (LEO_MAX_KM - LEO_MIN_KM) / LEO_STEP_KM;

export interface AltitudeBin {
  readonly minKm: number;
  readonly maxKm: number;
  readonly payloads: number;
  readonly debris: number;
  readonly rocketBodies: number;
  readonly other: number;
  readonly total: number;
}

export interface AltitudeShellSummary {
  readonly leoBins: readonly AltitudeBin[];
  readonly maxBinTotal: number;
  readonly peakBin: AltitudeBin | null;
  readonly regimes: {
    readonly leo: number;
    readonly meo: number;
    readonly geo: number;
    readonly heo: number;
  };
  readonly total: number;
}

/**
 * Mean orbital altitude above the WGS-84 equatorial radius from the two-body
 * semi-major axis of OMM mean motion. Output: km (or null if invalid).
 */
export function meanAltitudeKm(meanMotionRevDay: number): number | null {
  const n = (meanMotionRevDay * 2 * Math.PI) / 86_400;
  if (!(n > 0) || !Number.isFinite(n)) return null;
  return Math.cbrt(GM_EARTH / (n * n)) - WGS84_A_KM;
}

/**
 * Bin the live catalogue into 50 km LEO altitude shells (200–2,000 km) plus
 * regime totals. Runs once per snapshot (< 3 ms for 33k objects).
 */
export function computeAltitudeShells(objects: readonly ObjectMeta[]): AltitudeShellSummary {
  const payloads = new Uint32Array(LEO_BIN_COUNT);
  const debris = new Uint32Array(LEO_BIN_COUNT);
  const rocketBodies = new Uint32Array(LEO_BIN_COUNT);
  const other = new Uint32Array(LEO_BIN_COUNT);
  let leo = 0;
  let meo = 0;
  let geo = 0;
  let heo = 0;

  for (const obj of objects) {
    if (obj.orbitClass === OrbitClass.LEO) leo += 1;
    else if (obj.orbitClass === OrbitClass.MEO) meo += 1;
    else if (obj.orbitClass === OrbitClass.GEO) geo += 1;
    else if (obj.orbitClass === OrbitClass.HEO) heo += 1;

    const alt = meanAltitudeKm(obj.record.MEAN_MOTION);
    if (alt === null || alt < LEO_MIN_KM || alt >= LEO_MAX_KM) continue;
    const idx = Math.floor((alt - LEO_MIN_KM) / LEO_STEP_KM);
    if (idx < 0 || idx >= LEO_BIN_COUNT) continue;

    if (obj.type === ObjType.Payload) payloads[idx] += 1;
    else if (obj.type === ObjType.Debris) debris[idx] += 1;
    else if (obj.type === ObjType.RocketBody) rocketBodies[idx] += 1;
    else other[idx] += 1;
  }

  let maxBinTotal = 0;
  let peakBin: AltitudeBin | null = null;
  const leoBins: AltitudeBin[] = [];
  for (let i = 0; i < LEO_BIN_COUNT; i++) {
    const p = payloads[i] ?? 0;
    const d = debris[i] ?? 0;
    const r = rocketBodies[i] ?? 0;
    const o = other[i] ?? 0;
    const total = p + d + r + o;
    const bin: AltitudeBin = {
      minKm: LEO_MIN_KM + i * LEO_STEP_KM,
      maxKm: LEO_MIN_KM + (i + 1) * LEO_STEP_KM,
      payloads: p,
      debris: d,
      rocketBodies: r,
      other: o,
      total,
    };
    leoBins.push(bin);
    if (total > maxBinTotal) {
      maxBinTotal = total;
      peakBin = bin;
    }
  }

  return {
    leoBins,
    maxBinTotal,
    peakBin,
    regimes: { leo, meo, geo, heo },
    total: objects.length,
  };
}
