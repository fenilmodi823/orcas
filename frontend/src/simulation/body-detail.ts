import { Vector3 } from 'three';
import { AU_KM } from '@orcas/physics';
import { bodyFactsFor, type BodyFacts } from '../data/body-facts.js';
import type { PlanetEphemeris } from '../data/planet-ephemeris.js';
import type { HorizonsManifest } from '../data/horizons-manifest.js';
import type { CameraView } from '../renderer/camera/camera-status.js';
import type { DetailField, DetailGroup } from '../ui/object-detail-model.js';
import { earthMoonKinematicsFields, planetKinematicsFields } from './body-kinematics.js';
import { moonDetailGroups } from './moon-detail.js';
import { spacecraftCentreDistance, spacecraftDetailGroups } from './spacecraft-detail.js';
import { BODY_KIND_LABEL, bodyById, bodyPositionKm, type Body } from '../renderer/solar/bodies.js';
import { NO_MAP_NOTE, PLANET_MAPS } from '../renderer/solar/planet-maps.js';
import { RING_INNER_KM, RING_OUTER_KM } from '../renderer/solar/saturn-rings.js';

const C_KM_S = 299_792.458; // exact
/** Under this a distance reads in km (the Moon); over it, in AU (the Sun and the planets). */
const KM_LIMIT = 1e7;

export interface BodyReadout {
  readonly label: string;
  readonly value: number;
  readonly unit: string;
  readonly precision: number;
}

// From 10⁶ km the readout turns scientific, where precision counts decimals of the mantissa: 0 would show Titan's
// 1.2018 × 10⁶ km as 1 × 10⁶. Four keeps five figures, as the AU rows have.
const distance = (label: string, km: number): BodyReadout =>
  km < KM_LIMIT ? { label, value: km, unit: 'km', precision: km < 1e6 ? 0 : 4 } : { label, value: km / AU_KM, unit: 'AU', precision: 4 };

const lightTime = (km: number): BodyReadout => {
  const s = km / C_KM_S;
  return s < 120 ? { label: 'Light', value: s, unit: 's', precision: 2 } : { label: 'Light', value: s / 60, unit: 'min', precision: 1 };
};

const SUN = bodyById('sun');
const _body = new Vector3();
const _sun = new Vector3();
const _parent = new Vector3();

/**
 * A body's live numbers at an instant (S5a): its distance from the Earth and from the Sun, and the light time
 * from it to the Earth, never measuring a body from itself. NASA's panel shows none for a planet (Reference §4.4);
 * ORCAS keeps them, as it does for satellites. Null while the body has no position (a planet before its bake).
 */
export function bodyReadouts(body: Body, epochMs: number, ephemeris: PlanetEphemeris | null): BodyReadout[] | null {
  const at = bodyPositionKm(body, epochMs, ephemeris, _body);
  const sun = SUN && bodyPositionKm(SUN, epochMs, ephemeris, _sun);
  if (!at || !sun) return null;
  const fromEarthKm = at.length();
  const parent = body.horizons && body.parent ? bodyById(body.parent) : undefined;
  const parentKm = parent && bodyPositionKm(parent, epochMs, ephemeris, _parent);
  const rows: BodyReadout[] = parent && parentKm ? [distance(parent.name, at.distanceTo(parentKm))] : [];
  const centre = spacecraftCentreDistance(body, epochMs);
  if (centre) rows.push(distance(centre.label, centre.km));
  if (body.id !== 'earth' && centre?.label !== 'Earth') rows.push(distance('Earth', fromEarthKm));
  if (body.id !== 'sun') rows.push(distance('Sun', at.distanceTo(sun)));
  rows.push(lightTime(body.id === 'earth' ? at.distanceTo(sun) : fromEarthKm));
  return rows;
}

/** Where a body's position comes from, and what it is worth (Rules §7: every number carries its source). */
function provenanceNote(body: Body, ephemerisLoaded: boolean, centreFromHorizons: boolean): string {
  if (body.id === 'earth') return 'The scene’s origin: every position here is geocentric, in J2000 axes.';
  if (body.id === 'moon') {
    return 'Meeus, Astronomical Algorithms ch. 47, truncated: within 0.0127° and 22.3 km of JPL DE421 at the tested epochs.';
  }
  const de421 = 'JPL DE421, interpolated to within 1″ as seen from the Earth.';
  if (body.id === 'sun' && !ephemerisLoaded) return `${de421} Until it loads, an analytic Sun good to about 0.01°.`;
  if (body.ephemerisNaifId !== null && body.ephemerisNaifId < 10) {
    return centreFromHorizons
      ? `${de421} DE421 gives the ${body.name} system’s barycentre; the planet’s offset from it is JPL Horizons’ (its dated export), so this is the planet’s centre.`
      : `${de421} The position is the ${body.name} system’s barycentre, not the planet’s centre.`;
  }
  return de421;
}

