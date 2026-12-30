// frontend/src/renderer/solar/spacecraft-path-line.ts
import type { Camera } from 'three';
import type { Line2, LineGeometry } from 'three-stdlib';
import { getModelManifest } from '../../data/use-model-manifest.js';
import { writeClippedSegments } from '../live/line-clip.js';
import { modelFrameRadiusKm } from '../models/model-placement.js';
import { modelFor } from '../models/model-registry.js';
import { SPACECRAFT_PROXY_SCALE_KM } from '../models/spacecraft-proxy.js';
import { ownTrailFade } from './moon-eclipse.js';
import { createFatLine } from './orbit-line.js';
import { writeSegmentAlpha } from './segment-alpha.js';
import { MISSION_PATH_MAX_POINTS } from './spacecraft-path.js';
import { SEGMENT_PREDICTED } from './spacecraft-trail.js';

/**
 * `points + offset` straight into a fat line's segment buffer in float64 before the float32 store
 * (B.21), with Float64 frustum clipping when `camera` is given so close-up views of long cruise
 * segments never jitter or overflow GPU trim/guard-band precision.
 */
export function writeOffsetSegments(
  geometry: LineGeometry,
  points: Float64Array,
  count: number,
  offset: { x: number; y: number; z: number },
  camera?: Camera,
): void {
  writeClippedSegments(geometry, points, count, offset, camera);
}

/**
 * Close-up fade for a spacecraft's own trail and mission path (NASA Eyes `DefaultVisibleFar`,
 * matching `moon-bodies.ts`): fades smoothly from 1 to 0 as the craft's 3D radius grows from
 * 20 px to 30 px on screen so no flat line slices through the 3D hull at arrival zoom.
 */
export function spacecraftTrailFade(id: string, distKm: number, pxPerRadian: number): number {
  const row = modelFor(getModelManifest(), { kind: 'spacecraft', id });
  const r = row ? modelFrameRadiusKm(row) : SPACECRAFT_PROXY_SCALE_KM;
  return ownTrailFade((r / Math.max(distKm, r)) * pxPerRadian);
}

const PATH_ALPHA = 0.7;
const flat = (): number => PATH_ALPHA;
/** A dash and a gap are each about this long on screen, CSS px. */
const DASH_PX = 8;
const MAX_DASH_SEGMENTS = 4096;

/** Segments per dash so one lasts about `DASH_PX`, a power of 2 so small zooms do not rewrite it. */
export function dashSegmentsFor(segmentKm: number, pxPerKm: number): number {
  const segmentPx = segmentKm * pxPerKm;
  if (!(segmentPx > 0)) return 1;
  return Math.min(MAX_DASH_SEGMENTS, 2 ** Math.max(0, Math.ceil(Math.log2(DASH_PX / segmentPx))));
}

/** Mean length (km) of predicted segments in `points`, for screen-space dash grouping. */
export function meanPredictedSegmentKm(kinds: Uint8Array, count: number, points: Float64Array): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < count - 1; i++) {
    if (kinds[i] !== SEGMENT_PREDICTED) continue;
    const p = i * 3;
    sum += Math.hypot((points[p + 3] ?? 0) - (points[p] ?? 0), (points[p + 4] ?? 0) - (points[p + 1] ?? 0), (points[p + 5] ?? 0) - (points[p + 2] ?? 0));
    n++;
  }
  return n > 0 ? sum / n : 0;
}

/**
 * The selected spacecraft's path: one untapered fat line of `MISSION_PATH_MAX_POINTS`, flat alpha, rebuilt
 * only when `rebuild` is called, its segments repositioned every frame by `place`. Its dashes are regrouped as the
 * zoom changes so dashes stay ~8 CSS px on screen.
 */
export function createPathLine(colour: { r: number; g: number; b: number }, widthPx: number) {
  const colours = new Float32Array(MISSION_PATH_MAX_POINTS * 4);
  for (let i = 0; i < MISSION_PATH_MAX_POINTS; i++) colours.set([colour.r, colour.g, colour.b, 1], i * 4);
  const line: Line2 = createFatLine(MISSION_PATH_MAX_POINTS, colours, 1, widthPx);
  line.visible = false;
  let kindsNow: Uint8Array = new Uint8Array(0);
  let countNow = 0;
  let predictedKm = 0; // the mean predicted segment's length
  let dash = 0;
  return {
    line,
    /** New kinds and points in (`count` of them), so the dashes and breaks follow at the next `place`. */
    rebuild(kinds: Uint8Array, count: number, points: Float64Array): void {
      kindsNow = kinds;
      countNow = count;
      predictedKm = meanPredictedSegmentKm(kinds, count, points);
      dash = 0;
    },
    /** `pxPerKm`: CSS px per km at the path's centre, for the dashes. */
    place(
      points: Float64Array,
      count: number,
      offset: { x: number; y: number; z: number },
      cam: { x: number; y: number; z: number },
      pxPerKm: number,
      camera?: Camera,
    ): void {
      const want = dashSegmentsFor(predictedKm, pxPerKm);
      if (want !== dash) {
        writeSegmentAlpha(line.geometry, kindsNow, countNow, flat, want);
        dash = want;
      }
      writeOffsetSegments(line.geometry, points, count, offset, camera);
      line.position.set(cam.x, cam.y, cam.z);
    },
  };
}
