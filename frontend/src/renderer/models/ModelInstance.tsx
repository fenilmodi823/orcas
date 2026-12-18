import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { type Group, Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { sunlitFraction, sunPositionJ2000Km } from '@orcas/physics';
import { modelKeyId, type ModelRow } from '../../data/model-manifest.js';
import { Flag, hasPosition, type FrameState } from '../../simulation/frame-state.js';
import { useReducedMotion } from '../../state/use-reduced-motion.js';
import { readColorToken } from '../scene-colors.js';
import { TIER1_ECLIPSE_FLOOR } from '../instanced/tier1-write.js';
import { SPACECRAFT } from '../solar/spacecraft.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import { antennaToEarthPose, cameraRelative, modelScaleKm, nadirPose } from './model-placement.js';
import {
  applyModelEclipse,
  applyModelFade,
  MODEL_FADE_MS,
  prepareModelClone,
  readDurationMs,
  releasePreparedModel,
  retainModelFile,
  type PreparedModel,
} from './model-lifecycle.js';

const SPACECRAFT_INDEX: ReadonlyMap<string, number> = new Map(SPACECRAFT.map((s, i) => [s.id, i]));
const _objKm = new Vector3();

export interface ModelInstanceProps {
  readonly row: ModelRow;
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
  readonly spacecraftRef: MutableRefObject<SpacecraftBodies | null>;
  readonly onReady: (id: string) => void;
  readonly onDispose: (id: string) => void;
}

function readObjectPositionKm(
  row: ModelRow,
  frame: FrameState,
  byNorad: Readonly<Record<string, number>>,
  craft: SpacecraftBodies | null,
  out: Vector3,
): boolean {
  if (row.key.kind === 'norad') {
    const idx = byNorad[row.key.norad];
    if (idx === undefined || idx >= frame.count) return false;
    if ((frame.flags[idx] & Flag.Stale) !== 0 || !hasPosition(frame, idx)) return false;
    out.set(frame.positions[idx * 3] ?? 0, frame.positions[idx * 3 + 1] ?? 0, frame.positions[idx * 3 + 2] ?? 0);
    return Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
  }
  const scIdx = SPACECRAFT_INDEX.get(row.key.id);
  if (scIdx === undefined || !craft || !craft.drawn[scIdx]) return false;
  const pos = craft.scKm[scIdx];
  if (!pos || !Number.isFinite(pos.x)) return false;
  out.copy(pos);
  return true;
}

/**
 * Renders one loaded 3D model at its real scale, camera-relative (matching
 * tier1-write's float32 precision split), with approximate nadir / Earth-pointing
 * pose, 250 ms fade-in (disabled under reduced motion), and StrictMode-safe GPU
 * disposal on unmount.
 */
export function ModelInstance({
  row,
  frameStateRef,
  byNorad,
  spacecraftRef,
  onReady,
  onDispose,
}: ModelInstanceProps): React.ReactElement {
  // useDraco = false: never fetch Draco decoders from Google's CDN; useMeshopt = true uses bundled decoder.
  const gltf = useGLTF(row.file, false, true);
  const reducedMotion = useReducedMotion();
  const originRef = useRef<Group>(null);
  const modelRef = useRef<Group>(null);
  const preparedRef = useRef<PreparedModel | null>(null);
  const reducedMotionRef = useRef(reducedMotion);
  const fadeRef = useRef(reducedMotion ? 1 : 0);
  const sunRef = useRef({ epochMs: Number.NaN, km: new Vector3() });
  const fadeMsRef = useRef(MODEL_FADE_MS);

  const emissiveFloor = useMemo(() => readColorToken('--text-mid', '#a6b2c6'), []);
  const scaleKm = useMemo(() => modelScaleKm(row), [row]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    if (reducedMotion && fadeRef.current < 1 && preparedRef.current) {
      fadeRef.current = 1;
      applyModelFade(preparedRef.current.materials, 1);
    }
  }, [reducedMotion]);

  useEffect(() => {
    const id = modelKeyId(row.key);
    const startOpaque = reducedMotionRef.current;
    const prepared = prepareModelClone(gltf.scene, row.file, scaleKm, emissiveFloor, startOpaque);
    preparedRef.current = prepared;
    fadeRef.current = startOpaque ? 1 : 0;
    fadeMsRef.current = readDurationMs('--motion-label-in', MODEL_FADE_MS);

    const host = modelRef.current;
    if (host && typeof host.add === 'function') host.add(prepared.root);

    retainModelFile(row.file);
    onReady(id);

    return () => {
      onDispose(id);
      if (host && typeof host.remove === 'function') host.remove(prepared.root);
      if (preparedRef.current === prepared) preparedRef.current = null;
      releasePreparedModel(prepared, (file) => useGLTF.clear(file));
    };
  }, [gltf.scene, row, scaleKm, emissiveFloor, onReady, onDispose]);

  useFrame(({ camera }, delta) => {
    const currentPrepared = preparedRef.current;
    if (!currentPrepared) return;

    const frame = frameStateRef.current;
    const ok = readObjectPositionKm(row, frame, byNorad, spacecraftRef.current, _objKm);
    const origin = originRef.current;
    const model = modelRef.current;
    if (origin && 'visible' in origin) origin.visible = ok;
    if (!ok) return;

    if (fadeRef.current < 1) {
      const next = reducedMotionRef.current
        ? 1
        : Math.min(1, fadeRef.current + (Math.max(0, delta) * 1000) / fadeMsRef.current);
      fadeRef.current = next;
      applyModelFade(currentPrepared.materials, next);
    }

    if (!origin?.position || !model?.position || !model.quaternion) return;

    // Parent carries the big float64 camera position; child holds the small camera-relative offset.
    origin.position.copy(camera.position);
    cameraRelative(_objKm, camera.position, model.position);

    if (row.key.kind === 'norad') {
      nadirPose(_objKm, row.poseAxis, model.quaternion);
      const sun = sunRef.current;
      if (!(Math.abs(frame.epochMs - sun.epochMs) < 60_000)) {
        const s = sunPositionJ2000Km(new Date(frame.epochMs));
        sun.km.set(s.x, s.y, s.z);
        sun.epochMs = frame.epochMs;
      }
      const lit = sunlitFraction(_objKm, sun.km);
      const shade = TIER1_ECLIPSE_FLOOR + (1 - TIER1_ECLIPSE_FLOOR) * lit;
      applyModelEclipse(currentPrepared.materials, shade);
    } else {
      antennaToEarthPose(_objKm, row.poseAxis, model.quaternion);
    }
  });

  return (
    <group ref={originRef} visible={false}>
      <group ref={modelRef} />
    </group>
  );
}
