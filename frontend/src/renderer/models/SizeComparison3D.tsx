import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject, ReactElement } from 'react';
import { BufferAttribute, BufferGeometry, type Group, LineBasicMaterial, LineSegments, Quaternion, Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import type { ModelRow } from '../../data/model-manifest.js';
import type { FrameState } from '../../simulation/frame-state.js';
import { useToolboxStore } from '../../state/toolbox-store.js';
import { readColorToken } from '../scene-colors.js';
import { SPACECRAFT_INDEX } from '../solar/spacecraft.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import { cameraRelative, modelFrameRadiusKm } from './model-placement.js';
import { readModelPositionKm } from './model-registry.js';
import { SPACECRAFT_PROXY_SCALE_KM } from './spacecraft-proxy.js';
import { buildSilhouettePositionsKm, COMPARE_REFERENCES, type ActiveCompareReferenceId } from './size-silhouettes.js';

const REF_IDS: readonly ActiveCompareReferenceId[] = ['astronaut', 'bus', 'pitch'];
const _objKm = new Vector3();
const _right = new Vector3();
const _pitchTilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

export interface SizeComparison3DProps {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
  readonly spacecraftRef: MutableRefObject<SpacecraftBodies | null>;
  readonly activeModel: ModelRow | null;
  readonly activeProxyId: string | null;
}

/**
 * Renders a 1:1 real-scale wireframe reference (Astronaut, Bus, or Football Pitch)
 * beside the active 3D craft using ModelInstance's Float64 camera-relative group split.
 */
export function SizeComparison3D({
  frameStateRef,
  byNorad,
  spacecraftRef,
  activeModel,
  activeProxyId,
}: SizeComparison3DProps): ReactElement {
  const originRef = useRef<Group>(null);
  const holderRef = useRef<Group>(null);
  const linesRef = useRef<Record<ActiveCompareReferenceId, LineSegments> | null>(null);

  const bundle = useMemo(() => {
    const color = readColorToken('--orca-cyan', '#00e5ff');
    const material = new LineBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false });
    const geometries: BufferGeometry[] = [];
    const lines = {} as Record<ActiveCompareReferenceId, LineSegments>;
    for (const id of REF_IDS) {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(buildSilhouettePositionsKm(id), 3));
      const mesh = new LineSegments(geo, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      geometries.push(geo);
      lines[id] = mesh;
    }
    return { material, geometries, lines };
  }, []);

  useEffect(() => {
    linesRef.current = bundle.lines;
    return () => {
      linesRef.current = null;
      for (const geo of bundle.geometries) geo.dispose();
      bundle.material.dispose();
    };
  }, [bundle]);

  useFrame(({ camera }) => {
    const lines = linesRef.current;
    if (!lines) return;
    const origin = originRef.current;
    const holder = holderRef.current;
    const compareRef = useToolboxStore.getState().compareRef;

    let ok = false;
    let targetRadiusKm = 0;
    if (compareRef !== 'none') {
      if (activeModel !== null) {
        ok = readModelPositionKm(activeModel, frameStateRef.current, byNorad, spacecraftRef.current, _objKm);
        targetRadiusKm = modelFrameRadiusKm(activeModel);
      } else if (activeProxyId !== null) {
        const scIdx = SPACECRAFT_INDEX.get(activeProxyId);
        const craft = spacecraftRef.current;
        const pos = scIdx !== undefined && craft && craft.drawn[scIdx] ? craft.scKm[scIdx] : undefined;
        if (pos && Number.isFinite(pos.x)) {
          _objKm.copy(pos);
          targetRadiusKm = SPACECRAFT_PROXY_SCALE_KM;
          ok = true;
        }
      }
    }

    for (const id of REF_IDS) {
      lines[id].visible = ok && id === compareRef;
    }
    if (origin && 'visible' in origin) origin.visible = ok;
    if (!ok || compareRef === 'none' || !origin?.position || !holder?.position) return;

    _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const sepKm = 1.35 * targetRadiusKm + 0.65 * (COMPARE_REFERENCES[compareRef].spanM / 1000);

    origin.position.copy(camera.position);
    cameraRelative(_objKm, camera.position, holder.position).addScaledVector(_right, sepKm);

    const mesh = lines[compareRef];
    mesh.quaternion.copy(camera.quaternion);
    if (compareRef === 'pitch') mesh.quaternion.multiply(_pitchTilt);
  });

  return (
    <group ref={originRef} visible={false}>
      <group ref={holderRef}>
        <primitive object={bundle.lines.astronaut} />
        <primitive object={bundle.lines.bus} />
        <primitive object={bundle.lines.pitch} />
      </group>
    </group>
  );
}
