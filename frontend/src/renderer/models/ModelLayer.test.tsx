import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Texture, Vector3 } from 'three';
import type { ModelManifest, ModelRow } from '../../data/model-manifest.js';
import { resetModelManifestForTest } from '../../data/use-model-manifest.js';
import { Flag, type FrameState } from '../../simulation/frame-state.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { useViewStore } from '../../state/view-store.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';

type FrameCallback = (state: { camera: PerspectiveCamera; size?: { width: number; height: number } }, delta: number) => void;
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

import { SPACECRAFT_INDEX } from '../solar/spacecraft.js';
import { MAX_MODELS } from './model-registry.js';
import { ModelLayer } from './ModelLayer.js';
import { resetActiveModelFilesForTest } from './model-lifecycle.js';

function makeNoradRow(id: string, norad: string): ModelRow {
  return {
    key: { kind: 'norad', norad },
    file: `/models/${id}.glb`,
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

function makeSpacecraftRow(id: string): ModelRow {
  return {
    key: { kind: 'spacecraft', id },
    file: `/models/${id}.glb`,
    realSizeM: 21.197,
    realSizeCitation: 'https://example.org',
    nativeLongestM: 21,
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
  const matDispose = vi.spyOn(material, 'dispose');
  const texDispose = vi.spyOn(texture, 'dispose');
  scene.add(new Mesh(geometry, material));
  return { scene, geoDispose, matDispose, texDispose };
}

function makeFrame(coords: number[], flags?: number[]): FrameState {
  const count = coords.length / 3;
  return {
    positions: new Float32Array(coords),
    velocities: new Float32Array(coords.length),
    epochMs: Date.UTC(2026, 5, 1),
    count,
    generation: 1,
    flags: new Uint8Array(flags ?? Array(count).fill(Flag.None)),
  } as unknown as FrameState;
}

function LayerHarness({
  frame,
  byNorad,
  hidden,
  craft = null,
  hiddenSpacecraft,
}: {
  frame: FrameState;
  byNorad: Record<string, number>;
  hidden: Int32Array;
  craft?: SpacecraftBodies | null;
  hiddenSpacecraft?: Set<string>;
}) {
  const frameRef = useRef(frame);
  const scRef = useRef<SpacecraftBodies | null>(craft);
  const hiddenRef = useRef(hidden);
  const hiddenScRef = useRef<Set<string>>(hiddenSpacecraft ?? new Set());
  return (
    <ModelLayer
      frameStateRef={frameRef}
      byNorad={byNorad}
      spacecraftRef={scRef}
      hiddenIndicesRef={hiddenRef}
      hiddenSpacecraftRef={hiddenScRef}
    />
  );
}

function tickFrames(camPos: Vector3, delta = 0.016, size = { width: 1440, height: 900 }) {
  const cam = new PerspectiveCamera();
  cam.position.copy(camPos);
  act(() => { for (const cb of [...frameCallbacks]) cb({ camera: cam, size }, delta); });
}

describe('ModelLayer integration', () => {
  beforeEach(() => {
    frameCallbacks.clear();
    useGLTFMock.mockReset();
    clearGLTFMock.mockReset();
    resetActiveModelFilesForTest();
    resetModelManifestForTest(null);
    useSelectionStore.getState().clearSelection();
    useViewStore.setState({ reducedMotionOverride: null, osPrefersReducedMotion: false });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('mounts up to three models, evicts oldest, disposes GPU resources, and syncs hiddenIndices', async () => {
    const rows = [
      makeNoradRow('a', '10001'),
      makeNoradRow('b', '10002'),
      makeNoradRow('c', '10003'),
      makeNoradRow('d', '10004'),
    ];
    const manifest: ModelManifest = { version: 1, models: rows };
    resetModelManifestForTest(manifest);
    const spies = Object.fromEntries(rows.map((r) => [r.file, mockScene()]));
    useGLTFMock.mockImplementation((file: string) => ({ scene: spies[file]!.scene }));

    const frame = makeFrame([7003, 0, 0, 7002, 0, 0, 7001, 0, 0, 7000.1, 0, 0]);
    const byNorad = { '10001': 0, '10002': 1, '10003': 2, '10004': 3 };
    const hidden = new Int32Array(MAX_MODELS).fill(-1);

    useSelectionStore.getState().setSelected('10001' as never);
    render(<LayerHarness frame={frame} byNorad={byNorad} hidden={hidden} />);
    tickFrames(new Vector3(7000, 0, 0));
    tickFrames(new Vector3(7000, 0, 0));
    expect(useGLTFMock).toHaveBeenCalledWith('/models/a.glb', false, true);
    expect(Array.from(hidden)).toContain(0);

    act(() => useSelectionStore.getState().setSelected('10004' as never));
    tickFrames(new Vector3(7000, 0, 0));
    tickFrames(new Vector3(7000, 0, 0));
    await Promise.resolve();

    expect(Array.from(hidden).sort()).toEqual([1, 2, 3]);
    expect(spies['/models/a.glb']!.geoDispose).toHaveBeenCalledTimes(1);
    expect(spies['/models/a.glb']!.matDispose).toHaveBeenCalledTimes(1);
    expect(spies['/models/a.glb']!.texDispose).toHaveBeenCalledTimes(1);
    expect(clearGLTFMock).toHaveBeenCalledWith('/models/a.glb');
  });

  it('failed load keeps the proxy and leaves hiddenIndices at -1', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    useGLTFMock.mockImplementation(() => { throw new Error('404 Not Found'); });
    const row = makeNoradRow('missing', '25544');
    resetModelManifestForTest({ version: 1, models: [row] });
    const hidden = new Int32Array(MAX_MODELS).fill(-1);
    useSelectionStore.getState().setSelected('25544' as never);

    render(<LayerHarness frame={makeFrame([7000, 0, 0])} byNorad={{ '25544': 0 }} hidden={hidden} />);
    tickFrames(new Vector3(7000.1, 0, 0));
    tickFrames(new Vector3(7000.1, 0, 0));
    expect(Array.from(hidden)).toEqual([-1, -1, -1]);
    errSpy.mockRestore();
  });

  it('mounts SpacecraftProxyInstance for unmodelled spacecraft lucy and suppresses its dot once visible', () => {
    const jwst = makeSpacecraftRow('jwst');
    resetModelManifestForTest({ version: 1, models: [jwst] });
    const lucyPos = new Vector3(1_500_000, 0, 0);
    const scKm = Array.from({ length: SPACECRAFT_INDEX.size }, () => new Vector3(2_000_000, 0, 0));
    scKm[SPACECRAFT_INDEX.get('lucy')!]!.copy(lucyPos);
    const craft = {
      scKm,
      drawn: Array.from({ length: SPACECRAFT_INDEX.size }, () => true),
    } as unknown as SpacecraftBodies;
    const hidden = new Int32Array(MAX_MODELS).fill(-1);
    const hiddenSc = new Set<string>();

    useSelectionStore.getState().setSelectedBody('lucy');
    const { container } = render(
      <LayerHarness frame={makeFrame([])} byNorad={{}} hidden={hidden} craft={craft} hiddenSpacecraft={hiddenSc} />,
    );

    // Far away: proxy mounts, GLTF is not loaded, 2 px dot stays visible.
    tickFrames(new Vector3(0, 0, 0));
    tickFrames(new Vector3(0, 0, 0));
    expect(useGLTFMock).not.toHaveBeenCalled();
    expect(container.querySelector('[name="spacecraft-proxy-lucy"]')).not.toBeNull();
    expect(hiddenSc.has('lucy')).toBe(false);

    // Close inspection: 2 px dot is suppressed once proxy is ready and >= loPx.
    tickFrames(new Vector3(1_500_000.05, 0, 0));
    expect(hiddenSc.has('lucy')).toBe(true);

    // Deselect: proxy unmounts and dot suppression clears.
    act(() => useSelectionStore.getState().clearSelection());
    tickFrames(new Vector3(1_500_000.05, 0, 0));
    expect(container.querySelector('[name="spacecraft-proxy-lucy"]')).toBeNull();
    expect(hiddenSc.has('lucy')).toBe(false);
  });

  it('mounts ModelInstance (not SpacecraftProxyInstance) for modelled spacecraft jwst', () => {
    const jwst = makeSpacecraftRow('jwst');
    resetModelManifestForTest({ version: 1, models: [jwst] });
    const spy = mockScene();
    useGLTFMock.mockImplementation(() => ({ scene: spy.scene }));
    const scKm = Array.from({ length: SPACECRAFT_INDEX.size }, () => new Vector3(1_500_000, 0, 0));
    const craft = {
      scKm,
      drawn: Array.from({ length: SPACECRAFT_INDEX.size }, () => true),
    } as unknown as SpacecraftBodies;
    const hidden = new Int32Array(MAX_MODELS).fill(-1);
    const hiddenSc = new Set<string>();

    useSelectionStore.getState().setSelectedBody('jwst');
    const { container } = render(
      <LayerHarness frame={makeFrame([])} byNorad={{}} hidden={hidden} craft={craft} hiddenSpacecraft={hiddenSc} />,
    );

    tickFrames(new Vector3(1_500_000.05, 0, 0));
    tickFrames(new Vector3(1_500_000.05, 0, 0));
    expect(useGLTFMock).toHaveBeenCalledWith('/models/jwst.glb', false, true);
    expect(container.querySelector('[name="spacecraft-proxy-jwst"]')).toBeNull();
    expect(hiddenSc.has('jwst')).toBe(true);
  });
});
