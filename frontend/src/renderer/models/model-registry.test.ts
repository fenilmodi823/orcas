import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import type { ModelManifest, ModelRow } from '../../data/model-manifest.js';
import { Flag, type FrameState } from '../../simulation/frame-state.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import {
  chooseMounted,
  isInsideModelVolume,
  MAX_MODELS,
  MODEL_VOLUME_STRIDE,
  modelFor,
  writeHiddenSpacecraft,
  writeHiddenVolumes,
} from './model-registry.js';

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

  it('writes ready model volumes and detects co-located docked proxies without catching separate satellites', () => {
    const iss: ModelRow = { ...row('25544', 'norad'), realSizeM: 109 };
    const frame = {
      positions: new Float32Array([7000, 0, 0]),
      velocities: new Float32Array([0, 7.6, 0]),
      epochMs: 0,
      count: 1,
      generation: 1,
      flags: new Uint8Array([Flag.None]),
    } as unknown as FrameState;
    const volumes = new Float64Array(MAX_MODELS * MODEL_VOLUME_STRIDE);

    // Before ready: volume remains zeroed.
    writeHiddenVolumes([iss], new Set(), { '25544': 0 }, frame, volumes);
    expect(isInsideModelVolume(7000, 0, 0, volumes)).toBe(false);

    // Once ready: co-located docked module (0 m) and point inside 54.5 m half-span are inside; 500 m pass is outside.
    writeHiddenVolumes([iss], new Set(['norad 25544']), { '25544': 0 }, frame, volumes);
    expect(isInsideModelVolume(7000, 0, 0, volumes)).toBe(true);
    expect(isInsideModelVolume(7000.04, 0, 0, volumes)).toBe(true);
    expect(isInsideModelVolume(7000.5, 0, 0, volumes)).toBe(false);
  });

  it('hides deep-space spacecraft dot only when the 3D model is ready and large on screen', () => {
    const jwst: ModelRow = { ...row('jwst', 'spacecraft'), realSizeM: 21.197 };
    const craft = {
      scKm: Array.from({ length: 25 }, () => new Vector3(1_500_000, 0, 0)),
      drawn: Array.from({ length: 25 }, () => true),
    } as unknown as SpacecraftBodies;
    const hidden = new Set<string>();

    // Far away: dot stays visible.
    writeHiddenSpacecraft([jwst], new Set(['spacecraft jwst']), craft, new Vector3(0, 0, 0), 1400, hidden);
    expect(hidden.has('jwst')).toBe(false);

    // Close inspection: dot hides behind the 3D model.
    writeHiddenSpacecraft([jwst], new Set(['spacecraft jwst']), craft, new Vector3(1_500_000.05, 0, 0), 1400, hidden);
    expect(hidden.has('jwst')).toBe(true);
  });
});
