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
    requestBodyView: vi.fn(),
    flyToEarth: vi.fn(),
  };
}

const EXPECTED_IDS = [
  'iss',
  'collision-2009',
  'debris-2009-now',
  'fengyun-debris',
  'cosmos-1408-debris',
  'starlink-shell',
  'gnss-meo',
  'geo-ring',
  'jwst-l2',
  'parker-solar-probe',
  'saturn-system',
  'voyager-1',
] as const;

describe('tours', () => {
  it('defines 12 real-data stops in exact order with cited provenance and captions', () => {
    expect(TOUR_STOPS).toHaveLength(12);
    expect(TOUR_STOPS.map((s) => s.id)).toEqual(EXPECTED_IDS);
    const ids = new Set(TOUR_STOPS.map((s) => s.id));
    expect(ids.size).toBe(12);
    for (const s of TOUR_STOPS) {
      expect(s.provenance.length).toBeGreaterThan(15);
      expect(s.caption.length).toBeGreaterThan(20);
      expect(tourStopById(s.id)).toBe(s);
    }
  });

  it('uses operational constellation filter for starlink-shell and real filters for Cosmos 1408 and GNSS', () => {
    const starlink = tourStopById('starlink-shell')!;
    expect(starlink.action.kind).toBe('filters');
    if (starlink.action.kind === 'filters') {
      expect(starlink.action.filters.constellation).toBe('starlink');
    }

    const cosmos = tourStopById('cosmos-1408-debris')!;
    expect(cosmos.action.kind).toBe('filters');
    if (cosmos.action.kind === 'filters') {
      expect(cosmos.action.filters.family).toBe('cosmos-1408');
    }

    const gnss = tourStopById('gnss-meo')!;
    expect(gnss.action.kind).toBe('filters');
    if (gnss.action.kind === 'filters') {
      expect(gnss.action.filters.classes).toEqual(new Set(['meo']));
      expect(gnss.action.filters.types).toEqual(new Set(['payload']));
      expect(gnss.action.filters.active).toBe('active');
    }
  });

  it('dispatches ISS, 2009 replay, debris cloud, System-framed bodies, and Voyager 1 cleanly', () => {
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
    expect(d3.requestBodyView).not.toHaveBeenCalled();

    const d4 = makeDispatch(false);
    applyTourStop(tourStopById('parker-solar-probe')!, d4);
    expect(d4.selectBody).toHaveBeenCalledWith('parker-solar-probe');
    expect(d4.requestBodyView).toHaveBeenCalledWith('system');

    const d5 = makeDispatch(false);
    applyTourStop(tourStopById('saturn-system')!, d5);
    expect(d5.selectBody).toHaveBeenCalledWith('saturn');
    expect(d5.requestBodyView).toHaveBeenCalledWith('system');

    const d6 = makeDispatch(false);
    applyTourStop(tourStopById('jwst-l2')!, d6);
    expect(d6.selectBody).toHaveBeenCalledWith('jwst');
    expect(d6.requestBodyView).not.toHaveBeenCalled();
  });
});
