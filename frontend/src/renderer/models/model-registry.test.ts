import { describe, it, expect } from 'vitest';
import type { ModelManifest, ModelRow } from '../../data/model-manifest.js';
import { chooseMounted, MAX_MODELS, modelFor } from './model-registry.js';

const row = (id: string, kind: 'norad' | 'spacecraft' = 'norad'): ModelRow => ({
  key: kind === 'norad' ? { kind: 'norad', norad: id } : { kind: 'spacecraft', id },
  file: `/models/${id}.glb`,
  sourceUrl: 'https://example.org',
  licence: 'NASA public domain',
  credit: 'NASA',
  logo: 'none found',
  realSizeM: 10,
  realSizeCitation: 'https://example.org/facts',
  nativeLongestM: 10,
  poseAxis: [0, 1, 0],
  trianglesBefore: 1000,
  trianglesAfter: 1000,
  drawCalls: 1,
  bytesBefore: 1000,
  bytesAfter: 1000,
});

const idOf = (r: ModelRow) => (r.key.kind === 'norad' ? r.key.norad : r.key.id);

describe('model registry (Stage E Task 2)', () => {
  it('selection first, then nearest, at most three', () => {
    const S = row('S');
    const A = row('A');
    const B = row('B');
    const C = row('C');
    const chosen = chooseMounted({
      selected: S,
      near: [
        { row: A, distanceKm: 10 },
        { row: B, distanceKm: 5 },
        { row: C, distanceKm: 20 },
      ],
      mounted: [],
    });
    expect(chosen).toHaveLength(MAX_MODELS);
    expect(chosen.map(idOf)).toEqual(['S', 'B', 'A']);
  });

  it('keeps a mounted row on a tie instead of swapping', () => {
    const A = row('A');
    const B = row('B');
    const C = row('C');
    const D = row('D');
    const chosen = chooseMounted({
      selected: null,
      near: [
        { row: B, distanceKm: 5 },
        { row: A, distanceKm: 5 },
        { row: C, distanceKm: 2 },
        { row: D, distanceKm: 1 },
      ],
      mounted: [A],
    });
    expect(chosen.map(idOf)).toEqual(['D', 'C', 'A']);
  });

  it('returns null for an object with no model, and finds norad or spacecraft models', () => {
    const iss = row('25544', 'norad');
    const jwst = row('jwst', 'spacecraft');
    const manifest: ModelManifest = { version: 1, models: [iss, jwst] };
    expect(modelFor(manifest, { kind: 'norad', norad: '99999' })).toBeNull();
    expect(modelFor(manifest, { kind: 'norad', norad: '25544' })).toBe(iss);
    expect(modelFor(manifest, { kind: 'spacecraft', id: 'jwst' })).toBe(jwst);
  });
});
