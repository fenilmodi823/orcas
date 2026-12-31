import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Quaternion, Texture, Vector3 } from 'three';
import type { ModelRow } from '../../data/model-manifest.js';
import { Flag, type FrameState } from '../../simulation/frame-state.js';
import { useViewStore } from '../../state/view-store.js';

type FrameCallback = (state: { camera: PerspectiveCamera }, delta: number) => void;
const frameCallbacks = new Set<FrameCallback>();

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: FrameCallback) => { frameCallbacks.add(cb); },
  useThree: () => ({ camera: new PerspectiveCamera() }),
}));

const useGLTFMock = vi.fn();
const clearGLTFMock = vi.fn();

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign((...args: unknown[]) => useGLTFMock(...args), {
    clear: (...args: unknown[]) => clearGLTFMock(...args),
  }),
}));

import { ModelInstance } from './ModelInstance.js';
import { ModelErrorBoundary } from './ModelLayer.js';
import { activeModelFileCountForTest, resetActiveModelFilesForTest } from './model-lifecycle.js';

function makeRow(key: ModelRow['key'], file: string): ModelRow {
  return {
    key,
    file,
    realSizeM: 109,
    realSizeCitation: 'https://example.org',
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

function mockScene() {
  const scene = new Group();
  const geometry = new BoxGeometry(1, 1, 1);
  const texture = new Texture();
  const material = new MeshStandardMaterial({ map: texture });
  const geoDispose = vi.spyOn(geometry, 'dispose');
  const texDispose = vi.spyOn(texture, 'dispose');
  scene.add(new Mesh(geometry, material));
  return { scene, material, geoDispose, texDispose };
}

function makeFrame(coords: number[], flag = Flag.None, velocities?: number[]): FrameState {
  return {
    positions: new Float32Array(coords),
    velocities: new Float32Array(velocities ?? new Array<number>(coords.length).fill(0)),
    epochMs: Date.UTC(2026, 5, 1),
    count: coords.length / 3,
    generation: 1,
    flags: new Uint8Array([flag]),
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

function tickFrames(camPos: Vector3, delta: number) {
  const cam = new PerspectiveCamera();
  cam.position.copy(camPos);
  act(() => { for (const cb of [...frameCallbacks]) cb({ camera: cam }, delta); });
}

describe('ModelInstance StrictMode, shared GLB & motion lifecycle', () => {
  beforeEach(() => {
    frameCallbacks.clear();
    useGLTFMock.mockReset();
    clearGLTFMock.mockReset();
    resetActiveModelFilesForTest();
    useViewStore.setState({ reducedMotionOverride: null, osPrefersReducedMotion: false });
    mockMatchMedia(false);
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('survives StrictMode double-mount and direct voyager-1 -> voyager-2 swap without disposing shared GLB', async () => {
    const voy1 = makeRow({ kind: 'spacecraft', id: 'voyager-1' }, '/models/voyager.glb');
    const voy2 = makeRow({ kind: 'spacecraft', id: 'voyager-2' }, '/models/voyager.glb');
    const spy = mockScene();
    useGLTFMock.mockReturnValue({ scene: spy.scene });
    const frameRef = { current: makeFrame([7000, 0, 0]) };
    const scRef = { current: null };

    const { rerender, unmount } = render(
      <StrictMode>
        <ModelInstance key="voyager-1" row={voy1} frameStateRef={frameRef} byNorad={{}} spacecraftRef={scRef} onReady={vi.fn()} onDispose={vi.fn()} />
      </StrictMode>,
    );
    await Promise.resolve();
    expect(activeModelFileCountForTest('/models/voyager.glb')).toBe(1);
    expect(spy.geoDispose).not.toHaveBeenCalled();
    expect(clearGLTFMock).not.toHaveBeenCalled();

    rerender(
      <StrictMode>
        <ModelInstance key="voyager-2" row={voy2} frameStateRef={frameRef} byNorad={{}} spacecraftRef={scRef} onReady={vi.fn()} onDispose={vi.fn()} />
      </StrictMode>,
    );
    await Promise.resolve();
    expect(activeModelFileCountForTest('/models/voyager.glb')).toBe(1);
    expect(spy.geoDispose).not.toHaveBeenCalled();
    expect(clearGLTFMock).not.toHaveBeenCalled();

    unmount();
    await Promise.resolve();
    expect(activeModelFileCountForTest('/models/voyager.glb')).toBe(0);
    expect(spy.geoDispose).toHaveBeenCalledTimes(1);
    expect(spy.texDispose).toHaveBeenCalledTimes(1);
    expect(clearGLTFMock).toHaveBeenCalledWith('/models/voyager.glb');
  });

  it('starts opaque under reduced motion, snaps on toggle without disposal, and waits for valid position before fading', async () => {
    const spy = mockScene();
    useGLTFMock.mockReturnValue({ scene: spy.scene });
    let clonedMat: MeshStandardMaterial | null = null;
    const origClone = spy.material.clone.bind(spy.material);
    vi.spyOn(spy.material, 'clone').mockImplementation(() => { clonedMat = origClone(); return clonedMat; });

    const row = makeRow({ kind: 'norad', norad: '25544' }, '/models/iss.glb');
    const frameRef = { current: makeFrame([0, 0, 0], Flag.None) };
    const scRef = { current: null };

    mockMatchMedia(true);
    const first = render(
      <ModelErrorBoundary>
        <ModelInstance row={row} frameStateRef={frameRef} byNorad={{ '25544': 0 }} spacecraftRef={scRef} onReady={vi.fn()} onDispose={vi.fn()} />
      </ModelErrorBoundary>,
    );
    expect(clonedMat!.opacity).toBe(1);
    expect(clonedMat!.transparent).toBe(false);
    first.unmount();
    await Promise.resolve();
    spy.geoDispose.mockClear();

    mockMatchMedia(false);
    frameCallbacks.clear();
    render(
      <ModelErrorBoundary>
        <ModelInstance row={row} frameStateRef={frameRef} byNorad={{ '25544': 0 }} spacecraftRef={scRef} onReady={vi.fn()} onDispose={vi.fn()} />
      </ModelErrorBoundary>,
    );
    expect(clonedMat!.opacity).toBe(0);
    tickFrames(new Vector3(7000.2, 0, 0), 0.5);
    expect(clonedMat!.opacity).toBe(0);

    frameRef.current = makeFrame([7000, 0, 0], Flag.None);
    tickFrames(new Vector3(7000.2, 0, 0), 0.1);
    expect(clonedMat!.opacity).toBeGreaterThan(0);
    expect(clonedMat!.opacity).toBeLessThan(1);

    act(() => useViewStore.getState().setReducedMotionOverride(true));
    await Promise.resolve();
    expect(clonedMat!.opacity).toBe(1);
    expect(clonedMat!.transparent).toBe(false);
    expect(spy.geoDispose).not.toHaveBeenCalled();
  });

  it('wires FrameState.velocities into 3-axis LVLH attitude for NORAD models', () => {
    const spy = mockScene();
    useGLTFMock.mockReturnValue({ scene: spy.scene });
    const row = makeRow({ kind: 'norad', norad: '25544' }, '/models/iss.glb');
    const frameRef = { current: makeFrame([6800, 0, 0], Flag.None, [0, 7.66, 0]) };
    const scRef = { current: null };

    const { container, unmount } = render(
      <ModelInstance row={row} frameStateRef={frameRef} byNorad={{ '25544': 0 }} spacecraftRef={scRef} onReady={vi.fn()} onDispose={vi.fn()} />,
    );
    const originEl = container.querySelector('group') as unknown as { position: Vector3 };
    const modelEl = container.querySelector('group > group') as unknown as { position: Vector3; quaternion: Quaternion };
    originEl.position = new Vector3();
    modelEl.position = new Vector3();
    modelEl.quaternion = new Quaternion();

    tickFrames(new Vector3(6800.2, 0, 0), 0.1);
    const wingA = new Vector3(1, 0, 0).applyQuaternion(modelEl.quaternion);
    const nadirA = new Vector3(0, -1, 0).applyQuaternion(modelEl.quaternion);
    expect(nadirA.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-5);

    frameRef.current = makeFrame([6800, 0, 0], Flag.None, [0, 0, 7.66]);
    tickFrames(new Vector3(6800.2, 0, 0), 0.1);
    const wingB = new Vector3(1, 0, 0).applyQuaternion(modelEl.quaternion);
    const nadirB = new Vector3(0, -1, 0).applyQuaternion(modelEl.quaternion);
    expect(nadirB.distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-5);
    expect(Math.abs(wingA.dot(wingB))).toBeLessThan(1e-5);
    unmount();
  });
});