const LOCAL_MAPS: Readonly<Record<string, { readonly source: string; readonly note: string }>> = {
  earth: {
    source: 'NASA Blue Marble / Black Marble',
    note:
      'NASA Visible Earth Blue Marble Next Generation (Dec 2004) for day, NASA Earth Observatory Black Marble 2016 ' +
      '(Suomi NPP VIIRS) for night, and Blue Marble clouds. Clouds are a fixed composite, not current weather.',
  },
  moon: {
    source: 'NASA LRO WAC',
    note: 'NASA Scientific Visualization Studio CGI Moon Kit (Lunar Reconnaissance Orbiter LROC colour mosaic, pole to pole).',
  },
};

/** Where a body's map came from (S5b), or why it has none. Null for the Sun. */
function mapGroup(body: Body): DetailGroup | null {
  const local = LOCAL_MAPS[body.id];
  if (local) return { id: 'map', title: 'Map', fields: [{ label: 'Source', value: local.source, text: true }], note: local.note };
  const map = PLANET_MAPS[body.id];
  if (map) return { id: 'map', title: 'Map', fields: [{ label: 'Source', value: map.source, text: true }], note: map.note };
  const none = NO_MAP_NOTE[body.id];
  return none ? { id: 'map', title: 'Map', fields: [{ label: 'Source', value: 'None', text: true }], note: none } : null;
}

function physicalGroup(body: Body, bf: BodyFacts | null): DetailGroup {
  const fields: DetailField[] = [{ label: 'Type', value: bf?.typeLabel ?? BODY_KIND_LABEL[body.kind], text: true }];
  if (body.id === 'moon') fields.push({ label: 'Moon of', value: 'Earth', text: true });
  const eqRadiusKm = bf?.equatorialRadiusKm ?? body.equatorialRadiusKm;
  fields.push({
    label: 'Equatorial radius',
    value: eqRadiusKm,
    unit: 'km',
    precision: eqRadiusKm < 1e4 ? 1 : 0,
  });
  if (bf) {
    if (bf.polarRadiusKm !== undefined && bf.polarRadiusKm !== eqRadiusKm) {
      fields.push({ label: 'Polar radius', value: bf.polarRadiusKm, unit: 'km', precision: bf.polarRadiusKm < 1e4 ? 1 : 0 });
    }
    if (bf.meanRadiusKm !== eqRadiusKm) {
      fields.push({ label: 'Mean radius', value: bf.meanRadiusKm, unit: 'km', precision: bf.meanRadiusKm < 1e4 ? 1 : 0 });
    }
    fields.push(
      { label: 'Mass', value: bf.massKg, unit: 'kg', precision: 3 },
      { label: bf.gravityLabel ?? 'Surface gravity', value: bf.surfaceGravityMs2, unit: 'm/s²', precision: 2 },
      { label: 'Mean density', value: bf.densityGCm3, unit: 'g/cm³', precision: 3 },
      { label: 'Rotation period', value: bf.rotationPeriodLabel, text: true },
    );
    if (bf.axialTiltDeg !== undefined) fields.push({ label: 'Axial tilt', value: bf.axialTiltDeg, unit: '°', precision: 2 });
    if (bf.photosphereK !== undefined) fields.push({ label: 'Photosphere', value: bf.photosphereK, unit: 'K', precision: 0 });
  }
  const iauNote =
    body.id === 'moon'
      ? 'IAU 2015 (Archinal et al. 2018, pck00011) models the Moon as a 1,737.4 km sphere.'
      : body.kind === 'planet' && body.id !== 'earth'
        ? 'Radius, pole and spin: IAU 2015 (Archinal et al. 2018), as NAIF’s pck00011 carries them.'
        : 'Radius: IAU 2015 (Archinal et al. 2018), as NAIF’s pck00011 carries it.';
  const factsNote = !bf
    ? ''
    : body.id === 'moon'
      ? ' Equatorial and polar radii, mass, gravity, density and rotation: NASA Moon Fact Sheet / JPL SSD.'
      : ' Mass, gravity, density and rotation: NASA Planetary Fact Sheet / JPL SSD.';
  const gravityNote = bf?.gravityLabel ? ' Giant-planet gravity is equatorial at the 1-bar pressure level.' : '';
  return {
    id: 'identity',
    title: 'Physical',
    fields,
    note: `${iauNote}${factsNote}${gravityNote}`,
  };
}

