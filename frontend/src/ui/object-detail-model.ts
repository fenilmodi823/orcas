import { eciToGeodeticDeg, GM_EARTH, gmstRad, propagate, WGS84_A_KM, type satrecFromOmm } from '@orcas/physics';
import { ObjType, OrbitClass } from '../data/catalog-types.js';
import type { ObjectMeta } from '../data/catalog-types.js';
import { formatAge } from '../data/catalog-provenance.js';
import { decodeLaunchSite, decodeOpsStatus, decodeOwner } from '../data/satcat-codes.js';
import { formatIstWithUtc } from '../time/format-ist-utc.js';
import { coverageOf } from '../simulation/coverage.js';

/** Derived from the physics package rather than imported from satellite.js,
 * which `@orcas/physics` exists to wrap. */
type SatRec = ReturnType<typeof satrecFromOmm>;

const SECONDS_PER_DAY = 86_400;

export interface DetailField {
  readonly label: string;
  readonly value: number | string;
  readonly unit?: string;
  readonly precision?: number;
  /** Spans the whole row: a value too long for one column (a moon's radii, its requested spans). */
  readonly wide?: boolean;
  /** A word (a name, a type, a source), not a measurement: shown in the UI face. */
  readonly text?: boolean;
}

type DetailGroupId = 'identity' | 'kinematics' | 'orbit' | 'provenance' | 'conjunction' | 'map' | 'rings' | 'flown' | 'rough';

export interface DetailGroup {
  readonly id: DetailGroupId;
  readonly title: string;
  readonly fields: readonly DetailField[];
  /** A sentence under the fields — the method statement a number needs. */
  readonly note?: string;
}

const TYPE_LABELS: Record<ObjType, string> = {
  [ObjType.Payload]: 'Payload',
  [ObjType.RocketBody]: 'Rocket body',
  [ObjType.Debris]: 'Debris',
  [ObjType.Unknown]: 'Unknown',
};

const ORBIT_CLASS_LABELS: Record<OrbitClass, string> = {
  [OrbitClass.LEO]: 'LEO',
  [OrbitClass.MEO]: 'MEO',
  [OrbitClass.GEO]: 'GEO',
  [OrbitClass.HEO]: 'HEO',
  [OrbitClass.Unknown]: 'Unknown',
};

/** Orbital period from OMM mean motion. Input rev/day, output minutes. */
export function periodMinutes(meanMotionRevDay: number): number {
  return (24 * 60) / meanMotionRevDay;
}

/**
 * Apogee and perigee altitude above the WGS84 equatorial radius, from the
 * two-body semi-major axis of the OMM mean elements. A display figure,
 * good to a few kilometres — mean elements are fitted, not osculating.
 * Output: km.
 */
export function apsidesKm(meanMotionRevDay: number, eccentricity: number): { apogeeKm: number; perigeeKm: number } {
  const meanMotionRadS = (meanMotionRevDay * 2 * Math.PI) / SECONDS_PER_DAY;
  const semiMajorAxisKm = Math.cbrt(GM_EARTH / (meanMotionRadS * meanMotionRadS));
  return {
    apogeeKm: semiMajorAxisKm * (1 + eccentricity) - WGS84_A_KM,
    perigeeKm: semiMajorAxisKm * (1 - eccentricity) - WGS84_A_KM,
  };
}

function kinematicsAt(satrec: SatRec, object: ObjectMeta, atMs: number): DetailField[] {
  // TEME, straight from SGP4 — eciToGeodeticDeg expects TEME, and the frame
  // state's positions are J2000, which would shift longitude by the ~0.36°
  // of precession since 2000. One object at display cadence costs nothing.
  try {
    const at = new Date(atMs);
    const state = propagate(satrec, at, object.norad);
    const geo = eciToGeodeticDeg(state.positionEciKm, gmstRad(at));
    const v = state.velocityEciKmS;
    return [
      { label: 'Altitude', value: geo.altitudeKm, unit: 'km', precision: 1 },
      { label: 'Velocity', value: Math.hypot(v.x, v.y, v.z), unit: 'km/s', precision: 2 },
      { label: 'Latitude', value: geo.latitudeDeg, unit: '°', precision: 2 },
      { label: 'Longitude', value: geo.longitudeDeg, unit: '°', precision: 2 },
    ];
  } catch {
    // Outside what SGP4 can propagate (decayed, or far past its epoch). The
    // group collapses rather than showing a confident wrong number.
    return [];
  }
}

