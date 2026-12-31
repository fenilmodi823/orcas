import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS } from '../data/object-filters.js';
import { filtersFromSearch, writeFilters } from './filter-url.js';

describe('filters in the URL', () => {
  it('round-trips', () => {
    const f = {
      ...EMPTY_FILTERS,
      types: new Set(['payload'] as const),
      classes: new Set(['leo', 'geo'] as const),
      active: 'active' as const,
      perigeeKm: { min: 300, max: 800 },
      launchYear: { min: 1990, max: null },
    };
    expect(filtersFromSearch(writeFilters(new URLSearchParams(), f))).toEqual(f);
  });
  it('ignores what it cannot read, keeps the rest', () => {
    const f = filtersFromSearch(new URLSearchParams('perigee=abc&year=3000-1900&class=leo,xyz&type=payload'));
    expect(f.perigeeKm).toEqual({ min: null, max: null });
    expect(f.launchYear).toEqual({ min: null, max: null }); // min > max is unreadable
    expect([...f.classes]).toEqual(['leo']);
    expect([...f.types]).toEqual(['payload']);
  });
  it('writes nothing for empty filters', () => {
    expect(writeFilters(new URLSearchParams('t=2026-11-17T00:00:00Z'), EMPTY_FILTERS).toString()).toBe(
      't=2026-11-17T00%3A00%3A00Z',
    );
  });
  it('round-trips ?constellation=starlink and ignores unknown constellation ids', () => {
    const params = writeFilters(new URLSearchParams(), { ...EMPTY_FILTERS, constellation: 'starlink' });
    expect(params.get('constellation')).toBe('starlink');
    expect(filtersFromSearch(params).constellation).toBe('starlink');
    expect(filtersFromSearch(new URLSearchParams('constellation=bogus')).constellation).toBeNull();
  });
});
