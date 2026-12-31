import { Vector3 } from 'three';
import type { PlanetEphemeris } from '../../data/planet-ephemeris.js';
import { hasPosition, type FrameState } from '../../simulation/frame-state.js';
import type { EntityTarget } from '../../state/toolbox-store.js';
import { bodyById, bodyPositionKm } from '../solar/bodies.js';

export const SPEED_OF_LIGHT_KM_S = 299_792.458;
export const AU_KM = 149_597_870.7;

const VELOCITY_HALF_STEP_MS = 5_000;
const _vPrev = new Vector3();
const _vNext = new Vector3();

export function formatLightTime(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return '—';
  const s = distanceKm / SPEED_OF_LIGHT_KM_S;
  if (s < 1) return `${(s * 1000).toFixed(2)} ms`;
  if (s < 60) return `${s.toFixed(2)} s`;
  if (s < 3600) return `${(s / 60).toFixed(2)} min`;
  return `${(s / 3600).toFixed(2)} hr`;
}

export function formatDistanceKmAu(distanceKm: number): {
  readonly primary: string;
  readonly secondary: string | null;
} {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    return { primary: '—', secondary: null };
  }
  const primary =
    distanceKm < 100
      ? `${distanceKm.toFixed(2)} km`
      : `${Math.round(distanceKm).toLocaleString('en-US')} km`;
  if (distanceKm < 100_000) {
    return { primary, secondary: null };
  }
  const au = distanceKm / AU_KM;
  const secondary = au >= 1 ? `${au.toFixed(3)} AU` : `${au.toFixed(4)} AU`;
  return { primary, secondary };
}

export function resolveEntityPositionKm(
  target: EntityTarget,
  frame: FrameState,
  byNorad: Readonly<Record<string, number>>,
  ephemeris: PlanetEphemeris | null,
  out: Vector3,
): boolean {
  if (target.kind === 'norad') {
    const idx = byNorad[target.norad];
    if (idx === undefined || idx >= frame.count || !hasPosition(frame, idx)) return false;
    const x = frame.positions[idx * 3]!;
    const y = frame.positions[idx * 3 + 1]!;
    const z = frame.positions[idx * 3 + 2]!;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
    out.set(x, y, z);
    return true;
  }
  const body = bodyById(target.id);
  if (!body) return false;
  const pos = bodyPositionKm(body, frame.epochMs, ephemeris, out);
  return pos !== null && Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
}

export function resolveEntityVelocityKmS(
  target: EntityTarget,
  frame: FrameState,
  byNorad: Readonly<Record<string, number>>,
  ephemeris: PlanetEphemeris | null,
  out: Vector3,
): boolean {
  if (target.kind === 'norad') {
    const idx = byNorad[target.norad];
    if (idx === undefined || idx >= frame.count || !hasPosition(frame, idx)) return false;
    const vx = frame.velocities[idx * 3]!;
    const vy = frame.velocities[idx * 3 + 1]!;
    const vz = frame.velocities[idx * 3 + 2]!;
    if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz)) return false;
    out.set(vx, vy, vz);
    return true;
  }
  const body = bodyById(target.id);
  if (!body) return false;
  const prev = bodyPositionKm(body, frame.epochMs - VELOCITY_HALF_STEP_MS, ephemeris, _vPrev);
  const next = bodyPositionKm(body, frame.epochMs + VELOCITY_HALF_STEP_MS, ephemeris, _vNext);
  if (!prev || !next) return false;
  const dtS = (VELOCITY_HALF_STEP_MS * 2) / 1000;
  out.subVectors(next, prev).divideScalar(dtS);
  return Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
}
