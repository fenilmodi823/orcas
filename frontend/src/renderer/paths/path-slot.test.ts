import { describe, expect, it } from 'vitest';
import type { SatRec } from 'satellite.js';
import { FEATURED_LINE_WIDTH_PX, featuredLineWidthPx, makeSlot } from './path-slot.js';

describe('featuredLineWidthPx', () => {
  it('thickens a featured path while its object is hovered, as NASA Eyes does', () => {
    // NASA: 1.2 px, 2 px on hover (Reference - NASA Eyes §4.3).
    expect(featuredLineWidthPx(false)).toBe(FEATURED_LINE_WIDTH_PX);
    expect(featuredLineWidthPx(true)).toBeGreaterThan(FEATURED_LINE_WIDTH_PX);
  });
});

describe('makeSlot', () => {
  it('stores sampled and absolute orbital coordinates in Float64Array to avoid GEO/HEO Float32 jitter', () => {
    const slot = makeSlot(0, '25544', {} as SatRec, { r: 0, g: 1, b: 1 });
    expect(slot.sample).toBeInstanceOf(Float64Array);
    expect(slot.positions).toBeInstanceOf(Float64Array);
  });
});
