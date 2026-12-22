import type { BufferGeometry } from 'three';
import type { ObjectMeta } from '../../data/catalog-types.js';
import { isEmptyFilters, matchesFilters, type ObjectFilters } from '../../data/object-filters.js';
import { useSelectionStore, type FilterClass } from '../../state/selection-store.js';
import { useViewStore } from '../../state/view-store.js';
import { updateFlagsAttribute } from './points-geometry.js';
import { densityVisibleCount } from './significance-rank.js';

export interface PointsFilterSnapshot {
  readonly activeViewFilters: ReadonlySet<FilterClass>;
  readonly density: number;
  readonly showDebris: boolean;
  readonly filters: ObjectFilters;
  readonly selectedNorad: string | null;
}

export function readPointsFilterSnapshot(): PointsFilterSnapshot {
  const view = useViewStore.getState();
  const sel = useSelectionStore.getState();
  return {
    activeViewFilters: view.activeFilters,
    density: view.density,
    showDebris: view.showDebris,
    filters: sel.filters,
    selectedNorad: sel.selectedNorad,
  };
}

export function resolvePointsVisibility(state: PointsFilterSnapshot): {
  readonly activeClasses: ReadonlySet<FilterClass>;
  readonly showDebris: boolean;
  readonly predicate?: (object: ObjectMeta) => boolean;
} {
  const activeClasses = state.filters.classes.size > 0 ? state.filters.classes : state.activeViewFilters;
  // Choosing a breakup debris family or explicit debris filter always reveals debris.
  const showDebris =
    state.showDebris ||
    state.filters.types.has('debris') ||
    state.filters.classes.has('debris') ||
    state.filters.family != null;
  const predicate = isEmptyFilters(state.filters) ? undefined : (o: ObjectMeta) => matchesFilters(o, state.filters);
  return { activeClasses, showDebris, predicate };
}

export function repackPointsFlags(
  geometry: BufferGeometry,
  objects: readonly ObjectMeta[],
  ranks: Uint16Array,
  state: PointsFilterSnapshot,
): void {
  const { activeClasses, showDebris, predicate } = resolvePointsVisibility(state);
  updateFlagsAttribute(
    geometry,
    objects,
    activeClasses,
    ranks,
    densityVisibleCount(objects, state.density) - 1,
    showDebris,
    predicate,
    state.selectedNorad,
  );
}
