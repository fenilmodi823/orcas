import { modelKeyId, type ModelKey, type ModelManifest, type ModelRow } from '../../data/model-manifest.js';

export const MAX_MODELS = 3;
export const NEAR_FACTOR = 50;

export function modelFor(manifest: ModelManifest | null, key: ModelKey): ModelRow | null {
  if (!manifest) return null;
  for (const row of manifest.models) {
    if (key.kind === 'norad' && row.key.kind === 'norad' && row.key.norad === key.norad) return row;
    if (key.kind === 'spacecraft' && row.key.kind === 'spacecraft' && row.key.id === key.id) return row;
  }
  return null;
}

export interface NearModel {
  readonly row: ModelRow;
  readonly distanceKm: number;
}

/**
 * Which rows to mount: the selection first, then near ones by distance, at most MAX_MODELS,
 * keeping already-mounted rows when tied (no thrash).
 */
export function chooseMounted(args: {
  readonly selected: ModelRow | null;
  readonly near: readonly NearModel[];
  readonly mounted: readonly ModelRow[];
}): ModelRow[] {
  const mountedIds = new Set(args.mounted.map((r) => modelKeyId(r.key)));
  const out: ModelRow[] = [];
  const chosen = new Set<string>();

  if (args.selected) {
    out.push(args.selected);
    chosen.add(modelKeyId(args.selected.key));
  }

  const sorted = [...args.near].sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    const aMounted = mountedIds.has(modelKeyId(a.row.key)) ? 0 : 1;
    const bMounted = mountedIds.has(modelKeyId(b.row.key)) ? 0 : 1;
    if (aMounted !== bMounted) return aMounted - bMounted;
    return modelKeyId(a.row.key).localeCompare(modelKeyId(b.row.key));
  });

  for (const item of sorted) {
    if (out.length >= MAX_MODELS) break;
    const id = modelKeyId(item.row.key);
    if (chosen.has(id)) continue;
    chosen.add(id);
    out.push(item.row);
  }
  return out;
}

/**
 * Fill `out` (length MAX_MODELS) with catalogue indices of mounted `norad` models
 * that have finished loading, padding remaining slots with -1.
 */
export function writeHiddenIndices(
  mounted: readonly ModelRow[],
  readyIds: ReadonlySet<string>,
  byNorad: Readonly<Record<string, number>>,
  out: Int32Array,
): void {
  out.fill(-1);
  let slot = 0;
  for (const row of mounted) {
    if (slot >= out.length) break;
    if (row.key.kind !== 'norad') continue;
    if (!readyIds.has(modelKeyId(row.key))) continue;
    const idx = byNorad[row.key.norad];
    if (idx === undefined) continue;
    out[slot++] = idx;
  }
}
