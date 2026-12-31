import { useEffect, useMemo, useRef, type MutableRefObject, type ReactElement } from 'react';
import { Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import type { Line2 } from 'three-stdlib';
import { usePlanetEphemerisState } from '../../data/use-planet-ephemeris.js';
import type { FrameState } from '../../simulation/frame-state.js';
import { useToolboxStore } from '../../state/toolbox-store.js';
import { writeClippedSegments } from '../live/line-clip.js';
import { readColorToken } from '../scene-colors.js';
import { createFatLine } from '../solar/orbit-line.js';
import { resolveEntityPositionKm } from './entity-kinematics.js';

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
}

const _endpoints = new Float64Array(6);
const _posA = new Vector3();
const _posB = new Vector3();
const _negCam = { x: 0, y: 0, z: 0 };

/**
 * 3D distance ruler connecting targetA and targetB in J2000 km while the NASA
 * Eyes Measure tool is open. Uses Float64 camera-relative frustum clipping and
 * zero per-frame allocations.
 */
export function DistanceRuler3D({ frameStateRef, byNorad }: Props): ReactElement {
  const ephemeris = usePlanetEphemerisState();
  const ephemerisRef = useRef(ephemeris);
  const lineRef = useRef<Line2 | null>(null);

  useEffect(() => {
    ephemerisRef.current = ephemeris;
  }, [ephemeris]);

  const lineObj = useMemo(() => {
    const color = readColorToken('--orca-cyan', '#00e5ff');
    const colours = new Float32Array([color.r, color.g, color.b, 1, color.r, color.g, color.b, 1]);
    const line = createFatLine(2, colours, 0.9, 2.0);
    line.visible = false;
    return line;
  }, []);

  useEffect(() => {
    lineRef.current = lineObj;
    return () => {
      lineRef.current = null;
      lineObj.geometry.dispose();
      lineObj.material.dispose();
    };
  }, [lineObj]);

  useFrame(({ camera, size }) => {
    const line = lineRef.current;
    if (!line) return;

    const { rulerOpen, targetA, targetB } = useToolboxStore.getState();
    if (!rulerOpen) {
      line.visible = false;
      return;
    }

    const frame = frameStateRef.current;
    const eph = ephemerisRef.current;
    const okA = resolveEntityPositionKm(targetA, frame, byNorad, eph, _posA);
    const okB = resolveEntityPositionKm(targetB, frame, byNorad, eph, _posB);
    if (!okA || !okB || _posA.distanceToSquared(_posB) <= 0) {
      line.visible = false;
      return;
    }

    line.material.resolution.set(size.width, size.height);
    _endpoints[0] = _posA.x;
    _endpoints[1] = _posA.y;
    _endpoints[2] = _posA.z;
    _endpoints[3] = _posB.x;
    _endpoints[4] = _posB.y;
    _endpoints[5] = _posB.z;
    _negCam.x = -camera.position.x;
    _negCam.y = -camera.position.y;
    _negCam.z = -camera.position.z;

    writeClippedSegments(line.geometry, _endpoints, 2, _negCam, camera);
    line.position.copy(camera.position);
    line.visible = true;
  });

  return <primitive object={lineObj} />;
}
