import type { EciVec3 } from 'satellite.js';
import { WGS84_A_KM } from './coordinates.js';

const FOOTPRINT_LIFT_KM = 4;

/**
 * Write a satellite's instantaneous geometric horizon circle on Earth into
 * `out` (`(samples + 1) * 3` floats, km, J2000). Zero allocation per frame.
 */
export function writeHorizonFootprintJ2000Km(
  satJ2000Km: EciVec3<number>,
  samples: number,
  out: Float32Array,
): boolean {
  const r = Math.hypot(satJ2000Km.x, satJ2000Km.y, satJ2000Km.z);
  const re = WGS84_A_KM + FOOTPRINT_LIFT_KM;
  if (!(r > re) || samples < 8 || out.length < (samples + 1) * 3) return false;

  const ux = satJ2000Km.x / r;
  const uy = satJ2000Km.y / r;
  const uz = satJ2000Km.z / r;
  const cosTheta = WGS84_A_KM / r;
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));

  const seedX = Math.abs(uz) < 0.9 ? 0 : 1;
  const seedY = 0;
  const seedZ = Math.abs(uz) < 0.9 ? 1 : 0;
  let ex = seedY * uz - seedZ * uy;
  let ey = seedZ * ux - seedX * uz;
  let ez = seedX * uy - seedY * ux;
  const eLen = Math.hypot(ex, ey, ez);
  ex /= eLen;
  ey /= eLen;
  ez /= eLen;
  const fx = uy * ez - uz * ey;
  const fy = uz * ex - ux * ez;
  const fz = ux * ey - uy * ex;

  for (let i = 0; i <= samples; i++) {
    const a = (2 * Math.PI * i) / samples;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    out[i * 3] = re * (cosTheta * ux + sinTheta * (ca * ex + sa * fx));
    out[i * 3 + 1] = re * (cosTheta * uy + sinTheta * (ca * ey + sa * fy));
    out[i * 3 + 2] = re * (cosTheta * uz + sinTheta * (ca * ez + sa * fz));
  }
  return true;
}
