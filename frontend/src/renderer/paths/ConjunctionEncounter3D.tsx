import { useEffect, useMemo, useRef, type MutableRefObject, type ReactElement } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Line2 } from 'three-stdlib';
import {
  HISTORICAL_2009_COSMOS_NORAD,
  HISTORICAL_2009_IRIDIUM_NORAD,
  isHistorical2009Ms,
} from '../../data/historical-2009.js';
import { hasPosition, type FrameState } from '../../simulation/frame-state.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { writeClippedSegments } from '../live/line-clip.js';
import { readColorToken } from '../scene-colors.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';
import { createFatLine } from '../solar/orbit-line.js';

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
}

const _endpoints = new Float64Array(6);
const _negCam = { x: 0, y: 0, z: 0 };

/**
 * 3D conjunction miss-vector line connecting the active watched pair (or the
 * 2009 Iridium 33 / Cosmos 2251 replay pair during its historical window).
 * Uses camera-relative Float64 frustum clipping and zero per-frame allocations.
 */
export function ConjunctionEncounter3D({ frameStateRef, byNorad }: Props): ReactElement {
  const lineHostRef = useRef<Line2 | null>(null);

  const lineObj = useMemo(() => {
    const color = readColorToken('--critical', '#ff3b30');
    const colours = new Float32Array([color.r, color.g, color.b, 1, color.r, color.g, color.b, 1]);
    const line = createFatLine(2, colours, 0.9, 2.5);
    line.visible = false;
    return line;
  }, []);

  useEffect(() => {
    lineHostRef.current = lineObj;
    return () => {
      lineHostRef.current = null;
      lineObj.geometry.dispose();
      lineObj.material.dispose();
    };
  }, [lineObj]);

  useFrame(({ camera, size }) => {
    const line = lineHostRef.current;
    if (!line) return;

    line.material.resolution.set(size.width, size.height);
    const frame = frameStateRef.current;
    const watchPair = useSelectionStore.getState().watchPair;

    let noradA: string;
    let noradB: string;
    if (watchPair !== null) {
      noradA = watchPair.follow;
      noradB = watchPair.counterpart;
    } else if (isHistorical2009Ms(frame.epochMs)) {
      noradA = HISTORICAL_2009_IRIDIUM_NORAD;
      noradB = HISTORICAL_2009_COSMOS_NORAD;
    } else {
      line.visible = false;
      return;
    }

    const idxA = byNorad[noradA];
    const idxB = byNorad[noradB];
    const fade = layerFade(SATELLITE_LAYER_RADIUS_KM, camera.position.length());
    if (
      fade <= 0 ||
      idxA === undefined ||
      idxB === undefined ||
      idxA >= frame.count ||
      idxB >= frame.count ||
      !hasPosition(frame, idxA) ||
      !hasPosition(frame, idxB)
    ) {
      line.visible = false;
      return;
    }

    const pos = frame.positions;
    const x1 = pos[idxA * 3]!;
    const y1 = pos[idxA * 3 + 1]!;
    const z1 = pos[idxA * 3 + 2]!;
    const x2 = pos[idxB * 3]!;
    const y2 = pos[idxB * 3 + 1]!;
    const z2 = pos[idxB * 3 + 2]!;
    if (
      !Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(z1) ||
      !Number.isFinite(x2) || !Number.isFinite(y2) || !Number.isFinite(z2)
    ) {
      line.visible = false;
      return;
    }

    _endpoints[0] = x1;
    _endpoints[1] = y1;
    _endpoints[2] = z1;
    _endpoints[3] = x2;
    _endpoints[4] = y2;
    _endpoints[5] = z2;
    _negCam.x = -camera.position.x;
    _negCam.y = -camera.position.y;
    _negCam.z = -camera.position.z;

    writeClippedSegments(line.geometry, _endpoints, 2, _negCam, camera);
    line.position.copy(camera.position);
    line.material.opacity = 0.9 * fade;
    line.visible = true;
  });

  return <primitive object={lineObj} />;
}
