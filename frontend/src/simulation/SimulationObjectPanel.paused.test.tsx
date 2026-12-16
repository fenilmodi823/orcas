import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from '../data/catalog-types.js';
import type { CatalogProvenance } from '../data/catalog-provenance.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { SimulationObjectPanel } from './SimulationObjectPanel.js';

vi.mock('../ui/use-detail-groups.js', () => ({ useDetailGroups: () => [] }));
vi.mock('../ui/ExportEphemerisButton.js', () => ({ ExportEphemerisButton: () => null }));

const ISS: ObjectMeta = {
  norad: '25544' as ObjectMeta['norad'],
  name: 'ISS (ZARYA)',
  objectId: '1998-067A',
  type: ObjType.Payload,
  orbitClass: OrbitClass.LEO,
  isActive: true,
  sourceType: 'live',
  source: 'celestrak',
  epochMs: Date.UTC(2026, 10, 17, 0, 0, 0),
  record: { MEAN_MOTION: 15.5, ECCENTRICITY: 0.0007, INCLINATION: 51.63 } as ObjectMeta['record'],
};

const PROVENANCE: CatalogProvenance = {
  origin: 'static',
  fetchedAtMs: Date.UTC(2026, 10, 17, 0, 0, 0),
  nowMs: Date.UTC(2026, 10, 17, 0, 0, 0),
  objectCount: 1,
  sources: ['celestrak'],
  oldestEpochMs: Date.UTC(2026, 10, 17, 0, 0, 0),
  newestEpochMs: Date.UTC(2026, 10, 17, 0, 0, 0),
};

describe('SimulationObjectPanel on a paused ?t= link (Review Focus 5)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('replaces "Computing position…" with altitude once generation advances while epochMs stays constant', () => {
    vi.useFakeTimers();
    const pausedEpoch = Date.UTC(2026, 10, 17, 12, 0, 0);
    const frameStateRef = {
      current: {
        epochMs: pausedEpoch,
        generation: 0,
        positions: new Float32Array([0, 0, 0]),
        velocities: new Float32Array([0, 0, 0]),
        flags: new Uint8Array([0]),
      },
    };
    const scene = {
      objects: [ISS],
      byNorad: { '25544': 0 },
      loop: { frameStateRef, startEpochMs: pausedEpoch },
    } as unknown as LiveSceneState;

    render(<SimulationObjectPanel scene={scene} meta={ISS} provenance={PROVENANCE} />);
    expect(screen.getByText(/Computing position/)).toBeTruthy();

    // First tick latches epochMs + generation 0.
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.getByText(/Computing position/)).toBeTruthy();

    // Positions land while paused: epochMs is UNCHANGED, only generation advances 0 -> 1.
    frameStateRef.current.positions[0] = 6798;
    frameStateRef.current.velocities[1] = 7.66;
    frameStateRef.current.generation = 1;

    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.queryByText(/Computing position/)).toBeNull();
    expect(screen.getByText('Altitude')).toBeTruthy();
  });
});
