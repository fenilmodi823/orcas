import type { Vector3 } from 'three';
import { modelKeyId, type ModelKey, type ModelManifest, type ModelRow } from '../../data/model-manifest.js';
import { Flag, hasPosition, type FrameState } from '../../simulation/frame-state.js';
import { LOD_BAND_PX } from '../lod/lod-band.js';
import { PLACEHOLDER_RADIUS_KM } from '../object-extents.js';
import { SPACECRAFT_INDEX } from '../solar/spacecraft.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import { modelFrameRadiusKm } from './model-placement.js';

export const MAX_MODELS = 3;
export const NEAR_FACTOR = 50;
/** Stride in Float64Array for ready model volumes: [xKm, yKm, zKm, radiusKm]. */
export const MODEL_VOLUME_STRIDE = 4;

/**
 * Resolve a model row's current world position (km) into `out`.
 * Returns false if the object is missing, stale, not drawn, or non-finite.
 */
export function readModelPositionKm(
  row: ModelRow,
  frame: FrameState,
  byNorad: Readonly<Record<string, number>>,
  craft: SpacecraftBodies | null,
  out: Vector3,
): boolean {
  if (row.key.kind === 'norad') {
    const idx = byNorad[row.key.norad];
    if (idx === undefined || idx >= frame.count) return false;
    if ((frame.flags[idx] & Flag.Stale) !== 0 || !hasPosition(frame, idx)) return false;
    out.set(frame.positions[idx * 3] ?? 0, frame.positions[idx * 3 + 1] ?? 0, frame.positions[idx * 3 + 2] ?? 0);
    return Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
  }
  const scIdx = SPACECRAFT_INDEX.get(row.key.id);
  if (scIdx === undefined || !craft || !craft.drawn[scIdx]) return false;
  const pos = craft.scKm[scIdx];
  if (!pos || !Number.isFinite(pos.x)) return false;
  out.copy(pos);
  return true;
}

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

/**
 * Fill `out` (length MAX_MODELS * 4) with `[xKm, yKm, zKm, radiusKm]` spheres for
 * mounted, ready `norad` models so both Tier 0 point halos and co-located Tier 1
 * proxies (e.g. docked ISS modules/vehicles sharing the station's exact TLE) are
 * cleanly suppressed inside the real 3D model's volume without hiding separate craft.
 */
export function writeHiddenVolumes(
  mounted: readonly ModelRow[],
  readyIds: ReadonlySet<string>,
  byNorad: Readonly<Record<string, number>>,
  frame: FrameState,
  out: Float64Array,
): void {
  out.fill(0);
  let slot = 0;
  const maxSlots = Math.floor(out.length / MODEL_VOLUME_STRIDE);
  for (const row of mounted) {
    if (slot >= maxSlots) break;
    if (row.key.kind !== 'norad') continue;
    if (!readyIds.has(modelKeyId(row.key))) continue;
    const idx = byNorad[row.key.norad];
    if (idx === undefined || idx >= frame.count) continue;
    if ((frame.flags[idx] & Flag.Stale) !== 0 || !hasPosition(frame, idx)) continue;
    const x = frame.positions[idx * 3] ?? NaN;
    const y = frame.positions[idx * 3 + 1] ?? NaN;
    const z = frame.positions[idx * 3 + 2] ?? NaN;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    const base = slot * MODEL_VOLUME_STRIDE;
    out[base] = x;
    out[base + 1] = y;
    out[base + 2] = z;
    out[base + 3] = Math.max(modelFrameRadiusKm(row), PLACEHOLDER_RADIUS_KM * 1.5);
    slot += 1;
  }
}

/** True when a world position (km) falls inside any active ready-model suppression volume. */
export function isInsideModelVolume(xKm: number, yKm: number, zKm: number, volumes: Float64Array): boolean {
  for (let base = 0; base + 3 < volumes.length; base += MODEL_VOLUME_STRIDE) {
    const r = volumes[base + 3] ?? 0;
    if (r <= 0) continue;
    const dx = xKm - (volumes[base] ?? 0);
    const dy = yKm - (volumes[base + 1] ?? 0);
    const dz = zKm - (volumes[base + 2] ?? 0);
    if (dx * dx + dy * dy + dz * dz <= r * r) return true;
  }
  return false;
}

/** Populate `out` with ready deep-space spacecraft IDs whose 3D model is large enough to replace its 2 px dot. */
export function writeHiddenSpacecraft(
  mounted: readonly ModelRow[],
  readyIds: ReadonlySet<string>,
  craft: SpacecraftBodies | null,
  camPosKm: Vector3,
  pixelsPerRadian: number,
  out: Set<string>,
): void {
  out.clear();
  if (!craft || pixelsPerRadian <= 0) return;
  for (const row of mounted) {
    if (row.key.kind !== 'spacecraft') continue;
    if (!readyIds.has(modelKeyId(row.key))) continue;
    const scIdx = SPACECRAFT_INDEX.get(row.key.id);
    if (scIdx === undefined || !craft.drawn[scIdx]) continue;
    const p = craft.scKm[scIdx];
    if (!p || !Number.isFinite(p.x)) continue;
    const distKm = Math.max(camPosKm.distanceTo(p), 1e-6);
    if ((modelFrameRadiusKm(row) * pixelsPerRadian) / distKm >= LOD_BAND_PX.loPx) {
      out.add(row.key.id);
    }
  }
}
