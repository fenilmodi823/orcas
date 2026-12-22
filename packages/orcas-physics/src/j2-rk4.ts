import type { EciVec3 } from 'satellite.js';
import { WGS84_A_KM } from './coordinates.js';
import { GM_EARTH } from './lagrange.js';

const J2_EARTH = 1.08262668e-3;
const RK4_STEP_S = 10;

export interface Rk4Scratch {
  readonly tmp: Float64Array;
  readonly k1: Float64Array;
  readonly k2: Float64Array;
  readonly k3: Float64Array;
  readonly k4: Float64Array;
}

export function createRk4Scratch(): Rk4Scratch {
  return {
    tmp: new Float64Array(6),
    k1: new Float64Array(6),
    k2: new Float64Array(6),
    k3: new Float64Array(6),
    k4: new Float64Array(6),
  };
}

function derivJ2(s: Float64Array, out: Float64Array): void {
  const x = s[0]!;
  const y = s[1]!;
  const z = s[2]!;
  const r2 = x * x + y * y + z * z;
  const r = Math.sqrt(r2);
  const muR3 = -GM_EARTH / (r2 * r);
  const z2R2 = (z * z) / r2;
  const j2f = 1.5 * J2_EARTH * ((WGS84_A_KM * WGS84_A_KM) / r2);
  const xyScale = 1 + j2f * (1 - 5 * z2R2);
  const zScale = 1 + j2f * (3 - 5 * z2R2);
  out[0] = s[3]!;
  out[1] = s[4]!;
  out[2] = s[5]!;
  out[3] = muR3 * x * xyScale;
  out[4] = muR3 * y * xyScale;
  out[5] = muR3 * z * zScale;
}

/** Single 4th-order Runge-Kutta step under Earth two-body + J2 gravity (km, km/s). */
export function rk4StepJ2(s: Float64Array, dt: number, w: Rk4Scratch): void {
  const { tmp, k1, k2, k3, k4 } = w;
  derivJ2(s, k1);
  for (let i = 0; i < 6; i++) tmp[i] = s[i]! + 0.5 * dt * k1[i]!;
  derivJ2(tmp, k2);
  for (let i = 0; i < 6; i++) tmp[i] = s[i]! + 0.5 * dt * k2[i]!;
  derivJ2(tmp, k3);
  for (let i = 0; i < 6; i++) tmp[i] = s[i]! + dt * k3[i]!;
  derivJ2(tmp, k4);
  const h6 = dt / 6;
  for (let i = 0; i < 6; i++) s[i] = s[i]! + h6 * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
}

/** Advance a 6-element TEME state `[x, y, z, vx, vy, vz]` by `dtTotal` seconds. */
export function advanceJ2(s: Float64Array, dtTotal: number, w: Rk4Scratch): void {
  if (dtTotal <= 0) return;
  const steps = Math.max(1, Math.ceil(dtTotal / RK4_STEP_S));
  const h = dtTotal / steps;
  for (let i = 0; i < steps; i++) rk4StepJ2(s, h, w);
}

/** Convert an RTN impulse `(dvR, dvT, dvN)` in m/s to a TEME velocity delta in km/s. */
export function rtnDeltaVKmS(
  r: EciVec3<number>,
  v: EciVec3<number>,
  dvRadialMS: number,
  dvTransverseMS: number,
  dvNormalMS: number,
): [number, number, number] {
  const rLen = Math.hypot(r.x, r.y, r.z);
  const rx = r.x / rLen;
  const ry = r.y / rLen;
  const rz = r.z / rLen;

  const hx = r.y * v.z - r.z * v.y;
  const hy = r.z * v.x - r.x * v.z;
  const hz = r.x * v.y - r.y * v.x;
  const hLen = Math.hypot(hx, hy, hz);
  const nx = hx / hLen;
  const ny = hy / hLen;
  const nz = hz / hLen;

  const tx = ny * rz - nz * ry;
  const ty = nz * rx - nx * rz;
  const tz = nx * ry - ny * rx;

  const dr = dvRadialMS / 1000;
  const dt = dvTransverseMS / 1000;
  const dn = dvNormalMS / 1000;
  return [dr * rx + dt * tx + dn * nx, dr * ry + dt * ty + dn * ny, dr * rz + dt * tz + dn * nz];
}
