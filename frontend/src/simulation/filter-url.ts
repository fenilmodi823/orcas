import { EMPTY_FILTERS, type ObjectFilters, type Range, type TypeFilter } from '../data/object-filters.js';
import { isConstellationId } from '../data/constellation-families.js';
import { isDebrisFamilyId } from '../data/debris-families.js';
import type { FilterClass } from '../state/selection-store.js';

const TYPES: readonly TypeFilter[] = ['payload', 'rocket-body', 'debris', 'unknown'];
const CLASSES: readonly FilterClass[] = ['leo', 'meo', 'geo', 'heo', 'debris'];
const RANGES = [
  ['perigee', 'perigeeKm'],
  ['period', 'periodMin'],
  ['inc', 'inclinationDeg'],
  ['year', 'launchYear'],
] as const;

function readRange(text: string | null): Range {
  const m = text === null ? null : /^(-?\d+(?:\.\d+)?)?-(-?\d+(?:\.\d+)?)?$/.exec(text);
  if (!m) return { min: null, max: null };
  const min = m[1] === undefined ? null : Number(m[1]);
  const max = m[2] === undefined ? null : Number(m[2]);
  if ((min !== null && !Number.isFinite(min)) || (max !== null && !Number.isFinite(max))) {
    return { min: null, max: null };
  }
  return min !== null && max !== null && min > max ? { min: null, max: null } : { min, max };
}

const readSet = <T extends string>(text: string | null, allowed: readonly T[]): Set<T> =>
  new Set((text ?? '').split(',').filter((v): v is T => (allowed as readonly string[]).includes(v)));

export function filtersFromSearch(p: URLSearchParams): ObjectFilters {
  const active = p.get('active');
  const rawFamily = p.get('family');
  const rawConstellation = p.get('constellation');
  const f: ObjectFilters = {
    ...EMPTY_FILTERS,
    types: readSet(p.get('type'), TYPES),
    classes: readSet(p.get('class'), CLASSES),
    active: active === '1' ? 'active' : active === '0' ? 'inactive' : 'any',
    family: isDebrisFamilyId(rawFamily) ? rawFamily : null,
    constellation: isConstellationId(rawConstellation) ? rawConstellation : null,
  };
  return RANGES.reduce<ObjectFilters>((acc, [key, field]) => ({ ...acc, [field]: readRange(p.get(key)) }), f);
}

export function writeFilters(p: URLSearchParams, f: ObjectFilters): URLSearchParams {
  const next = new URLSearchParams(p);
  const put = (k: string, v: string) => (v ? next.set(k, v) : next.delete(k));
  put('type', [...f.types].join(','));
  put('class', [...f.classes].join(','));
  put('active', f.active === 'any' ? '' : f.active === 'active' ? '1' : '0');
  put('family', f.family ?? '');
  put('constellation', f.constellation ?? '');
  for (const [key, field] of RANGES) {
    const r = f[field];
    put(key, r.min === null && r.max === null ? '' : `${r.min ?? ''}-${r.max ?? ''}`);
  }
  return next;
}
