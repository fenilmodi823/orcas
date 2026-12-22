import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Line, LineDashedMaterial } from 'three';
import { useFrame } from '@react-three/fiber';
import { useManeuverStore } from '../../state/maneuver-store.js';
import { readColorToken } from '../scene-colors.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';

/**
 * 3D deflected post-burn orbit arc for the Stage 6 What-If Δv sandbox.
 * Uploads the J2000 km Float32Array from `useManeuverStore` only when the arc
 * reference changes — zero per-frame allocations.
 */
export function ManeuverArc() {
  const lineHostRef = useRef<Line | null>(null);
  const uploadedArcRef = useRef<Float32Array | null>(null);

  const lineObj = useMemo(() => {
    const geom = new BufferGeometry();
    const mat = new LineDashedMaterial({
      color: readColorToken('--caution', '#ff9f0a'),
      dashSize: 180,
      gapSize: 90,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const line = new Line(geom, mat);
    line.frustumCulled = false;
    line.visible = false;
    return line;
  }, []);

  useEffect(() => {
    lineHostRef.current = lineObj;
    return () => {
      lineHostRef.current = null;
      uploadedArcRef.current = null;
      lineObj.geometry.dispose();
      (lineObj.material as LineDashedMaterial).dispose();
    };
  }, [lineObj]);

  useFrame(({ camera }) => {
    const line = lineHostRef.current;
    if (!line) return;

    const arc = useManeuverStore.getState().deflectedArcJ2000Km;
    const fade = layerFade(SATELLITE_LAYER_RADIUS_KM, camera.position.length());
    if (!arc || arc.length < 6 || fade <= 0) {
      line.visible = false;
      return;
    }

    if (uploadedArcRef.current !== arc) {
      line.geometry.setAttribute('position', new BufferAttribute(arc, 3));
      line.geometry.computeBoundingSphere();
      line.computeLineDistances();
      uploadedArcRef.current = arc;
    }

    line.visible = true;
    (line.material as LineDashedMaterial).opacity = 0.9 * fade;
  });

  return <primitive object={lineObj} />;
}
