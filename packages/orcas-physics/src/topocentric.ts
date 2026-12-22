import type { EciVec3, SatRec } from 'satellite.js';
import { gmstRad, WGS84_A_KM } from './coordinates.js';
import { sunlitFraction } from './eclipse.js';
import { applyMat3, temeToJ2000Matrix } from './frames.js';
import { propagate } from './propagate.js';
import { sunPositionJ2000Km } from './sun.js';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const INV_PHI = (Math.sqrt(5) - 1) / 2;
const FOOTPRINT_LIFT_KM = 4;

export interface ObserverSite {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly altitudeKm?: number;
}

export interface TopocentricLook {
  /** Clockwise from true North, [0, 360) deg. */
  readonly azimuthDeg: number;
  /** Geometric unrefracted elevation above local horizon, [-90, 90] deg. */
  readonly elevationDeg: number;
  /** Observer-to-satellite slant range, km. */
  readonly slantRangeKm: number;
}

export type PassVisibility = 'optical' | 'daylight' | 'eclipsed';

export interface PredictedPass {
  readonly aosMs: number;
  readonly maxElMs: number;
  readonly losMs: number;
  readonly maxElevationDeg: number;
  readonly aosAzimuthDeg: number;
  readonly losAzimuthDeg: number;
  readonly maxSlantRangeKm: number;
  readonly visibility: PassVisibility;
}

/** WGS-84 geodetic coordinates to Earth-fixed ECEF position. Input deg/km, output km. */
export function geodeticToEcefKm(obs: ObserverSite): EciVec3<number> {
  const lat = obs.latitudeDeg * DEG_TO_RAD;
  const lon = obs.longitudeDeg * DEG_TO_RAD;
  const alt = obs.altitudeKm ?? 0;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const n = WGS84_A_KM / Math.sqrt(1 - E2 * sinLat * sinLat);
  return {
    x: (n + alt) * cosLat * Math.cos(lon),
    y: (n + alt) * cosLat * Math.sin(lon),
    z: (n * (1 - E2) + alt) * sinLat,
  };
}

/** Rotate an Earth-fixed ECEF vector into TEME by +GMST about +Z. Input km/rad, output km. */
export function ecefToTemeKm(ecefKm: EciVec3<number>, gmst: number): EciVec3<number> {
  const c = Math.cos(gmst);
  const s = Math.sin(gmst);
  return {
    x: c * ecefKm.x - s * ecefKm.y,
    y: s * ecefKm.x + c * ecefKm.y,
    z: ecefKm.z,
  };
}

/** Observer geodetic position in J2000 scene coordinates at UTC `at`. Output km, J2000. */
export function observerPositionJ2000Km(obs: ObserverSite, at: Date): EciVec3<number> {
  const teme = ecefToTemeKm(geodeticToEcefKm(obs), gmstRad(at));
  return applyMat3(temeToJ2000Matrix(at), teme);
}

/**
 * Topocentric Azimuth, Elevation, and Slant Range (Vallado 4th ed. Algorithm 51,
 * SEZ frame) for a target in TEME km and observer at `obs` given `gmst` (rad).
 */
export function topocentricAerDeg(satTemeKm: EciVec3<number>, obs: ObserverSite, gmst: number): TopocentricLook {
  const obsTeme = ecefToTemeKm(geodeticToEcefKm(obs), gmst);
  const rx = satTemeKm.x - obsTeme.x;
  const ry = satTemeKm.y - obsTeme.y;
  const rz = satTemeKm.z - obsTeme.z;
  const range = Math.hypot(rx, ry, rz);
  if (range < 1e-9) return { azimuthDeg: 0, elevationDeg: 90, slantRangeKm: 0 };

  const lat = obs.latitudeDeg * DEG_TO_RAD;
  const lst = obs.longitudeDeg * DEG_TO_RAD + gmst;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLst = Math.sin(lst);
  const cosLst = Math.cos(lst);

  const south = sinLat * cosLst * rx + sinLat * sinLst * ry - cosLat * rz;
  const east = -sinLst * rx + cosLst * ry;
  const zenith = cosLat * cosLst * rx + cosLat * sinLst * ry + sinLat * rz;

  const elevationDeg = Math.asin(Math.max(-1, Math.min(1, zenith / range))) * RAD_TO_DEG;
  const azRad = Math.atan2(east, -south);
  const azimuthDeg = ((azRad * RAD_TO_DEG) % 360 + 360) % 360;
  return { azimuthDeg, elevationDeg, slantRangeKm: range };
}

function lookAt(satrec: SatRec, noradId: string, obs: ObserverSite, ms: number): TopocentricLook | null {
  try {
    const at = new Date(ms);
    const state = propagate(satrec, at, noradId);
    return topocentricAerDeg(state.positionEciKm, obs, gmstRad(at));
  } catch {
    return null;
  }
}

