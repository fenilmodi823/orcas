import type { SatRec } from 'satellite.js';
import { applyMat3, temeToJ2000Matrix } from './frames.js';
import { advanceJ2, createRk4Scratch, rk4StepJ2, rtnDeltaVKmS } from './j2-rk4.js';
import { propagate } from './propagate.js';

const TCA_HALF_WINDOW_S = 90;
const ARC_SAMPLES = 96;
const INV_PHI = (Math.sqrt(5) - 1) / 2;

export const SOCRATES_ASPECT_RATIO = 3.0;
export const DEFAULT_HBR_KM = 0.02;
export const NASA_PC_THRESHOLD = 1e-4;

export interface ManeuverBurn {
  /** Burn lead time before nominal TCA, seconds (> 0). */
  readonly leadTimeS: number;
  /** Radial impulse (+away from Earth centre), m/s. */
  readonly dvRadialMS: number;
  /** Transverse / along-track impulse (+prograde), m/s. */
  readonly dvTransverseMS: number;
  /** Normal / cross-track impulse (+orbit angular momentum), m/s. */
  readonly dvNormalMS: number;
}

export interface AlfanoMaxPc {
  readonly value: number;
  readonly isContact: boolean;
}

export interface ManeuverResult {
  readonly tcaMs: number;
  readonly tcaShiftS: number;
  readonly missDistanceKm: number;
  readonly relativeSpeedKmS: number;
  readonly maxPc: number;
  readonly isContact: boolean;
  readonly nominalTcaMs: number;
  readonly nominalMissKm: number;
  readonly nominalMaxPc: number;
  readonly nominalIsContact: boolean;
  readonly burnEpochMs: number;
  /** Post-burn deflected trajectory in J2000 km (`n * 3` floats). */
  readonly deflectedArcJ2000Km: Float32Array;
}

/**
 * Alfano (2005) maximum 2D probability of collision upper bound over
 * covariance ellipses of `aspectRatio` (CelesTrak SOCRATES 3:1 default).
 * Matches `backend/app/domain/maximum_pc.py` closed-form + contact branches.
 */
export function alfanoMaxPc(
  missDistanceKm: number,
  hardBodyRadiusKm = DEFAULT_HBR_KM,
  aspectRatio = SOCRATES_ASPECT_RATIO,
): AlfanoMaxPc {
  if (!(missDistanceKm > hardBodyRadiusKm)) return { value: 1.0, isContact: true };
  const raw = (aspectRatio * hardBodyRadiusKm * hardBodyRadiusKm) / (Math.E * missDistanceKm * missDistanceKm);
  return { value: Math.min(1.0, raw), isContact: false };
}

function refineMinimum(loS: number, hiS: number, evalDist: (relS: number) => number): number {
  let lo = loS;
  let hi = hiS;
  let x1 = hi - INV_PHI * (hi - lo);
  let x2 = lo + INV_PHI * (hi - lo);
  let f1 = evalDist(x1);
  let f2 = evalDist(x2);
  for (let i = 0; i < 24 && hi - lo > 0.005; i++) {
    if (f1 < f2) {
      hi = x2; x2 = x1; f2 = f1;
      x1 = hi - INV_PHI * (hi - lo);
      f1 = evalDist(x1);
    } else {
      lo = x1; x1 = x2; f1 = f2;
      x2 = lo + INV_PHI * (hi - lo);
      f2 = evalDist(x2);
    }
  }
  return 0.5 * (lo + hi);
}

/**
 * Simulate an impulsive collision-avoidance burn on `primary` against `secondary`
 * around `nominalTcaMs` using a J2-perturbed RK4 differential offset anchored
 * to SGP4 (`r_deflected(t) = r_SGP4(t) + r_RK4(v0 + dv, t) - r_RK4(v0, t)`).
 * Guarantees exact 0.000 m divergence when `dv = (0, 0, 0)`.
 */
