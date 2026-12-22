import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { useFrame } from '@react-three/fiber';
import { observerPositionJ2000Km, writeHorizonFootprintJ2000Km } from '@orcas/physics';
import { hasPosition, type FrameState } from '../../simulation/frame-state.js';
import { useObserverStore } from '../../state/observer-store.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { readColorToken, readCyanToken } from '../scene-colors.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';

const FOOTPRINT_SEGMENTS = 96;
const PIN_RADIUS_KM = 65;

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly byNorad: Readonly<Record<string, number>>;
}

/**
 * 3D ground-observer overlay (Stage 5):
 * - Instantaneous geometric horizon visibility circle on Earth under the
 *   selected satellite (when `showFootprint` is enabled).
 * - Rotating Earth-fixed pin for the selected ground observer site.
 * Zero per-frame heap allocations: updates pre-allocated buffers in `useFrame`.
 */
export function HorizonFootprint({ frameStateRef, byNorad }: Props) {
  const lineHostRef = useRef<Line | null>(null);
  const pinHostRef = useRef<Mesh | null>(null);
  const positionsRef = useRef<Float32Array>(new Float32Array((FOOTPRINT_SEGMENTS + 1) * 3));
  const scratchSat = useRef({ x: 0, y: 0, z: 0 });

  const { lineObj, pinObj } = useMemo(() => {
    const geom = new BufferGeometry();
    const mat = new LineBasicMaterial({ color: readCyanToken(), transparent: true, opacity: 0.55, depthWrite: false });
    const l = new Line(geom, mat);
    l.frustumCulled = false;
    l.visible = false;

    const pinGeom = new SphereGeometry(PIN_RADIUS_KM, 12, 8);
    const pinMat = new MeshBasicMaterial({ color: readColorToken('--caution', '#ff9f0a') });
    const p = new Mesh(pinGeom, pinMat);
    p.visible = false;
    return { lineObj: l, pinObj: p };
  }, []);

  useEffect(() => {
    lineObj.geometry.setAttribute('position', new BufferAttribute(positionsRef.current, 3));
    lineHostRef.current = lineObj;
    pinHostRef.current = pinObj;
    return () => {
      lineHostRef.current = null;
      pinHostRef.current = null;
      lineObj.geometry.dispose();
      (lineObj.material as LineBasicMaterial).dispose();
      pinObj.geometry.dispose();
      (pinObj.material as MeshBasicMaterial).dispose();
    };
  }, [lineObj, pinObj]);

  useFrame(({ camera }) => {
    const line = lineHostRef.current;
    const pin = pinHostRef.current;
    if (!line || !pin) return;

    const frame = frameStateRef.current;
    const fade = layerFade(SATELLITE_LAYER_RADIUS_KM, camera.position.length());
    const { observer, showFootprint } = useObserverStore.getState();

    if (observer && frame.epochMs > 0 && fade > 0) {
      const p = observerPositionJ2000Km(observer, new Date(frame.epochMs));
      pin.position.set(p.x, p.y, p.z);
      pin.visible = true;
    } else {
      pin.visible = false;
    }

    const norad = useSelectionStore.getState().selectedNorad;
    const idx = norad !== null ? byNorad[norad] : undefined;
    if (!showFootprint || fade <= 0 || idx === undefined || idx >= frame.count || !hasPosition(frame, idx)) {
      line.visible = false;
      return;
    }

    const sat = scratchSat.current;
    sat.x = frame.positions[idx * 3] ?? 0;
    sat.y = frame.positions[idx * 3 + 1] ?? 0;
    sat.z = frame.positions[idx * 3 + 2] ?? 0;
    const ok = writeHorizonFootprintJ2000Km(sat, FOOTPRINT_SEGMENTS, positionsRef.current);
    line.visible = ok;
    if (ok) {
      (line.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
      (line.material as LineBasicMaterial).opacity = 0.55 * fade;
    }
  });

  return (
    <>
      <primitive object={lineObj} />
      <primitive object={pinObj} />
    </>
  );
}
