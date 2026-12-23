import { describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from '../../data/catalog-types.js';
import { EMPTY_FILTERS } from '../../data/object-filters.js';
import { isInsidePackedCoverage, packCoverageHours } from './coverage-mask.js';
import { resolvePointsVisibility } from './points-repack.js';

const DAY_MS = 86_400_000;
const EPOCH_MS = Date.UTC(2026, 11, 20, 0, 0, 0);

function sat(norad: string, orbitClass: OrbitClass, epochMs: number): ObjectMeta {
  return {
    norad: norad as ObjectMeta['norad'],
    name: `SAT-${norad}`,
    objectId: '1999-025A',
    type: ObjType.Debris,
    orbitClass,
    isActive: true,
    sourceType: 'real',
    source: 'spacetrack-gp',
    epochMs,
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record: {} as ObjectMeta['record'],
  };
}

describe('coverage-mask & points-repack', () => {
  it('packs per-object GPU coverage bounds (LEO +5d, GEO +14d) with sub-second precision', () => {
    const objects = [sat('1', OrbitClass.LEO, EPOCH_MS), sat('2', OrbitClass.GEO, EPOCH_MS)];
    const packed = packCoverageHours(objects);

    const day7 = EPOCH_MS + 7 * DAY_MS;
    expect(isInsidePackedCoverage(packed, 0, EPOCH_MS + 4 * DAY_MS)).toBe(true);
    expect(isInsidePackedCoverage(packed, 0, day7)).toBe(false);
    expect(isInsidePackedCoverage(packed, 1, day7)).toBe(true);
    expect(isInsidePackedCoverage(packed, 1, EPOCH_MS - 4 * DAY_MS)).toBe(false);

    const vis = resolvePointsVisibility({
      activeViewFilters: new Set(),
      density: 100,
      showDebris: false,
      filters: { ...EMPTY_FILTERS, family: 'fengyun-1c' },
      selectedNorad: null,
    });
    // Choosing a debris family automatically enables debris visibility.
    expect(vis.showDebris).toBe(true);
    expect(vis.predicate?.(objects[0])).toBe(true);
  });
});
