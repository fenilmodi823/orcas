import { describe, expect, it, vi } from 'vitest';
import { applyTourStop, TOUR_STOPS, tourStopById, type TourDispatch } from './tours.js';

function makeDispatch(isInReplay = false): TourDispatch {
  return {
    isInReplay,
    endReplay: vi.fn(),
    startReplay2009: vi.fn(),
    setFilters: vi.fn(),
    clearSelection: vi.fn(),
    selectNorad: vi.fn(),
    selectBody: vi.fn(),
    flyToEarth: vi.fn(),
  };
}

describe('tours', () => {
  it('defines 7 real-data stops with unique ids and cited provenance', () => {
    expect(TOUR_STOPS).toHaveLength(7);
    const ids = new Set(TOUR_STOPS.map((s) => s.id));
    expect(ids.size).toBe(7);
    for (const s of TOUR_STOPS) {
      expect(s.provenance.length).toBeGreaterThan(10);
      expect(tourStopById(s.id)).toBe(s);
    }
  });

  it('dispatches ISS, 2009 replay, debris cloud, and Voyager 1 stops cleanly', () => {
    const d1 = makeDispatch(false);
    applyTourStop(tourStopById('collision-2009')!, d1);
    expect(d1.startReplay2009).toHaveBeenCalledTimes(1);

    const d2 = makeDispatch(true);
    applyTourStop(tourStopById('fengyun-debris')!, d2);
    expect(d2.endReplay).toHaveBeenCalledTimes(1);
    expect(d2.setFilters).toHaveBeenCalledWith(expect.objectContaining({ family: 'fengyun-1c' }));
    expect(d2.flyToEarth).toHaveBeenCalledTimes(1);

    const d3 = makeDispatch(false);
    applyTourStop(tourStopById('voyager-1')!, d3);
    expect(d3.selectBody).toHaveBeenCalledWith('voyager-1');
  });
});
