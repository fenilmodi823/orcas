import { Vector3 } from 'three';
import { SUN_RADIUS_KM, visibleDiskFraction } from '@orcas/physics';
import type { MoonSystemId } from '../../data/moon-systems.js';
import { layerFade } from '../scale-fade.js';
import { SYSTEM_RADIUS_KM } from './moons.js';

/** NASA's `DefaultVisibleFar` fades over half its size again (blur 0.5); ORCAS starts at its 20 px label rule. */
const OWN_TRAIL_FROM_PX = 20;
const OWN_TRAIL_TO_PX = 30;
const _toSun = new Vector3();
const _toPlanet = new Vector3();

/** How much of a moon system to draw: S4's rule for the satellites, the system's extent seen from its planet. */
export function moonSystemFade(system: MoonSystemId, cameraToPlanetKm: number): number {
  return layerFade(SYSTEM_RADIUS_KM[system], cameraToPlanetKm);
}

/** A moon's own trail goes as its disc grows from 20 to 30 px, as NASA hides a large body's trail and label. */
export function ownTrailFade(discPx: number): number {
  return Math.min(1, Math.max(0, (OWN_TRAIL_TO_PX - discPx) / (OWN_TRAIL_TO_PX - OWN_TRAIL_FROM_PX)));
}

/**
 * The fraction of the Sun's disc a moon sees past its planet: the conical model Tier 1 uses for the Earth
 * (`visibleDiskFraction`), the planet a sphere of its equatorial radius, which the moons cross near its equator.
 * Input: geocentric km. Output: 0 in the umbra, 1 in full Sun.
 */
export function moonSunlitFraction(moonKm: Vector3, planetKm: Vector3, planetRadiusKm: number, sunKm: Vector3): number {
  _toSun.copy(sunKm).sub(moonKm);
  _toPlanet.copy(planetKm).sub(moonKm);
  const planetDistKm = _toPlanet.length();
  if (planetDistKm <= planetRadiusKm) return 0;
  const a = Math.asin(Math.min(1, SUN_RADIUS_KM / _toSun.length()));
  const b = Math.asin(planetRadiusKm / planetDistKm);
  return visibleDiskFraction(a, b, _toSun.angleTo(_toPlanet));
}
