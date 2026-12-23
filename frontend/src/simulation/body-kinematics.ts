import { moonPositionJ2000Km, sunPositionJ2000Km } from '@orcas/physics';
import { moonSystem } from '../data/moon-systems.js';
import { bodyStateKm, etSecondsFromUtcMs, type PlanetEphemeris } from '../data/planet-ephemeris.js';
import type { Body } from '../renderer/solar/bodies.js';
import { EARTH_NAIF_ID, SUN_NAIF_ID } from '../renderer/solar/planets.js';
import { CENTRE_BODY } from '../renderer/solar/spacecraft.js';
import type { DetailField } from '../ui/object-detail-model.js';

const HALF_STEP_MS = 60_000;
const FULL_STEP_S = 120;
const MOON_NAIF_ID = 301;
const SSB_NAIF_ID = 0;

/** J2000 mean obliquity of the ecliptic (23.4392911°) and ecliptic north pole unit vector in J2000 equatorial axes. */
const OBLIQUITY_J2000_RAD = (23.4392911 * Math.PI) / 180;
const ECLIPTIC_POLE_Y = -Math.sin(OBLIQUITY_J2000_RAD);
const ECLIPTIC_POLE_Z = Math.cos(OBLIQUITY_J2000_RAD);

const _state = new Float64Array(6);

/**
 * Geocentric velocity of Earth's Moon in J2000 equatorial axes (km/s),
 * via symmetric ±60 s central difference of `moonPositionJ2000Km`.
 */
function moonVelocityJ2000KmS(epochMs: number): { vx: number; vy: number; vz: number } {
  const before = moonPositionJ2000Km(new Date(epochMs - HALF_STEP_MS));
  const after = moonPositionJ2000Km(new Date(epochMs + HALF_STEP_MS));
  return {
    vx: (after.x - before.x) / FULL_STEP_S,
    vy: (after.y - before.y) / FULL_STEP_S,
    vz: (after.z - before.z) / FULL_STEP_S,
  };
}

function classifyLunarPhase(illuminationPct: number, waxing: boolean): string {
  if (illuminationPct < 1) return 'New Moon';
  if (illuminationPct > 99) return 'Full Moon';
  if (illuminationPct >= 48 && illuminationPct <= 52) return waxing ? 'First quarter' : 'Last quarter';
  if (illuminationPct < 50) return waxing ? 'Waxing crescent' : 'Waning crescent';
  return waxing ? 'Waxing gibbous' : 'Waning gibbous';
}

/**
 * Geometric lunar illumination percentage and phase name from geocentric J2000 vectors.
 * Phase angle `alpha` is the Sun–Moon–Earth angle; `k = (1 + cos(alpha)) / 2`.
 * Waxing vs. waning comes from the sign of `(r_sun × r_moon) · z_ecliptic`.
 */
function lunarPhaseAt(epochMs: number): { illuminationPct: number; phaseName: string } {
  const at = new Date(epochMs);
  const rMoon = moonPositionJ2000Km(at);
  const rSun = sunPositionJ2000Km(at);

  const sx = rSun.x - rMoon.x;
  const sy = rSun.y - rMoon.y;
  const sz = rSun.z - rMoon.z;
  const ex = -rMoon.x;
  const ey = -rMoon.y;
  const ez = -rMoon.z;

  const denom = Math.hypot(sx, sy, sz) * Math.hypot(ex, ey, ez);
  const cosAlpha = denom > 0 ? Math.max(-1, Math.min(1, (sx * ex + sy * ey + sz * ez) / denom)) : 0;
  const illuminationPct = ((1 + cosAlpha) / 2) * 100;

  // Cross product (r_sun × r_moon) dotted with ecliptic north pole (0, ECLIPTIC_POLE_Y, ECLIPTIC_POLE_Z).
  const crossY = rSun.z * rMoon.x - rSun.x * rMoon.z;
  const crossZ = rSun.x * rMoon.y - rSun.y * rMoon.x;
  const waxing = crossY * ECLIPTIC_POLE_Y + crossZ * ECLIPTIC_POLE_Z >= 0;

  return { illuminationPct, phaseName: classifyLunarPhase(illuminationPct, waxing) };
}

/**
 * Live heliocentric orbital speed for a planet (`km/s`, ICRF), computed as `|v_body - v_sun|`
 * from DE421 (`planets.bin`). For Jupiter–Neptune, DE421 provides system barycentre velocity
 * (within < 0.01 km/s of the planet centre). Returns `[]` for non-planets, unloaded ephemeris,
 * or epochs outside the baked DE421 span.
 */
export function planetKinematicsFields(body: Body, epochMs: number, ephemeris: PlanetEphemeris | null): DetailField[] {
  if (!ephemeris || body.kind !== 'planet' || body.ephemerisNaifId === null) return [];
  const bodyState = bodyStateKm(ephemeris, body.ephemerisNaifId, epochMs);
  const sunState = bodyStateKm(ephemeris, SUN_NAIF_ID, epochMs);
  if (!bodyState || !sunState) return [];
  const speedKmS = Math.hypot(
    bodyState.velocity.x - sunState.velocity.x,
    bodyState.velocity.y - sunState.velocity.y,
    bodyState.velocity.z - sunState.velocity.z,
  );
  if (!Number.isFinite(speedKmS)) return [];
  return [{ label: 'Orbital speed', value: speedKmS, unit: 'km/s', precision: 2 }];
}