function orbitGroup(body: Body, bf: BodyFacts | null): DetailGroup | null {
  const o = bf?.orbit;
  if (!o) return null;
  const isMoon = body.id === 'moon';
  return {
    id: 'orbit',
    title: 'Orbit',
    fields: [
      { label: 'Semi-major axis', value: o.semiMajorAxisLabel },
      { label: 'Orbital period', value: o.periodLabel },
      { label: 'Eccentricity', value: o.eccentricity, precision: 4 },
      { label: 'Inclination', value: o.inclinationDeg, unit: '°', precision: 3 },
      { label: isMoon ? 'Mean perigee' : 'Perihelion', value: o.periapsisLabel },
      { label: isMoon ? 'Mean apogee' : 'Aphelion', value: o.apoapsisLabel },
    ],
    note: o.note,
  };
}

const RINGS: DetailGroup = {
  id: 'rings',
  title: 'Rings',
  fields: [
    { label: 'Inner edge', value: RING_INNER_KM, unit: 'km', precision: 0 },
    { label: 'Outer edge', value: RING_OUTER_KM, unit: 'km', precision: 0 },
  ],
  note:
    'Transparency at each radius from Cassini UVIS’s solar occultation of 15 February 2017 (Jarmak et al. 2022, PDS); ' +
    'colour from Cassini’s PIA11142 of 26 November 2008 (NASA/JPL/SSI), as seen from 10° above the lit face. ' +
    'Brightness follows single scattering, so the rings dim near equinox. The faint D ring and the F ring’s narrow core are not resolved.',
};

export interface BodyDetailFacts {
  readonly ephemerisLoaded: boolean;
  readonly centreFromHorizons: boolean;
  readonly manifest: HorizonsManifest | null | undefined;
  readonly epochMs?: number;
  readonly ephemeris?: PlanetEphemeris | null;
}

/** The panel's groups for the Sun, a planet, a moon, or a deep-space spacecraft. */
export function bodyDetailGroups(body: Body, facts: BodyDetailFacts): DetailGroup[] {
  if (body.kind === 'spacecraft') return spacecraftDetailGroups(body, facts.manifest, facts.epochMs, facts.ephemeris);
  if (body.horizons) return moonDetailGroups(body, facts.manifest, facts.epochMs);
  const bf = bodyFactsFor(body.id);
  const kinematicsFields =
    facts.epochMs === undefined
      ? []
      : body.id === 'moon'
        ? earthMoonKinematicsFields(facts.epochMs)
        : body.kind === 'planet'
          ? planetKinematicsFields(body, facts.epochMs, facts.ephemeris ?? null)
          : [];
  const groups: DetailGroup[] = [physicalGroup(body, bf)];
  if (kinematicsFields.length > 0) groups.push({ id: 'kinematics', title: 'Kinematics', fields: kinematicsFields });
  const orbit = orbitGroup(body, bf);
  if (orbit) groups.push(orbit);
  groups.push({
    id: 'provenance',
    title: 'Position',
    fields: [{ label: 'Source', value: body.id === 'moon' ? 'Meeus ch. 47' : body.id === 'earth' ? 'Origin' : 'JPL DE421', text: true }],
    note: provenanceNote(body, facts.ephemerisLoaded, facts.centreFromHorizons),
  });
  const map = mapGroup(body);
  if (map) groups.push(map);
  if (body.id === 'saturn') groups.push(RINGS);
  return groups;
}

/** NASA Eyes' camera options (CameraViewBlock): Nearby and System for planets and moons; the Sun's Inner and Outer. */
export function cameraViewOptions(body: Body): { id: CameraView; label: string }[] {
  if (body.kind === 'star') return [{ id: 'nearby', label: 'Nearby' }, { id: 'inner', label: 'Inner' }, { id: 'outer', label: 'Outer' }];
  return [{ id: 'nearby', label: 'Nearby' }, { id: 'system', label: 'System' }];
}