function buildIdentityGroup(object: ObjectMeta): DetailGroup {
  const fields: DetailField[] = [
    { label: 'NORAD ID', value: object.norad },
    { label: 'International designator', value: object.objectId },
    { label: 'Type', value: TYPE_LABELS[object.type], text: true },
    { label: 'Orbit class', value: ORBIT_CLASS_LABELS[object.orbitClass], text: true },
  ];

  if (object.opsStatusCode) {
    fields.push({ label: 'Status', value: decodeOpsStatus(object.opsStatusCode), text: true });
  }
  if (object.owner) {
    fields.push({ label: 'Owner', value: decodeOwner(object.owner), text: true });
  }
  if (object.launchDate) {
    fields.push({ label: 'Launched', value: object.launchDate });
  }
  if (object.launchSite) {
    fields.push({ label: 'Launch site', value: decodeLaunchSite(object.launchSite), text: true, wide: true });
  }
  if (object.rcsM2 !== null) {
    fields.push({
      label: 'Radar cross-section',
      value: object.rcsM2,
      unit: 'm²',
      precision: object.rcsM2 < 1 ? 3 : 2,
    });
  }

  const isUnassigned =
    object.type === ObjType.Unknown && (object.objectId === 'UNKNOWN' || /^TBA\b/i.test(object.name));
  const hasSatcat =
    Boolean(object.opsStatusCode) ||
    Boolean(object.owner) ||
    Boolean(object.launchDate) ||
    Boolean(object.launchSite) ||
    object.rcsM2 !== null;

  let note: string | undefined;
  if (isUnassigned) {
    note = 'Unassigned Space-Track analyst object; pending public SATCAT identification.';
  } else if (hasSatcat) {
    note = 'Identity metadata: CelesTrak SATCAT.';
  }

  return { id: 'identity', title: 'Identity', fields, note };
}

/**
 * The info panel's field groups, in the brief's order (§13.4.2): Identity,
 * Kinematics, Orbit, Provenance — the Conjunction group comes from
 * `conjunction-detail.ts`, because it depends on the backend and these do
 * not. A group with nothing to show is dropped, never rendered as blanks. `simulationMs` is the simulated instant
 * the kinematics are evaluated at; `nowMs` is the wall clock the element-set
 * age is measured against — two different clocks, deliberately.
 */
export function buildDetailGroups(
  object: ObjectMeta,
  satrec: SatRec | null,
  simulationMs: number,
  nowMs: number,
): DetailGroup[] {
  const { record } = object;
  const { apogeeKm, perigeeKm } = apsidesKm(record.MEAN_MOTION, record.ECCENTRICITY);
  const ahead = object.epochMs > nowMs;
  // NASA Eyes hides an object outside its data; ORCAS's scene does not yet
  // (S1 follow-up), so the panel says it, with the window (Rules.md §7).
  const coverage = coverageOf(object);
  const covered = simulationMs >= coverage.startMs && simulationMs <= coverage.endMs;

  const groups: DetailGroup[] = [
    buildIdentityGroup(object),
    {
      id: 'kinematics',
      title: 'Kinematics',
      fields: satrec ? kinematicsAt(satrec, object, simulationMs) : [],
    },
    {
      id: 'orbit',
      title: 'Orbit',
      fields: [
        { label: 'Inclination', value: record.INCLINATION, unit: '°', precision: 2 },
        { label: 'Eccentricity', value: record.ECCENTRICITY, precision: 5 },
        { label: 'Period', value: periodMinutes(record.MEAN_MOTION), unit: 'min', precision: 1 },
        { label: 'Apogee', value: apogeeKm, unit: 'km', precision: 0 },
        { label: 'Perigee', value: perigeeKm, unit: 'km', precision: 0 },
        { label: 'RAAN', value: record.RA_OF_ASC_NODE, unit: '°', precision: 2 },
      ],
    },
    {
      id: 'provenance',
      title: 'Provenance',
      fields: [
        // The element-set epoch is always shown (Design.md §4).
        { label: 'Element-set epoch', value: formatIstWithUtc(object.epochMs) },
        { label: 'Age', value: ahead ? 'published ahead of now' : formatAge(nowMs - object.epochMs) },
        { label: 'Source', value: object.source, text: true },
        { label: 'Coverage', value: covered ? 'Inside its trusted window' : 'Outside — extrapolated', text: true },
      ],
      note: covered
        ? undefined
        : `This element set is trusted from ${formatIstWithUtc(coverage.startMs)} to ${formatIstWithUtc(coverage.endMs)}. ` +
          'Positions outside that window are SGP4 extrapolation, not a forecast.',
    },
  ];

  return groups.filter((group) => group.fields.length > 0);
}
