import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BufferAttribute, BufferGeometry, PerspectiveCamera, type Points } from 'three';
import { ObjType, OrbitClass, type ObjectMeta } from '../../data/catalog-types.js';
import { EMPTY_FILTERS } from '../../data/object-filters.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { useViewStore } from '../../state/view-store.js';
import * as pointsFilters from './points-filters.js';

const frameCallbacks: Array<() => void> = [];
vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: () => void) => {
    frameCallbacks.push(cb);
  },
  useThree: () => ({ size: { width: 1280, height: 800 }, camera: new PerspectiveCamera() }),
}));

vi.mock('./use-points-picking.js', () => ({
  usePointsPicking: () => ({
    requestPick: vi.fn(),
    pollPick: () => ({ resolved: false, hit: null }),
  }),
}));

import { TierZeroPoints } from './TierZeroPoints.js';

const OBJECTS: ObjectMeta[] = [
  {
    norad: '25544' as ObjectMeta['norad'],
    name: 'ISS (ZARYA)',
    objectId: '1998-067A',
    type: ObjType.Payload,
    orbitClass: OrbitClass.LEO,
    isActive: true,
    sourceType: 'live',
    source: 'celestrak',
    epochMs: 0,
    record: { MEAN_MOTION: 15.5, ECCENTRICITY: 0.0007, INCLINATION: 51.63 } as ObjectMeta['record'],
  },
];

describe('TierZeroPoints filter repack cadence (Review Focus 4)', () => {
  afterEach(() => {
    frameCallbacks.length = 0;
    useSelectionStore.setState({ filters: EMPTY_FILTERS, selectedNorad: null, hoveredNorad: null });
    useViewStore.setState({ activeFilters: new Set(), density: 100, showDebris: false });
    vi.restoreAllMocks();
  });

  it('repacks aFlags when filters change, and never on clock ticks', () => {
    const spy = vi.spyOn(pointsFilters, 'packFilterFlags');
    const frameStateRef = {
      current: {
        epochMs: 1_000,
        generation: 1,
        positions: new Float32Array(3),
        velocities: new Float32Array(3),
        flags: new Uint8Array(1),
      },
    };
    const pointsObjRef = { current: null as Points | null };
    // Provide a fake THREE.Points-like element so the mount effect populates geometry & material.
    const fakePoints = {
      geometry: new BufferGeometry(),
      material: null,
      visible: true,
      layers: { enable: vi.fn() },
    } as unknown as Points;
    fakePoints.geometry.setAttribute('position', new BufferAttribute(frameStateRef.current.positions, 3));

    render(
      <TierZeroPoints
        objects={OBJECTS}
        ranks={new Uint16Array([0])}
        frameStateRef={frameStateRef as never}
        tetherRef={{ current: null }}
        pickHandleRef={{ current: null }}
        pointsObjectRef={pointsObjRef}
      />,
    );

    const callsAtMount = spy.mock.calls.length;
    expect(callsAtMount).toBeGreaterThanOrEqual(1);

    // Change filters -> exactly one repack
    act(() => {
      useSelectionStore.getState().setFilters({ ...EMPTY_FILTERS, classes: new Set(['geo']) });
    });
    const callsAfterFilter = spy.mock.calls.length;
    expect(callsAfterFilter).toBe(callsAtMount + 1);

    // Advance 8 clock ticks & invoke useFrame callbacks -> zero repacks
    for (let tick = 1; tick <= 8; tick++) {
      frameStateRef.current.epochMs += 86_400_000;
      frameStateRef.current.generation += 1;
      for (const cb of frameCallbacks) cb();
    }
    expect(spy.mock.calls.length).toBe(callsAfterFilter);
  });
});
