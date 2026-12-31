import { alfanoMaxPc, DEFAULT_HBR_KM, SOCRATES_ASPECT_RATIO } from './maneuver.js';

const RAD_TO_DEG = 180 / Math.PI;

export interface Vec3Km {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BPlaneEncounter {
  readonly miss3dKm: number;
  readonly missPlanarKm: number;
  readonly xiKm: number;
  readonly zetaKm: number;
  readonly relativeSpeedKmS: number;
  readonly closingAngleDeg: number;
  readonly hbrKm: number;
  readonly sigmaMajorKm: number;
  readonly sigmaMinorKm: number;
  readonly ellipseAngleDeg: number;
  readonly maxPc: number;
  readonly isContact: boolean;
}

function dot(a: Vec3Km, b: Vec3Km): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Vec3Km, b: Vec3Km): Vec3Km {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function norm(v: Vec3Km): number {
  return Math.hypot(v.x, v.y, v.z);
}

function scale(v: Vec3Km, s: number): Vec3Km {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

/**
 * Analytical encounter B-plane projection perpendicular to relative velocity `dv = v1 - v2`,
 * paired with Alfano (2005) worst-case 1-sigma covariance semi-axes for `aspectRatio`.
 */
export function computeBPlaneEncounter(
  r1Km: Vec3Km,
  v1KmS: Vec3Km,
  r2Km: Vec3Km,
  v2KmS: Vec3Km,
  hbrKm = DEFAULT_HBR_KM,
  aspectRatio = SOCRATES_ASPECT_RATIO,
): BPlaneEncounter {
  const dr: Vec3Km = { x: r1Km.x - r2Km.x, y: r1Km.y - r2Km.y, z: r1Km.z - r2Km.z };
  const miss3dKm = norm(dr);

  const dv: Vec3Km = { x: v1KmS.x - v2KmS.x, y: v1KmS.y - v2KmS.y, z: v1KmS.z - v2KmS.z };
  const relativeSpeedKmS = norm(dv);

  const v1Mag = norm(v1KmS);
  const v2Mag = norm(v2KmS);
  const closingAngleDeg =
    v1Mag > 0 && v2Mag > 0
      ? Math.acos(Math.max(-1, Math.min(1, dot(v1KmS, v2KmS) / (v1Mag * v2Mag)))) * RAD_TO_DEG
      : 0;

  // B-plane unit normal along relative velocity (fallback +X for co-moving degeneracy).
  const u: Vec3Km = relativeSpeedKmS > 1e-9 ? scale(dv, 1 / relativeSpeedKmS) : { x: 1, y: 0, z: 0 };

  const h2 = cross(r2Km, v2KmS);
  const h2CrossU = cross(h2, u);
  const h2CrossUNorm = norm(h2CrossU);
  let zeta: Vec3Km;
  if (h2CrossUNorm >= 1e-9) {
    zeta = scale(h2CrossU, 1 / h2CrossUNorm);
  } else {
    const ref: Vec3Km = Math.abs(u.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
    const fallback = cross(ref, u);
    zeta = scale(fallback, 1 / norm(fallback));
  }
  const xi = cross(zeta, u);

  const drDotU = dot(dr, u);
  const b: Vec3Km = { x: dr.x - drDotU * u.x, y: dr.y - drDotU * u.y, z: dr.z - drDotU * u.z };
  const xiKm = dot(b, xi);
  const zetaKm = dot(b, zeta);
  const missPlanarKm = Math.hypot(xiKm, zetaKm);

  const effMiss = Math.max(missPlanarKm, 1e-6);
  const sigmaMajorKm = effMiss / Math.SQRT2;
  const sigmaMinorKm = sigmaMajorKm / Math.max(1, aspectRatio);
  const ellipseAngleDeg = Math.atan2(zetaKm, xiKm) * RAD_TO_DEG;

  const pc = alfanoMaxPc(missPlanarKm > 0 ? missPlanarKm : miss3dKm, hbrKm, aspectRatio);

  return {
    miss3dKm,
    missPlanarKm,
    xiKm,
    zetaKm,
    relativeSpeedKmS,
    closingAngleDeg,
    hbrKm,
    sigmaMajorKm,
    sigmaMinorKm,
    ellipseAngleDeg,
    maxPc: pc.value,
    isContact: pc.isContact,
  };
}
