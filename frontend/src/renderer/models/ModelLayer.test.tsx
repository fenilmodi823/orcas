import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Texture,
  Vector3,
} from 'three';
import { useRef } from 'react';
import type { ModelRow } from '../../data/model-manifest.js';
import type { FrameState } from '../../simulation/frame-state.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import { useViewStore } from '../../state/view-store.js';

type FrameCallback = (state: { camera: PerspectiveCamera }, delta: number) => void;
const frameCallbacks: FrameCallback[] = [];

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: FrameCallback) => {
    frameCallbacks.push(cb);
  },
  useThree: () => ({ camera: new PerspectiveCamera() }),
}));

const useGLTFMock = vi.fn();
const clearGLTFMock = vi.fn();

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign((...args: unknown[]) => useGLTFMock(...args), {
    clear: (...args: unknown[]) => clearGLTFMock(...args),
  }),
}));

import { chooseMounted, MAX_MODELS, writeHiddenIndices } from './model-registry.js';
import { ModelInstance } from './ModelInstance.js';
import { ModelErrorBoundary } from './ModelLayer.js';
import { resetActiveModelFilesForTest } from './model-lifecycle.js';

function makeRow(id: string, norad: string): ModelRow {
  return {
    key: { kind: 'norad', norad },
    file: `/models/${id}.glb`,
    realSizeM: 109,
    realSizeCitation: 'NASA ISS Facts and Figures',
    nativeLongestM: 1.09,
    poseAxis: [0, -1, 0],
    credit: 'NASA',
    licence: 'Public domain (NASA)',
    logo: 'none found',
    sourceUrl: 'https://science.nasa.gov/3d-resources/test/',
    trianglesBefore: 2000,
    trianglesAfter: 1000,
    drawCalls: 2,
    bytesBefore: 100_000,
    bytesAfter: 50_000,
  };
}

function mockSceneWithSpies() {
  const scene = new Group();
  const geometry = new BoxGeometry(1, 1, 1);
  const texture = new Texture();
  const material = new MeshStandardMaterial({ map: texture });
  const geoDispose = vi.spyOn(geometry, 'dispose');
  const matDispose = vi.spyOn(material, 'dispose');
  const texDispose = vi.spyOn(texture, 'dispose');
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);
  return { scene, mesh, geometry, material, texture, geoDispose, matDispose, texDispose };
}

function makeFrame(): FrameState {
  return {
    positions: new Float32Array([7000, 0, 0]),
    velocities: new Float32Array([0, 7.6, 0]),
    epochMs: Date.UTC(2026, 5, 1),
    count: 1,
    generation: 1,
    flags: new Uint8Array([0]),
  } as unknown as FrameState;
}

function mockMatchMedia(reduced: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: reduced && query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
}

function InstanceHarness({
  row,
  onReady,
  onDispose,
}: {
  row: ModelRow;
  onReady?: (id: string) => void;
  onDispose?: (id: string) => void;
}) {
  const frameRef = useRef<FrameState>(makeFrame());
  const scRef = useRef<SpacecraftBodies | null>(null);
  return (
    <ModelErrorBoundary>
      <ModelInstance
        row={row}
        frameStateRef={frameRef}
        byNorad={{ '25544': 0, '20580': 0, '27424': 0, '28376': 0 }}
        spacecraftRef={scRef}
        onReady={onReady ?? (() => {})}
        onDispose={onDispose ?? (() => {})}
      />
    </ModelErrorBoundary>
  );
}

