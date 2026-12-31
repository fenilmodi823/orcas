import { ObjType, type ObjectMeta } from './catalog-types.js';
import { matchesConstellation, type ConstellationId } from './constellation-families.js';
import { matchesDebrisFamily, type DebrisFamilyId } from './debris-families.js';
import { classifyOrbitClass } from '../renderer/points/points-filters.js';
import { apsidesKm } from '../ui/object-detail-model.js';
import type { FilterClass } from '../state/selection-store.js';

export type TypeFilter = 'payload' | 'rocket-body' | 'debris' | 'unknown';
export interface Range {
  readonly min: number | null;
  readonly max: number | null;
}
export interface ObjectFilters {
  readonly types: ReadonlySet<TypeFilter>;
  readonly classes: ReadonlySet<FilterClass>;
  readonly active: 'any' | 'active' | 'inactive';
  readonly perigeeKm: Range;
  readonly periodMin: Range;
  readonly inclinationDeg: Range;
  readonly launchYear: Range;
  readonly family?: DebrisFamilyId | null;
  readonly constellation?: ConstellationId | null;
}

const OPEN: Range = { min: null, max: null };
export const EMPTY_FILTERS: ObjectFilters = {
  types: new Set(),
  classes: new Set(),
  active: 'any',
  perigeeKm: OPEN,
  periodMin: OPEN,
  inclinationDeg: OPEN,
  launchYear: OPEN,
  family: null,
  constellation: null,
};

const TYPE_OF: Partial<Record<ObjType, TypeFilter>> = {
  [ObjType.Payload]: 'payload',
  [ObjType.RocketBody]: 'rocket-body',
  [ObjType.Debris]: 'debris',
};

const inRange = (v: number | null, r: Range): boolean =>
  (r.min === null && r.max === null) ||
  (v !== null && (r.min === null || v >= r.min) && (r.max === null || v <= r.max));

export function isEmptyFilters(f: ObjectFilters): boolean {
  return (
    f.types.size === 0 &&
    f.classes.size === 0 &&
    f.active === 'any' &&
    (f.family ?? null) === null &&
    (f.constellation ?? null) === null &&
    [f.perigeeKm, f.periodMin, f.inclinationDeg, f.launchYear].every((r) => r.min === null && r.max === null)
  );
}

/** Number of active filter dimensions (for the Filters button badge). */
export function countActiveFilters(f: ObjectFilters): number {
  let n = 0;
  if (f.types.size > 0) n += 1;
  if (f.classes.size > 0) n += 1;
  if (f.active !== 'any') n += 1;
  if (f.family != null) n += 1;
  if (f.constellation != null) n += 1;
  for (const r of [f.perigeeKm, f.periodMin, f.inclinationDeg, f.launchYear]) {
    if (r.min !== null || r.max !== null) n += 1;
  }
  return n;
}

export function matchesFilters(o: ObjectMeta, f: ObjectFilters): boolean {
  if (f.family != null && !matchesDebrisFamily(o, f.family)) return false;
  if (f.constellation != null && !matchesConstellation(o, f.constellation)) return false;
  if (f.types.size && !f.types.has(TYPE_OF[o.type] ?? 'unknown')) return false;
  const cls = classifyOrbitClass(o);
  if (f.classes.size && (cls === null || !f.classes.has(cls))) return false;
  if (f.active !== 'any' && o.isActive !== (f.active === 'active')) return false;
  const { MEAN_MOTION: n, ECCENTRICITY: e, INCLINATION: i } = o.record;
  if (!inRange(i, f.inclinationDeg)) return false;
  if (!inRange(n > 0 ? 1440 / n : null, f.periodMin)) return false;
  if (!inRange(n > 0 ? apsidesKm(n, e).perigeeKm : null, f.perigeeKm)) return false;
  const year = /^(\d{4})-/.exec(o.objectId)?.[1];
  return inRange(year ? Number(year) : null, f.launchYear);
}
