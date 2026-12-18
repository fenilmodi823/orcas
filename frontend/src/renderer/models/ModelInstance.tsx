import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { type Group, Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { sunlitFraction, sunPositionJ2000Km } from '@orcas/physics';
import { modelKeyId, type ModelRow } from '../../data/model-manifest.js';
import type { FrameState } from '../../simulation/frame-state.js';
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
    if (idx === undefined || idx >= frame.count || frame.flags[idx] !== 0) return false;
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
 * pose, 250 ms fade-in (disabled under reduced motion), and full GPU disposal
 * on unmount.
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
  const fadeRef = useRef(reducedMotion ? 1 : 0);
  const sunRef = useRef({ epochMs: Number.NaN, km: new Vector3() });
  const fadeMsRef = useRef(MODEL_FADE_MS);

  const emissiveFloor = useMemo(() => readColorToken('--text-mid', '#a6b2c6'), []);
  const scaleKm = useMemo(() => modelScaleKm(row), [row]);
  const prepared = useMemo(
    () => prepareModelClone(gltf.scene, row.file, scaleKm, emissiveFloor, reducedMotion),
    [gltf.scene, row.file, scaleKm, emissiveFloor, reducedMotion],
  );
  const preparedRef = useRef(prepared);

  useEffect(() => {
    preparedRef.current = prepared;
    fadeRef.current = reducedMotion ? 1 : 0;
    fadeMsRef.current = readDurationMs('--motion-label-in', MODEL_FADE_MS);
  }, [prepared, reducedMotion]);

  useEffect(() => {
    const id = modelKeyId(row.key);
    retainModelFile(row.file);
    onReady(id);
    return () => {
      onDispose(id);
      releasePreparedModel(prepared, (file) => useGLTF.clear(file));
    };
  }, [row, prepared, onReady, onDispose]);

  useFrame(({ camera }, delta) => {
    const currentPrepared = preparedRef.current;
    if (fadeRef.current < 1) {
      const next = reducedMotion ? 1 : Math.min(1, fadeRef.current + (Math.max(0, delta) * 1000) / fadeMsRef.current);
      fadeRef.current = next;
      applyModelFade(currentPrepared.materials, next);
    }

    const origin = originRef.current;
    const model = modelRef.current;
    if (!origin?.position || !model?.position || !model.quaternion) return;

    const frame = frameStateRef.current;
    const ok = readObjectPositionKm(row, frame, byNorad, spacecraftRef.current, _objKm);
    origin.visible = ok;
    if (!ok) return;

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
      <group ref={modelRef}>
        <primitive object={prepared.root} />
      </group>
    </group>
  );
}
