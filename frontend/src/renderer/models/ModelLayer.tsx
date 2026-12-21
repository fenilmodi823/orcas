import { Component, Suspense, useCallback, useRef, useState } from 'react';
import type { MutableRefObject, ReactNode } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import { modelKeyId, type ModelRow } from '../../data/model-manifest.js';
import { useModelManifest } from '../../data/use-model-manifest.js';
import type { FrameState } from '../../simulation/frame-state.js';
import { useSelectionStore } from '../../state/selection-store.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import {
  chooseMounted,
  MAX_MODELS,
  modelFor,
  NEAR_FACTOR,
  readModelPositionKm,
  writeHiddenIndices,
  writeHiddenSpacecraft,
  writeHiddenVolumes,
  type NearModel,
} from './model-registry.js';
import { ModelInstance } from './ModelInstance.js';

const _pos = new Vector3();

interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
}

/**
 * Silent WebGL-safe error boundary: if a `.glb` fails to fetch or parse, renders
 * nothing so the generic proxy stays visible and the scene keeps running.
 */
export class ModelErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Intentional silent fallback to the Tier 1 / dot proxy (Stage E §2 rule 5).
  }

  render(): ReactNode {
    return this.state.hasError ? null : this.props.children;
  }
}

function sameMountedSet(a: readonly ModelRow[], b: readonly ModelRow[]): boolean {
  if (a.length !== b.length) return false;
  if (a.length === 0) return true;
  const ids = new Set(a.map((r) => modelKeyId(r.key)));
  for (const row of b) {
    if (!ids.has(modelKeyId(row.key))) return false;
  }
  return true;
}

export interface ModelLayerProps {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
  readonly spacecraftRef: MutableRefObject<SpacecraftBodies | null>;
  readonly hiddenIndicesRef: MutableRefObject<Int32Array>;
  readonly hiddenVolumesRef?: MutableRefObject<Float64Array>;
  readonly hiddenSpacecraftRef?: MutableRefObject<Set<string>>;
}

/**
 * Chooses up to MAX_MODELS (3) real 3D models each frame (selection first, then
 * near objects within NEAR_FACTOR body lengths), mounts them behind Suspense
 * and ModelErrorBoundary, and hides a satellite's Tier 1 proxy only once its
 * real model reports ready.
 */
export function ModelLayer({
  frameStateRef,
  byNorad,
  spacecraftRef,
  hiddenIndicesRef,
  hiddenVolumesRef,
  hiddenSpacecraftRef,
}: ModelLayerProps): React.ReactElement | null {
  const manifest = useModelManifest();
  const [mounted, setMounted] = useState<readonly ModelRow[]>([]);
  const mountedRef = useRef<readonly ModelRow[]>([]);
  const readyIdsRef = useRef<Set<string>>(new Set());
  const nearRef = useRef<NearModel[]>([]);

  const handleReady = useCallback((id: string) => {
    readyIdsRef.current.add(id);
  }, []);

  const handleDispose = useCallback((id: string) => {
    readyIdsRef.current.delete(id);
  }, []);

  useFrame(({ camera, size }) => {
    const hidden = hiddenIndicesRef.current;
    if (!manifest || manifest.models.length === 0) {
      hidden.fill(-1);
      hiddenVolumesRef?.current.fill(0);
      hiddenSpacecraftRef?.current.clear();
      return;
    }

    const { selectedNorad, selectedBody } = useSelectionStore.getState();
    const selected =
      selectedNorad !== null
        ? modelFor(manifest, { kind: 'norad', norad: selectedNorad })
        : selectedBody !== null
          ? modelFor(manifest, { kind: 'spacecraft', id: selectedBody })
          : null;

    const frame = frameStateRef.current;
    const craft = spacecraftRef.current;
    const near = nearRef.current;
    near.length = 0;

    for (const row of manifest.models) {
      if (!readModelPositionKm(row, frame, byNorad, craft, _pos)) continue;
      const distanceKm = camera.position.distanceTo(_pos);
      if (distanceKm <= NEAR_FACTOR * (row.realSizeM / 1000)) {
        near.push({ row, distanceKm });
      }
    }

    const next = chooseMounted({ selected, near, mounted: mountedRef.current });
    if (!sameMountedSet(mountedRef.current, next)) {
      mountedRef.current = next;
      setMounted(next);
    }

    writeHiddenIndices(mountedRef.current, readyIdsRef.current, byNorad, hidden);
    if (hiddenVolumesRef) {
      writeHiddenVolumes(mountedRef.current, readyIdsRef.current, byNorad, frame, hiddenVolumesRef.current);
    }
    if (hiddenSpacecraftRef && camera instanceof PerspectiveCamera && size) {
      const pxPerRad = size.height / ((camera.fov * Math.PI) / 180);
      writeHiddenSpacecraft(mountedRef.current, readyIdsRef.current, craft, camera.position, pxPerRad, hiddenSpacecraftRef.current);
    }
  });

  if (mounted.length === 0) return null;

  return (
    <>
      {mounted.slice(0, MAX_MODELS).map((row) => {
        const id = modelKeyId(row.key);
        return (
          <ModelErrorBoundary key={id}>
            <Suspense fallback={null}>
              <ModelInstance
                row={row}
                frameStateRef={frameStateRef}
                byNorad={byNorad}
                spacecraftRef={spacecraftRef}
                onReady={handleReady}
                onDispose={handleDispose}
              />
            </Suspense>
          </ModelErrorBoundary>
        );
      })}
    </>
  );
}