/**
 * Live kinematics for Earth's Moon at a UTC instant:
 * - Geocentric orbital speed (`km/s`, J2000) via symmetric ±60 s central difference of `moonPositionJ2000Km`.
 * - Geometric illumination (`%`) and phase name from geocentric Sun and Moon J2000 vectors.
 */
export function earthMoonKinematicsFields(epochMs: number): DetailField[] {
  if (!Number.isFinite(epochMs)) return [];
  const v = moonVelocityJ2000KmS(epochMs);
  const speedKmS = Math.hypot(v.vx, v.vy, v.vz);
  const { illuminationPct, phaseName } = lunarPhaseAt(epochMs);
  return [
    { label: 'Orbital speed', value: speedKmS, unit: 'km/s', precision: 3 },
    { label: 'Illumination', value: illuminationPct, unit: '%', precision: 1 },
    { label: 'Phase', value: phaseName, text: true },
  ];
}

/**
 * Live orbital speed (`km/s`, ICRF) for a Horizons major moon relative to its parent system centre,
 * from `moonSystem(body.horizons.file)?.stateInto(...)`. Returns `[]` if unloaded or outside spans.
 */
export function majorMoonKinematicsFields(body: Body, epochMs: number): DetailField[] {
  if (body.kind !== 'moon' || !body.horizons) return [];
  const centre = moonSystem(body.horizons.file)?.stateInto(body.horizons.naifId, etSecondsFromUtcMs(epochMs), _state);
  if (centre === null || centre === undefined) return [];
  const speedKmS = Math.hypot(_state[3] ?? 0, _state[4] ?? 0, _state[5] ?? 0);
  if (!Number.isFinite(speedKmS)) return [];
  return [{ label: 'Orbital speed', value: speedKmS, unit: 'km/s', precision: 2 }];
}

/**
 * Heliocentric velocity (`v_centre - v_sun`, km/s, ICRF/J2000) of a Horizons centre body.
 * For Earth's Moon (`301`), sums Earth's heliocentric velocity with the Moon's geocentric velocity.
 */
function centreHeliocentricVelocityKmS(
  centre: number,
  epochMs: number,
  ephemeris: PlanetEphemeris,
): { vx: number; vy: number; vz: number } | null {
  const sunState = bodyStateKm(ephemeris, SUN_NAIF_ID, epochMs);
  if (!sunState) return null;
  if (centre === MOON_NAIF_ID) {
    const earthState = bodyStateKm(ephemeris, EARTH_NAIF_ID, epochMs);
    if (!earthState) return null;
    const moonGeo = moonVelocityJ2000KmS(epochMs);
    return {
      vx: earthState.velocity.x - sunState.velocity.x + moonGeo.vx,
      vy: earthState.velocity.y - sunState.velocity.y + moonGeo.vy,
      vz: earthState.velocity.z - sunState.velocity.z + moonGeo.vz,
    };
  }
  const centreState = bodyStateKm(ephemeris, centre, epochMs);
  if (!centreState) return null;
  return {
    vx: centreState.velocity.x - sunState.velocity.x,
    vy: centreState.velocity.y - sunState.velocity.y,
    vz: centreState.velocity.z - sunState.velocity.z,
  };
}

/**
 * Live speed (`km/s`, ICRF) for a Horizons deep-space spacecraft relative to its active Horizons
 * centre (`Speed (rel. <centre>)`), plus `Heliocentric speed` (`km/s`, relative to Sun centre)
 * when `centre !== 0` and DE421 `ephemeris` is loaded. Returns `[]` if unloaded or outside spans.
 */
export function spacecraftKinematicsFields(body: Body, epochMs: number, ephemeris: PlanetEphemeris | null): DetailField[] {
  if (body.kind !== 'spacecraft' || !body.horizons) return [];
  const centre = moonSystem('spacecraft')?.stateInto(body.horizons.naifId, etSecondsFromUtcMs(epochMs), _state);
  if (centre === null || centre === undefined) return [];
  const vx = _state[3] ?? 0;
  const vy = _state[4] ?? 0;
  const vz = _state[5] ?? 0;
  const relSpeedKmS = Math.hypot(vx, vy, vz);
  if (!Number.isFinite(relSpeedKmS)) return [];

  const centreLabel = CENTRE_BODY[centre]?.label ?? `NAIF ${centre}`;
  const fields: DetailField[] = [{ label: `Speed (rel. ${centreLabel})`, value: relSpeedKmS, unit: 'km/s', precision: 2 }];

  if (centre !== SSB_NAIF_ID && ephemeris) {
    const cVel = centreHeliocentricVelocityKmS(centre, epochMs, ephemeris);
    if (cVel) {
      const helioSpeedKmS = Math.hypot(vx + cVel.vx, vy + cVel.vy, vz + cVel.vz);
      if (Number.isFinite(helioSpeedKmS)) {
        fields.push({ label: 'Heliocentric speed', value: helioSpeedKmS, unit: 'km/s', precision: 2 });
      }
    }
  }
  return fields;
}