describe('ModelLayer & ModelInstance', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    useGLTFMock.mockReset();
    clearGLTFMock.mockReset();
    resetActiveModelFilesForTest();
    useViewStore.setState({ reducedMotionOverride: null, osPrefersReducedMotion: false });
    mockMatchMedia(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('cap of three, oldest out, disposed, and useGLTF never enables Draco CDN', () => {
    const rowA = makeRow('a', '25544');
    const rowB = makeRow('b', '20580');
    const rowC = makeRow('c', '27424');
    const rowD = makeRow('d', '28376');

    const mounted1 = chooseMounted({ selected: rowA, near: [], mounted: [] });
    const mounted2 = chooseMounted({ selected: rowB, near: [{ row: rowA, distanceKm: 1 }], mounted: mounted1 });
    const mounted3 = chooseMounted({
      selected: rowC,
      near: [
        { row: rowA, distanceKm: 2 },
        { row: rowB, distanceKm: 1 },
      ],
      mounted: mounted2,
    });
    const mounted4 = chooseMounted({
      selected: rowD,
      near: [
        { row: rowA, distanceKm: 3 },
        { row: rowB, distanceKm: 2 },
        { row: rowC, distanceKm: 1 },
      ],
      mounted: mounted3,
    });

    expect(mounted4).toHaveLength(MAX_MODELS);
    expect(mounted4.map((r) => r.file)).toEqual([rowD.file, rowC.file, rowB.file]);

    const spyA = mockSceneWithSpies();
    useGLTFMock.mockReturnValue({ scene: spyA.scene });
    const onReady = vi.fn();
    const onDispose = vi.fn();
    const { unmount } = render(<InstanceHarness row={rowA} onReady={onReady} onDispose={onDispose} />);

    // Must pass useDraco = false so drei never hits Google's Draco CDN.
    expect(useGLTFMock).toHaveBeenCalledWith(rowA.file, false, true);
    expect(onReady).toHaveBeenCalledWith('norad 25544');

    unmount();

    expect(spyA.geoDispose).toHaveBeenCalledTimes(1);
    expect(spyA.matDispose).toHaveBeenCalledTimes(1);
    expect(spyA.texDispose).toHaveBeenCalledTimes(1);
    expect(clearGLTFMock).toHaveBeenCalledWith(rowA.file);
    expect(onDispose).toHaveBeenCalledWith('norad 25544');
  });

  it('failed load keeps the proxy and leaves hiddenIndices at -1', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    useGLTFMock.mockImplementation(() => {
      throw new Error('404 Not Found');
    });
    const row = makeRow('missing', '25544');
    const onReady = vi.fn();
    const { container } = render(<InstanceHarness row={row} onReady={onReady} />);

    expect(container.innerHTML).toBe('');
    expect(onReady).not.toHaveBeenCalled();

    const hidden = new Int32Array(MAX_MODELS).fill(-1);
    writeHiddenIndices([row], new Set(), { '25544': 7 }, hidden);
    expect(Array.from(hidden)).toEqual([-1, -1, -1]);

    // Once a row reports ready, its catalogue index is written.
    writeHiddenIndices([row], new Set(['norad 25544']), { '25544': 7 }, hidden);
    expect(Array.from(hidden)).toEqual([7, -1, -1]);
    errSpy.mockRestore();
  });

  it('no fade under reduced motion: starts at opacity 1 on the first frame', () => {
    mockMatchMedia(true);
    const spy = mockSceneWithSpies();
    useGLTFMock.mockReturnValue({ scene: spy.scene });
    const row = makeRow('iss', '25544');

    let clonedMat: MeshStandardMaterial | null = null;
    const origClone = spy.material.clone.bind(spy.material);
    vi.spyOn(spy.material, 'clone').mockImplementation(() => {
      clonedMat = origClone();
      return clonedMat;
    });

    render(<InstanceHarness row={row} />);
    expect(clonedMat).not.toBeNull();
    expect(clonedMat!.opacity).toBe(1);
    expect(clonedMat!.transparent).toBe(false);
  });

  it('fades from 0 to 1 over 250 ms when motion is enabled, then disables transparent', () => {
    mockMatchMedia(false);
    const spy = mockSceneWithSpies();
    useGLTFMock.mockReturnValue({ scene: spy.scene });
    const row = makeRow('iss', '25544');

    let clonedMat: MeshStandardMaterial | null = null;
    const origClone = spy.material.clone.bind(spy.material);
    vi.spyOn(spy.material, 'clone').mockImplementation(() => {
      clonedMat = origClone();
      return clonedMat;
    });

    render(<InstanceHarness row={row} />);
    expect(clonedMat).not.toBeNull();
    expect(clonedMat!.opacity).toBe(0);
    expect(clonedMat!.transparent).toBe(true);

    const cam = new PerspectiveCamera();
    cam.position.copy(new Vector3(7000.2, 0, 0));
    act(() => {
      for (const cb of frameCallbacks) cb({ camera: cam }, 0.3);
    });
    expect(clonedMat!.opacity).toBe(1);
    expect(clonedMat!.transparent).toBe(false);
  });
});