function bisectCrossing(
  satrec: SatRec,
  noradId: string,
  obs: ObserverSite,
  tBelow: number,
  tAbove: number,
  minEl: number,
): number {
  let lo = tBelow;
  let hi = tAbove;
  for (let i = 0; i < 16 && Math.abs(hi - lo) > 500; i++) {
    const mid = 0.5 * (lo + hi);
    const el = lookAt(satrec, noradId, obs, mid)?.elevationDeg ?? -90;
    if (el >= minEl) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

function refinePeak(satrec: SatRec, noradId: string, obs: ObserverSite, loMs: number, hiMs: number): { ms: number; look: TopocentricLook } {
  let lo = loMs;
  let hi = hiMs;
  let x1 = hi - INV_PHI * (hi - lo);
  let x2 = lo + INV_PHI * (hi - lo);
  let f1 = lookAt(satrec, noradId, obs, x1)?.elevationDeg ?? -90;
  let f2 = lookAt(satrec, noradId, obs, x2)?.elevationDeg ?? -90;
  for (let i = 0; i < 24 && hi - lo > 500; i++) {
    if (f1 > f2) {
      hi = x2;
      x2 = x1;
      f2 = f1;
      x1 = hi - INV_PHI * (hi - lo);
      f1 = lookAt(satrec, noradId, obs, x1)?.elevationDeg ?? -90;
    } else {
      lo = x1;
      x1 = x2;
      f1 = f2;
      x2 = lo + INV_PHI * (hi - lo);
      f2 = lookAt(satrec, noradId, obs, x2)?.elevationDeg ?? -90;
    }
  }
  const ms = 0.5 * (lo + hi);
  const look = lookAt(satrec, noradId, obs, ms) ?? { azimuthDeg: 0, elevationDeg: 0, slantRangeKm: 0 };
  return { ms, look };
}

function classifyPassVisibility(satrec: SatRec, noradId: string, obs: ObserverSite, maxElMs: number): PassVisibility {
  const at = new Date(maxElMs);
  const sunJ2000 = sunPositionJ2000Km(at);
  const obsJ2000 = observerPositionJ2000Km(obs, at);
  const oNorm = Math.hypot(obsJ2000.x, obsJ2000.y, obsJ2000.z);
  const sNorm = Math.hypot(sunJ2000.x, sunJ2000.y, sunJ2000.z);
  const sinSunEl = (obsJ2000.x * sunJ2000.x + obsJ2000.y * sunJ2000.y + obsJ2000.z * sunJ2000.z) / (oNorm * sNorm);
  const sunElDeg = Math.asin(Math.max(-1, Math.min(1, sinSunEl))) * RAD_TO_DEG;
  if (sunElDeg >= -6) return 'daylight';
  try {
    const satTeme = propagate(satrec, at, noradId).positionEciKm;
    const satJ2000 = applyMat3(temeToJ2000Matrix(at), satTeme);
    return sunlitFraction(satJ2000, sunJ2000) > 0.05 ? 'optical' : 'eclipsed';
  } catch {
    return 'eclipsed';
  }
}

/**
 * Predict upcoming satellite passes over `obs` starting at `startMs` over
 * `durationMs` (default 24 h) with geometric elevation >= `minElevationDeg`.
 */
export function predictPasses(
  satrec: SatRec,
  noradId: string,
  obs: ObserverSite,
  startMs: number,
  durationMs = 86_400_000,
  minElevationDeg = 10,
  maxPasses = 5,
): PredictedPass[] {
  const stepMs = 20_000;
  const endMs = startMs + durationMs;
  const passes: PredictedPass[] = [];
  let inPass = false;
  let aosMs = startMs;
  let peakMs = startMs;
  let peakEl = -90;
  let prevMs = startMs;

  for (let t = startMs; t <= endMs && passes.length < maxPasses; t += stepMs) {
    const look = lookAt(satrec, noradId, obs, t);
    const above = look !== null && look.elevationDeg >= minElevationDeg;
    if (above && !inPass) {
      inPass = true;
      aosMs = t === startMs ? startMs : bisectCrossing(satrec, noradId, obs, prevMs, t, minElevationDeg);
      peakMs = t;
      peakEl = look.elevationDeg;
    } else if (above && inPass) {
      if (look.elevationDeg > peakEl) {
        peakEl = look.elevationDeg;
        peakMs = t;
      }
    } else if (!above && inPass) {
      const losMs = bisectCrossing(satrec, noradId, obs, t, prevMs, minElevationDeg);
      const { ms: maxElMs, look: maxLook } = refinePeak(satrec, noradId, obs, Math.max(aosMs, peakMs - stepMs), Math.min(losMs, peakMs + stepMs));
      const aosLook = lookAt(satrec, noradId, obs, aosMs);
      const losLook = lookAt(satrec, noradId, obs, losMs);
      passes.push({
        aosMs,
        maxElMs,
        losMs,
        maxElevationDeg: maxLook.elevationDeg,
        aosAzimuthDeg: aosLook?.azimuthDeg ?? 0,
        losAzimuthDeg: losLook?.azimuthDeg ?? 0,
        maxSlantRangeKm: maxLook.slantRangeKm,
        visibility: classifyPassVisibility(satrec, noradId, obs, maxElMs),
      });
      inPass = false;
    }
    prevMs = t;
  }
  return passes;
}

/**
 * Write a satellite's instantaneous geometric horizon circle on Earth into
 * `out` (`(samples + 1) * 3` floats, km, J2000). Zero allocation per frame.
 */
export function writeHorizonFootprintJ2000Km(satJ2000Km: EciVec3<number>, samples: number, out: Float32Array): boolean {
  const r = Math.hypot(satJ2000Km.x, satJ2000Km.y, satJ2000Km.z);
  const re = WGS84_A_KM + FOOTPRINT_LIFT_KM;
  if (!(r > re) || samples < 8 || out.length < (samples + 1) * 3) return false;

  const ux = satJ2000Km.x / r;
  const uy = satJ2000Km.y / r;
  const uz = satJ2000Km.z / r;
  const cosTheta = WGS84_A_KM / r;
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));

  // Orthonormal tangent basis perpendicular to u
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
