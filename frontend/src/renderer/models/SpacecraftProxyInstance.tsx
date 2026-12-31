import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { type Group, type Mesh, Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import type { PoseAxis } from '../../data/model-manifest.js';
import { readColorToken } from '../scene-colors.js';
import { SPACECRAFT_INDEX } from '../solar/spacecraft.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import { antennaToEarthPose, cameraRelative } from './model-placement.js';
import {
  classifyDeepSpaceProxy,
  createDeepSpaceProxyGeometry,
  SPACECRAFT_PROXY_SCALE_KM,
} from './spacecraft-proxy.js';

const _objKm = new Vector3();
const _rel = new Vector3();
const ANTENNA_AXIS: PoseAxis = [0, 0, 1];

export interface SpacecraftProxyInstanceProps {
  readonly spacecraftId: string;
  readonly spacecraftRef: MutableRefObject<SpacecraftBodies | null>;
  readonly onReady: (id: string) => void;
  readonly onDispose: (id: string) => void;
}

/**
 * Renders the mission-class procedural 3D deep-space silhouette for an
 * unmodelled Horizons spacecraft at camera-relative coordinates, with its `+Z`
 * high-gain dish or capsule nose pointed toward Earth via `antennaToEarthPose`.
 */
export function SpacecraftProxyInstance({
  spacecraftId,
  spacecraftRef,
  onReady,
  onDispose,
}: SpacecraftProxyInstanceProps): React.ReactElement {
  const originRef = useRef<Group>(null);
  const modelRef = useRef<Mesh>(null);

  const geometry = useMemo(
    () => createDeepSpaceProxyGeometry(classifyDeepSpaceProxy(spacecraftId)),
    [spacecraftId],
  );
  const spacecraftColor = useMemo(() => readColorToken('--spacecraft', '#d6dde8'), []);
  const emissiveFloor = useMemo(() => readColorToken('--text-mid', '#a6b2c6'), []);

  useEffect(() => () => {
    geometry.dispose();
  }, [geometry]);

  useEffect(() => {
    onReady(spacecraftId);
    return () => onDispose(spacecraftId);
  }, [spacecraftId, onReady, onDispose]);

  useFrame(({ camera }) => {
    const origin = originRef.current;
    const model = modelRef.current;
    const scIdx = SPACECRAFT_INDEX.get(spacecraftId);
    const craft = spacecraftRef.current;
    const pos = scIdx !== undefined && craft && craft.drawn[scIdx] ? craft.scKm[scIdx] : undefined;
    const ok = Boolean(pos && Number.isFinite(pos.x));

    if (origin && 'visible' in origin) origin.visible = ok;
    if (!ok || !pos) return;
    if (!origin?.position || !model?.position || !model.quaternion) return;

    _objKm.copy(pos);
    origin.position.copy(camera.position);
    cameraRelative(_objKm, camera.position, _rel);
    model.position.copy(_rel);
    antennaToEarthPose(_objKm, ANTENNA_AXIS, model.quaternion);
  });

  return (
    <group ref={originRef} name={`spacecraft-proxy-${spacecraftId}`} visible={false}>
      <mesh ref={modelRef} geometry={geometry} scale={SPACECRAFT_PROXY_SCALE_KM}>
        <meshStandardMaterial
          color={spacecraftColor}
          roughness={0.5}
          metalness={0.35}
          emissive={emissiveFloor}
          emissiveIntensity={0.14}
        />
      </mesh>
    </group>
  );
}
