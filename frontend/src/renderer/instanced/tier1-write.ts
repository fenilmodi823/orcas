import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import { sunlitFraction } from '@orcas/physics';
import type { InstancedMesh } from 'three';
import type { ObjectMeta } from '../../data/catalog-types.js';
import type { FrameState } from '../../simulation/frame-state.js';
import { PLACEHOLDER_RADIUS_KM } from '../object-extents.js';
import { apparentPx } from '../points/points-shading.js';
import { LOD_BAND_PX, tier1Alpha, type LodBand } from '../lod/lod-band.js';
import { isInsideModelVolume } from '../models/model-registry.js';
import { lvlhQuaternion } from './lvlh-pose.js';

/** The proxy is drawn at the same assumed extent the LOD band thresholds
 * on, so the mesh you see is the size the promotion maths claimed. */
export const TIER1_PROXY_SCALE_KM = PLACEHOLDER_RADIUS_KM;

/**
 * Tier 1's share of the intensity, the exact complement of the Tier 0
 * shader's `1.0 - smoothstep(uLodLoPx, uLodHiPx, truePx)`. Both come from
 * lod-band.ts, so they sum to 1 by construction (brief §B.6).
 *
 * Intensity, not opacity: Tier 0 fades by scaling `brightness`, and §B.6's
 * guarantee is about the SUM OF INTENSITY against a black sky.
 */
export function instanceBrightness(
  distanceKm: number,
  pixelsPerRadian: number,
  radiusKm: number,
  band: LodBand = LOD_BAND_PX,
): number {
  return tier1Alpha(apparentPx(radiusKm, distanceKm, pixelsPerRadian), band);
}

const _pos = new Vector3();
const _quat = new Quaternion();
const _scale = new Vector3();
const _matrix = new Matrix4();
const _color = new Color();

/** P4.D27, matching TierZeroPoints.tsx's `uDimFactor` — a readable floor,
 * not a blackout, for every non-selected instance while a selection is
 * active. */
export const TIER1_DIM_FACTOR = 0.45;

/**
 * Earth's shadow on Tier 1 bodies: colour is scaled by
 * `FLOOR + (1 - FLOOR) * sunlitFraction`. The floor is a legibility choice,
 * NOT modelled earthshine — a body in the umbra is drawn dim rather than
 * vanishing against a black sky, the same reasoning as P4.D27's dim floor.
 * Tier 0 markers are deliberately left undimmed: they mark objects, they are
 * not lit surfaces (P4.D23).
 */
export const TIER1_ECLIPSE_FLOOR = 0.25;

export interface Tier1WriteArgs {
  readonly mesh: InstancedMesh;
  readonly frame: FrameState;
  readonly members: Uint32Array;
  readonly memberCount: number;
  readonly camPosKm: Vector3;
  readonly pixelsPerRadian: number;
  /** For `objects[i].orbitClass` — Tier 1 has no `aOrbitClass`-style
   * attribute the way Tier 0's geometry does, so the base colour is
   * looked up here. */
  readonly objects: readonly ObjectMeta[];
  /** Indexed by the OrbitClass enum (LEO=0..Unknown=4) — the same order
   * `TierZeroPoints.tsx`'s `uOrbitClassColors` uniform assumes (P4.D23/24). */
  readonly orbitClassColors: readonly Color[];
  readonly selectedColor: Color;
  readonly band: LodBand;
  /** Catalogue index of the current selection, or omitted/-1 for none.
   * Tier 1 has no shader uniform the way Tier 0 does (`uDimFactor` /
   * `uFocusActive`), so the same P4.D27 dim floor is applied here in
   * plain per-instance colour arithmetic instead. */
  readonly selectedIndex?: number;
  /** Geocentric Sun position at the frame's epoch, km, J2000 (the frame the
   * positions are in). Omitted: no eclipse shading. */
  readonly sunJ2000Km?: Vector3;
  /** Catalogue indices whose real 3D model is ready and drawn by ModelLayer;
   * those proxy instances are collapsed to zero scale. -1 entries mean none. */
  readonly hiddenIndices?: Int32Array;
  /** Ready 3D model volumes `[xKm, yKm, zKm, radiusKm]` so co-located docked
   * proxies (e.g. ISS modules) inside a loaded 3D model are also collapsed. */
  readonly hiddenVolumes?: Float64Array;
}

