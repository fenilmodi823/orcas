import { describe, expect, it } from 'vitest';
import { buildSearchIndex, searchIndex } from './search-index.js';

const iss = { norad: '25544', name: 'ISS (ZARYA)', objectId: '1998-067A' } as never;
const duplex = { norad: '66906', name: 'DUPLEX', objectId: '1998-067XS' } as never;
const hst = { norad: '20580', name: 'HST', objectId: '1990-037B' } as never;
const css = { norad: '48274', name: 'CSS (TIANHE-1)', objectId: '2021-035A' } as never;
const index = buildSearchIndex([duplex, iss, hst, css], [{ id: 'jwst', name: 'James Webb Space Telescope', detail: 'Spacecraft' }]);
const first = (q: string) => searchIndex(index, q).results[0]?.id;

describe('search (Stage C, Q45)', () => {
  it('finds the ISS by every form, outranking ISS deployments like 1998-067XS', () => {
    for (const q of ['iss', 'ISS (ZARYA)', 'ISS (ZARYA) ', '25544', '1998-067A', '1998-067', 'Zarya', 'International Space Station']) {
      expect(first(q), q).toBe('25544');
    }
  });
  it('finds by acronym or common name, either way round', () => {
    expect(first('Hubble')).toBe('20580');
    expect(first('HST')).toBe('20580');
    expect(first('Tiangong')).toBe('48274');
    expect(first('CSS')).toBe('48274');
    expect(first('JWST')).toBe('jwst');
    expect(first('James Webb')).toBe('jwst');
  });
  it('matches a NORAD ID by prefix, and counts every match beyond the limit', () => {
    const many = buildSearchIndex(
      Array.from({ length: 120 }, (_, i) => ({ norad: `5${i}`, name: `OBJ ${i}`, objectId: '2000-001A' }) as never),
      [],
    );
    const r = searchIndex(many, '5', 50);
    expect(r.results).toHaveLength(50);
    expect(r.total).toBe(120);
  });
  it('returns nothing for an empty query', () => {
    expect(searchIndex(index, '  ').total).toBe(0);
  });
});
