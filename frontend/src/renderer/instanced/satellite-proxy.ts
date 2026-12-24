import type { BufferGeometry } from 'three';
import { createProxyGeometry } from './satellite-classes.js';

/**
 * The Tier 1 proxy silhouette: a bus with two solar wings and a nub on the
 * Earth-facing end.
 *
 * ⭐ Why not the octahedron it replaces. `octahedronGeometry(1, 0)` is
 * regular, so it looks identical from every angle — the nadir pose
 * lvlh-pose.ts computes was applied and unit-tested but could not be
 * confirmed by eye, and the shape read as "a rock", not "a satellite".
 * This is the smallest geometry that fixes both: the wings give a long
 * axis, and the nub makes one END distinguishable so "this face looks at
 * Earth" is legible.
 *
 * ⚠️ This is a SILHOUETTE, not a model. No catalogue object's real
 * dimensions are known here (see object-extents.ts) and none are implied.
 * Lever B replaces single-mesh usage in Tier1Objects with 6 class-specific
 * silhouettes via `createProxyGeometry`; this wrapper remains for existing
 * callers and tests.
 *
 * Local frame: **+Y is nadir** — lvlh-pose.ts rotates local +Y onto the
 * direction pointing at Earth's centre. Wings run along ±X.
 *
 * Bounding radius is <= 1 by construction, because Tier1Objects scales this
 * by TIER1_PROXY_SCALE_KM and the LOD band thresholds on that same assumed
 * extent.
 */
export function createSatelliteProxyGeometry(): BufferGeometry {
  return createProxyGeometry('standard-payload');
}