export function simulateAvoidanceManeuver(
  primary: SatRec,
  secondary: SatRec,
  primaryNorad: string,
  secondaryNorad: string,
  nominalTcaMs: number,
  burn: ManeuverBurn,
  hardBodyRadiusKm = DEFAULT_HBR_KM,
): ManeuverResult {
  const leadS = Math.max(10, burn.leadTimeS);
  const burnEpochMs = nominalTcaMs - leadS * 1000;
  const burnState = propagate(primary, new Date(burnEpochMs), primaryNorad);
  const [dvx, dvy, dvz] = rtnDeltaVKmS(
    burnState.positionEciKm,
    burnState.velocityEciKmS,
    burn.dvRadialMS,
    burn.dvTransverseMS,
    burn.dvNormalMS,
  );

  const unburned = new Float64Array([
    burnState.positionEciKm.x, burnState.positionEciKm.y, burnState.positionEciKm.z,
    burnState.velocityEciKmS.x, burnState.velocityEciKmS.y, burnState.velocityEciKmS.z,
  ]);
  const burned = new Float64Array([
    unburned[0]!, unburned[1]!, unburned[2]!,
    unburned[3]! + dvx, unburned[4]! + dvy, unburned[5]! + dvz,
  ]);
  const w = createRk4Scratch();

  // Sample deflected arc from burn epoch through nominalTcaMs + 60 s in J2000 km.
  const arc = new Float32Array(ARC_SAMPLES * 3);
  const arcU = new Float64Array(unburned);
  const arcB = new Float64Array(burned);
  const arcDt = (leadS + 60) / (ARC_SAMPLES - 1);
  for (let i = 0; i < ARC_SAMPLES; i++) {
    if (i > 0) {
      advanceJ2(arcU, arcDt, w);
      advanceJ2(arcB, arcDt, w);
    }
    const at = new Date(burnEpochMs + i * arcDt * 1000);
    const sgp = propagate(primary, at, primaryNorad).positionEciKm;
    const j2000 = applyMat3(temeToJ2000Matrix(at), {
      x: sgp.x + (arcB[0]! - arcU[0]!),
      y: sgp.y + (arcB[1]! - arcU[1]!),
      z: sgp.z + (arcB[2]! - arcU[2]!),
    });
    arc[i * 3] = j2000.x;
    arc[i * 3 + 1] = j2000.y;
    arc[i * 3 + 2] = j2000.z;
  }

  // Advance integrators to [-90 s, +90 s] around nominal TCA, stepping at 1 s.
  const winStartRelS = Math.max(-leadS, -TCA_HALF_WINDOW_S);
  const winEndRelS = TCA_HALF_WINDOW_S;
  advanceJ2(unburned, leadS + winStartRelS, w);
  advanceJ2(burned, leadS + winStartRelS, w);

  const nWin = Math.floor(winEndRelS - winStartRelS) + 1;
  const dPos = new Float64Array(nWin * 3);
  const dVel = new Float64Array(nWin * 3);
  let bestDeflIdx = 0;
  let bestDeflDist = Number.POSITIVE_INFINITY;
  let bestNomIdx = 0;
  let bestNomDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < nWin; i++) {
    if (i > 0) {
      rk4StepJ2(unburned, 1, w);
      rk4StepJ2(burned, 1, w);
    }
    const dx = burned[0]! - unburned[0]!;
    const dy = burned[1]! - unburned[1]!;
    const dz = burned[2]! - unburned[2]!;
    dPos[i * 3] = dx; dPos[i * 3 + 1] = dy; dPos[i * 3 + 2] = dz;
    dVel[i * 3] = burned[3]! - unburned[3]!;
    dVel[i * 3 + 1] = burned[4]! - unburned[4]!;
    dVel[i * 3 + 2] = burned[5]! - unburned[5]!;

    const at = new Date(nominalTcaMs + (winStartRelS + i) * 1000);
    const p1 = propagate(primary, at, primaryNorad).positionEciKm;
    const p2 = propagate(secondary, at, secondaryNorad).positionEciKm;
    const nomD = Math.hypot(p1.x - p2.x, p1.y - p2.y, p1.z - p2.z);
    const defD = Math.hypot(p1.x + dx - p2.x, p1.y + dy - p2.y, p1.z + dz - p2.z);
    if (nomD < bestNomDist) { bestNomDist = nomD; bestNomIdx = i; }
    if (defD < bestDeflDist) { bestDeflDist = defD; bestDeflIdx = i; }
  }

  const interp = (relS: number, buf: Float64Array): [number, number, number] => {
    const f = Math.max(0, Math.min(nWin - 1, relS - winStartRelS));
    const i0 = Math.floor(f);
    const i1 = Math.min(nWin - 1, i0 + 1);
    const a = f - i0;
    return [
      buf[i0 * 3]! * (1 - a) + buf[i1 * 3]! * a,
      buf[i0 * 3 + 1]! * (1 - a) + buf[i1 * 3 + 1]! * a,
      buf[i0 * 3 + 2]! * (1 - a) + buf[i1 * 3 + 2]! * a,
    ];
  };

  const evalPair = (relS: number, withBurn: boolean) => {
    const at = new Date(nominalTcaMs + relS * 1000);
    const s1 = propagate(primary, at, primaryNorad);
    const s2 = propagate(secondary, at, secondaryNorad);
    const [dx, dy, dz] = withBurn ? interp(relS, dPos) : [0, 0, 0];
    const [dvxS, dvyS, dvzS] = withBurn ? interp(relS, dVel) : [0, 0, 0];
    return {
      dist: Math.hypot(s1.positionEciKm.x + dx - s2.positionEciKm.x, s1.positionEciKm.y + dy - s2.positionEciKm.y, s1.positionEciKm.z + dz - s2.positionEciKm.z),
      vRel: Math.hypot(s1.velocityEciKmS.x + dvxS - s2.velocityEciKmS.x, s1.velocityEciKmS.y + dvyS - s2.velocityEciKmS.y, s1.velocityEciKmS.z + dvzS - s2.velocityEciKmS.z),
    };
  };

  const nomRelS = refineMinimum(
    Math.max(winStartRelS, winStartRelS + bestNomIdx - 2),
    Math.min(winEndRelS, winStartRelS + bestNomIdx + 2),
    (s) => evalPair(s, false).dist,
  );
  const defRelS = refineMinimum(
    Math.max(winStartRelS, winStartRelS + bestDeflIdx - 2),
    Math.min(winEndRelS, winStartRelS + bestDeflIdx + 2),
    (s) => evalPair(s, true).dist,
  );

  const nom = evalPair(nomRelS, false);
  const def = evalPair(defRelS, true);
  const nomPc = alfanoMaxPc(nom.dist, hardBodyRadiusKm);
  const defPc = alfanoMaxPc(def.dist, hardBodyRadiusKm);

  return {
    tcaMs: nominalTcaMs + defRelS * 1000,
    tcaShiftS: defRelS - nomRelS,
    missDistanceKm: def.dist,
    relativeSpeedKmS: def.vRel,
    maxPc: defPc.value,
    isContact: defPc.isContact,
    nominalTcaMs: nominalTcaMs + nomRelS * 1000,
    nominalMissKm: nom.dist,
    nominalMaxPc: nomPc.value,
    nominalIsContact: nomPc.isContact,
    burnEpochMs,
    deflectedArcJ2000Km: arc,
  };
}
