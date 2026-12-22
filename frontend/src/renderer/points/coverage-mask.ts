import type { ObjectMeta } from '../../data/catalog-types.js';
import { coverageOf } from '../../simulation/coverage.js';

const HOUR_MS = 3_600_000;

export interface PackedCoverageHours {
  /** Base epoch (UTC ms) subtracted before converting to float32 hours. */
  readonly originMs: number;
  /** Interleaved `[startHours, endHours]` per object relative to `originMs`. */
  readonly boundsHours: Float32Array;
}

/**
 * Pack per-object honest SGP4 coverage bounds once per snapshot into a static
 * GPU vertex attribute (`vec2 aCoverageHours`). Storing hours relative to
 * `originMs` keeps float32 precision under 0.1 s across multi-year spans while
 * eliminating all per-clock-tick CPU repacks and buffer uploads.
 */
export function packCoverageHours(objects: readonly ObjectMeta[]): PackedCoverageHours {
  const originMs = objects.length > 0 ? objects[0].epochMs : 0;
  const boundsHours = new Float32Array(objects.length * 2);
  for (let i = 0; i < objects.length; i++) {
    const range = coverageOf(objects[i]);
    boundsHours[i * 2] = (range.startMs - originMs) / HOUR_MS;
    boundsHours[i * 2 + 1] = (range.endMs - originMs) / HOUR_MS;
  }
  return { originMs, boundsHours };
}

export function epochToCoverageHours(epochMs: number, originMs: number): number {
  return (epochMs - originMs) / HOUR_MS;
}

export function isInsidePackedCoverage(packed: PackedCoverageHours, index: number, epochMs: number): boolean {
  const h = epochToCoverageHours(epochMs, packed.originMs);
  return h >= packed.boundsHours[index * 2] && h <= packed.boundsHours[index * 2 + 1];
}
