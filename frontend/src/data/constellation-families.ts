import { OrbitClass, type ObjectMeta } from './catalog-types.js';

export type ConstellationId = 'starlink' | 'oneweb' | 'gps' | 'galileo' | 'glonass' | 'beidou';

export interface ConstellationFamily {
  readonly id: ConstellationId;
  readonly label: string;
  readonly provenance: string;
}

type ConstellationCandidate = Pick<ObjectMeta, 'name' | 'orbitClass' | 'record'>;

interface ConstellationEntry extends ConstellationFamily {
  readonly match: (o: ConstellationCandidate, upperName: string) => boolean;
}

const ENTRIES: readonly ConstellationEntry[] = [
  {
    id: 'starlink',
    label: 'Starlink',
    provenance: 'SpaceX LEO broadband constellation matched by OBJECT_NAME prefix STARLINK in the live catalogue.',
    match: (_o, u) => u.startsWith('STARLINK'),
  },
  {
    id: 'oneweb',
    label: 'OneWeb',
    provenance: 'Eutelsat OneWeb LEO broadband constellation matched by OBJECT_NAME prefix ONEWEB in the live catalogue.',
    match: (_o, u) => u.startsWith('ONEWEB'),
  },
  {
    id: 'gps',
    label: 'GPS (NAVSTAR)',
    provenance: 'US Space Force MEO navigation constellation matched by NAVSTAR or GPS OBJECT_NAME in the live catalogue.',
    match: (_o, u) => u.includes('NAVSTAR') || u.startsWith('GPS '),
  },
  {
    id: 'galileo',
    label: 'Galileo',
    provenance: 'European MEO navigation constellation matched by GALILEO or GSAT0 OBJECT_NAME in the live catalogue.',
    match: (_o, u) => u.includes('GALILEO') || u.startsWith('GSAT0'),
  },
  {
    id: 'glonass',
    label: 'GLONASS',
    provenance: 'Russian MEO navigation constellation matched by GLONASS name or MEO COSMOS 24xx/25xx (1.9–2.35 rev/day).',
    match: (o, u) =>
      u.includes('GLONASS') ||
      (o.orbitClass === OrbitClass.MEO &&
        /^COSMOS 2[45]\d\d\b/.test(u) &&
        o.record.MEAN_MOTION > 1.9 &&
        o.record.MEAN_MOTION < 2.35),
  },
  {
    id: 'beidou',
    label: 'BeiDou',
    provenance: 'Chinese navigation constellation matched by OBJECT_NAME prefix BEIDOU in the live catalogue.',
    match: (_o, u) => u.startsWith('BEIDOU'),
  },
];

/**
 * Curated operational constellations identifiable directly from real Space-Track
 * GP element fields (`OBJECT_NAME`, `OrbitClass`, `MEAN_MOTION`).
 */
export const CONSTELLATION_FAMILIES: readonly ConstellationFamily[] = ENTRIES.map(({ id, label, provenance }) => ({
  id,
  label,
  provenance,
}));

const BY_ID: ReadonlyMap<string, ConstellationEntry> = new Map(ENTRIES.map((e) => [e.id, e]));

export function isConstellationId(value: string | null | undefined): value is ConstellationId {
  return value != null && BY_ID.has(value);
}

export function constellationById(id: ConstellationId): ConstellationFamily | undefined {
  const entry = BY_ID.get(id);
  return entry ? { id: entry.id, label: entry.label, provenance: entry.provenance } : undefined;
}

export function matchesConstellation(object: ConstellationCandidate, id: ConstellationId): boolean {
  const entry = BY_ID.get(id);
  return entry ? entry.match(object, object.name.toUpperCase()) : false;
}

export function countConstellation(objects: readonly ObjectMeta[], id: ConstellationId): number {
  let n = 0;
  for (const o of objects) {
    if (matchesConstellation(o, id)) n += 1;
  }
  return n;
}
