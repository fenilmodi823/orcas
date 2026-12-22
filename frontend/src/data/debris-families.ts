import type { ObjectMeta } from './catalog-types.js';

export type DebrisFamilyId = 'fengyun-1c' | 'iridium-cosmos-2009' | 'cosmos-1408';

export interface DebrisFamily {
  readonly id: DebrisFamilyId;
  readonly label: string;
  /** International Designator (COSPAR) launch prefixes in the Space-Track catalogue. */
  readonly launchPrefixes: readonly string[];
  /** Factual provenance note displayed when this family filter is active (Rules §7). */
  readonly provenance: string;
}

/**
 * Major orbital fragmentation events identifiable directly from real
 * International Designator (`OBJECT_ID`) launch prefixes in Space-Track GP.
 * Zero synthetic objects: every count comes straight from the live snapshot.
 */
export const DEBRIS_FAMILIES: readonly DebrisFamily[] = [
  {
    id: 'fengyun-1c',
    label: '2007 Fengyun-1C ASAT',
    launchPrefixes: ['1999-025'],
    provenance: '11 Jan 2007 anti-satellite test; tracked fragments from launch 1999-025 in the live catalogue.',
  },
  {
    id: 'iridium-cosmos-2009',
    label: '2009 Iridium–Cosmos',
    launchPrefixes: ['1997-051', '1993-036'],
    provenance: '10 Feb 2009 collision; surviving tracked fragments of Iridium 33 (1997-051) and Cosmos 2251 (1993-036).',
  },
  {
    id: 'cosmos-1408',
    label: '2021 Cosmos 1408 ASAT',
    launchPrefixes: ['1982-092'],
    provenance: '15 Nov 2021 anti-satellite test; tracked fragments from launch 1982-092 in the live catalogue.',
  },
];

const BY_ID: ReadonlyMap<string, DebrisFamily> = new Map(DEBRIS_FAMILIES.map((f) => [f.id, f]));

export function isDebrisFamilyId(value: string | null | undefined): value is DebrisFamilyId {
  return value != null && BY_ID.has(value);
}

export function debrisFamilyById(id: DebrisFamilyId): DebrisFamily | undefined {
  return BY_ID.get(id);
}

export function matchesDebrisFamily(object: Pick<ObjectMeta, 'objectId'>, familyId: DebrisFamilyId): boolean {
  const fam = BY_ID.get(familyId);
  if (!fam) return false;
  for (const prefix of fam.launchPrefixes) {
    if (object.objectId.startsWith(prefix)) return true;
  }
  return false;
}

export function countDebrisFamily(objects: readonly ObjectMeta[], familyId: DebrisFamilyId): number {
  let n = 0;
  for (const o of objects) {
    if (matchesDebrisFamily(o, familyId)) n += 1;
  }
  return n;
}
