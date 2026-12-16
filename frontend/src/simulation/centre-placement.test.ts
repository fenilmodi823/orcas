import { describe, expect, it } from 'vitest';
import { centrePlacement } from './centre-placement.js';

// Reserves: 16 px inset alone; 340 px panel + 2 × 16; 12rem (192 px) legend + 2 × 16; folded legend 32 + 2 × 16.
const EDGE = 16, PANEL = 372, LEGEND = 224, FOLDED = 64;

describe('the bottom column (Fix 2)', () => {
  it('sits on the viewport centre at home', () => {
    expect(centrePlacement(1920, EDGE, LEGEND)).toEqual({ left: 520, width: 880 });
  });
  it('stays on the viewport centre with the panel open when it fits (1920)', () => {
    expect(centrePlacement(1920, PANEL, LEGEND)).toEqual({ left: 520, width: 880 });
  });
  it('moves the least distance needed to clear the panel (1440)', () => {
    // w = min(880, 1440 − 372 − 224) = 844; centred would start at 298 < 372: pushed to the panel's edge.
    expect(centrePlacement(1440, PANEL, LEGEND)).toEqual({ left: 372, width: 844 });
  });
  it('shrinks only when the space between the reserves is narrower than the dock (1366)', () => {
    expect(centrePlacement(1366, PANEL, LEGEND)).toEqual({ left: 372, width: 770 });
  });
  it('uses the folded legend reserve (1024, panel open)', () => {
    expect(centrePlacement(1024, PANEL, FOLDED)).toEqual({ left: 372, width: 588 });
  });
  it('fills a phone edge to edge', () => {
    expect(centrePlacement(390, EDGE, EDGE)).toEqual({ left: 16, width: 358 });
  });
  it('never returns a negative width', () => {
    expect(centrePlacement(300, PANEL, LEGEND).width).toBe(0);
  });
});