export interface Tier1ClassWriteArgs extends Omit<Tier1WriteArgs, 'mesh'> {
  /** One InstancedMesh per PROXY_SHAPE_IDS bucket (null slots skipped). */
  readonly meshes: readonly (InstancedMesh | null)[];
  /** Pre-allocated bucket counters (length >= meshes.length), zeroed in-place. */
  readonly counts: Int32Array;
  /** Precomputed PROXY_SHAPE_INDEX per catalogue index `i`. */
  readonly shapeByIndex: Uint8Array;
}

function writeOneInstance(
  mesh: InstancedMesh,
  slot: number,
  i: number,
  args: Omit<Tier1WriteArgs, 'mesh'>,
): void {
  const {
    frame,
    camPosKm,
    pixelsPerRadian,
    objects,
    orbitClassColors,
    selectedColor,
    band,
    sunJ2000Km,
    hiddenIndices,
    hiddenVolumes,
  } = args;
  const selectedIndex = args.selectedIndex ?? -1;
  _pos.set(frame.positions[i * 3], frame.positions[i * 3 + 1], frame.positions[i * 3 + 2]);
  // Nadir is a direction from Earth's centre, so the pose is derived from
  // the ABSOLUTE position — before the camera offset is taken out.
  lvlhQuaternion(_pos, _quat);
  // Shadow is also a function of the absolute position.
  const lit = sunJ2000Km ? sunlitFraction(_pos, sunJ2000Km) : 1;
  const insideModel = hiddenVolumes !== undefined && isInsideModelVolume(_pos.x, _pos.y, _pos.z, hiddenVolumes);
  _pos.sub(camPosKm);
  const hidden = (hiddenIndices !== undefined && hiddenIndices.includes(i)) || insideModel;
  _scale.setScalar(hidden ? 0 : TIER1_PROXY_SCALE_KM);
  _matrix.compose(_pos, _quat, _scale);
  mesh.setMatrixAt(slot, _matrix);

  // _pos is now the camera->object vector, so its length IS the distance.
  const brightness = instanceBrightness(_pos.length(), pixelsPerRadian, PLACEHOLDER_RADIUS_KM, band);
  const isSelected = i === selectedIndex;
  const dim = selectedIndex === -1 || isSelected ? 1 : TIER1_DIM_FACTOR;
  const baseColor = isSelected ? selectedColor : orbitClassColors[objects[i].orbitClass];
  const shade = TIER1_ECLIPSE_FLOOR + (1 - TIER1_ECLIPSE_FLOOR) * lit;
  _color.copy(baseColor).multiplyScalar(brightness * dim * shade);
  mesh.setColorAt(slot, _color);
}

/**
 * Write one frame of instance matrices and per-instance brightness.
 * Returns the number of instances written, which the caller assigns to
 * `mesh.count` so the GPU draws only the live members.
 *
 * Allocation-free: every temporary is module-scope and reused forever.
 */
export function writeTier1Instances(args: Tier1WriteArgs): number {
  const { mesh, members, memberCount, camPosKm } = args;
  mesh.position.copy(camPosKm);
  for (let slot = 0; slot < memberCount; slot++) {
    writeOneInstance(mesh, slot, members[slot], args);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return memberCount;
}

/**
 * Partition live Tier 1 members across the 6 procedural class InstancedMeshes
 * in-place using caller-owned `counts` (zero per-frame heap allocations).
 */
export function writeTier1ClassInstances(args: Tier1ClassWriteArgs): number {
  const { meshes, counts, shapeByIndex, members, memberCount, camPosKm } = args;
  counts.fill(0);
  for (let b = 0; b < meshes.length; b++) {
    const mesh = meshes[b];
    if (mesh) mesh.position.copy(camPosKm);
  }
  for (let slot = 0; slot < memberCount; slot++) {
    const i = members[slot];
    const bucket = shapeByIndex[i] ?? 0;
    const mesh = meshes[bucket];
    if (!mesh) continue;
    const outSlot = counts[bucket];
    if (outSlot >= mesh.instanceMatrix.count) continue;
    writeOneInstance(mesh, outSlot, i, args);
    counts[bucket] = outSlot + 1;
  }
  let total = 0;
  for (let b = 0; b < meshes.length; b++) {
    const mesh = meshes[b];
    const count = counts[b];
    if (mesh) {
      mesh.count = count;
      if (count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    total += count;
  }
  return total;
}
