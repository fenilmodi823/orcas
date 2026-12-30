import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { satrecFromOmm } from '@orcas/physics';
import type { Group } from 'three';
import type { Line2 } from 'three-stdlib';
import type { FrameState } from '../../simulation/frame-state.js';
import type { ObjectMeta } from '../../data/catalog-types.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { readOrbitClassColor } from './path-orbit-class-tint.js';
import { readColorToken, readCyanToken } from '../scene-colors.js';
import { featuredIndices, FEATURED_OBJECT_IDS } from './featured-norads.js';
import { sampleOrbitPath, DEFAULT_PATH_SAMPLES } from './orbit-path.js';
import { writePathBuffers } from './path-geometry.js';
import {
  BOOTSTRAP_COLORS,
  BOOTSTRAP_POINTS,
  FEATURED_LINE_WIDTH_PX,
  SELECTION_LINE_WIDTH_PX,
  featuredLineWidthPx,
  makeSlot,
  type PathSlot,
} from './path-slot.js';
import { writeClippedSegments } from '../live/line-clip.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';
import { patchLineMaterial } from '../live/line-trim.js';

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly objects: readonly ObjectMeta[];
  readonly byNorad: Readonly<Record<string, number>>;
}

/** Brief §F.6: resample at 0.2 Hz — never per frame. Also resample when
 * the sim clock has jumped further than RESAMPLE_EPOCH_DRIFT_MS (a scrub,
 * or a fast rate outrunning the wall-clock cadence), so the span stays
 * centred on the object. */
const RESAMPLE_INTERVAL_MS = 5_000;
const RESAMPLE_EPOCH_DRIFT_MS = 60_000;
const INIT_POSITIONS = new Float32Array(DEFAULT_PATH_SAMPLES * 3);
const _negCam = { x: 0, y: 0, z: 0 };

/**
 * Permanent orbit paths for the featured set, plus one for the current
 * selection (brief §I M1.7, §F.6). Each path is one fat line (drei
 * <Line> -> Line2), propagated through SGP4 in J2000, resampled at
 * 0.2 Hz. Featured lines are tinted by orbit class (P4.D24); the
 * selection line is --orca-cyan.
 *
 * Zero re-renders after mount — fixed JSX, every update an imperative
 * write into the Line2 geometry inside useFrame, exactly the shape of
 * Tier1Objects / TierZeroPoints. Selection arrives through a store
 * subscription into a ref.
 *
 * ponytail: one draw call per line (~15-20), well inside the §G budget
 * (Q9.3 raises it to 60). Batch into one LineSegments2 only if draw
 * calls bite at M1.8.
 *
 * Camera-relative & Float64-clipped: `positions` holds absolute J2000 km
 * in `Float64Array` from the last 0.2 Hz resample (avoiding GEO/HEO
 * Float32 quantization). Every frame, `writeClippedSegments` subtracts the
 * camera and clips near/close-up segments against the 5-plane frustum in
 * Float64 straight into `instanceStart.data.array` with zero allocations,
 * while `line.position` tracks the camera.
 */
export function OrbitPaths({ frameStateRef, objects, byNorad }: Props): React.ReactElement {
  const { camera } = useThree();

  const cyan = useMemo(() => {
    const c = readCyanToken();
    return { r: c.r, g: c.g, b: c.b };
  }, []);
  const critical = useMemo(() => {
    const c = readColorToken('--critical', '#ff3b30');
    return { r: c.r, g: c.g, b: c.b };
  }, []);

  const featuredSlots = useMemo<PathSlot[]>(() => {
    const buf = new Uint32Array(FEATURED_OBJECT_IDS.size);
    const n = featuredIndices(objects, buf);
    const slots: PathSlot[] = [];
    for (let k = 0; k < n; k++) {
      const i = buf[k];
      const c = readOrbitClassColor(objects[i].orbitClass);
      slots.push(
        makeSlot(i, objects[i].norad, satrecFromOmm(objects[i].record), { r: c.r, g: c.g, b: c.b }),
      );
    }
    return slots;
  }, [objects]);

  const groupRef = useRef<Group>(null);
  const featuredLineRefs = useRef<(Line2 | null)[]>([]);
  const selectionLineRef = useRef<Line2 | null>(null);
  const counterpartLineRef = useRef<Line2 | null>(null);

  const selectedNoradRef = useRef<string | null>(null);
  const hoveredNoradRef = useRef<string | null>(null);
  const counterpartNoradRef = useRef<string | null>(null);
  useEffect(() => {
    const read = (s: { selectedNorad: string | null; hoveredNorad: string | null; watchPair: { counterpart: string } | null }) => {
      selectedNoradRef.current = s.selectedNorad;
      hoveredNoradRef.current = s.hoveredNorad;
      counterpartNoradRef.current = s.watchPair?.counterpart ?? null;
    };
    read(useSelectionStore.getState());
    return useSelectionStore.subscribe(read);
  }, []);
  const selectedSlotRef = useRef<PathSlot | null>(null);
  const counterpartSlotRef = useRef<PathSlot | null>(null);

  function pushGeometry(line: Line2, slot: PathSlot): void {
    patchLineMaterial(line.material); // the reversed-depth near trim; a no-op after the first time
    if (line.geometry.getAttribute('instanceStart')?.count !== DEFAULT_PATH_SAMPLES - 1) {
      line.geometry.setPositions(INIT_POSITIONS);
    }
    line.geometry.setColors(slot.colors, 4);
    line.geometry.instanceCount = DEFAULT_PATH_SAMPLES - 1;
    line.frustumCulled = false; // segment buffer is updated camera-relative every frame
    line.visible = true;
    slot.drawn = true;
  }

  function applyCameraRelative(line: Line2, slot: PathSlot, camX: number, camY: number, camZ: number): void {
    _negCam.x = -camX;
    _negCam.y = -camY;
    _negCam.z = -camZ;
    writeClippedSegments(line.geometry, slot.positions, DEFAULT_PATH_SAMPLES, _negCam, camera);
    line.position.set(camX, camY, camZ);
  }

  function resampleIfDue(slot: PathSlot, line: Line2 | null, wallMs: number, epochMs: number): void {
    if (!line) return;
    const due =
      !slot.drawn ||
      wallMs - slot.lastWallMs >= RESAMPLE_INTERVAL_MS ||
      Math.abs(epochMs - slot.lastEpochMs) >= RESAMPLE_EPOCH_DRIFT_MS;
    if (!due) return;
    try {
      sampleOrbitPath({
        satrec: slot.satrec,
        record: objects[slot.index].record,
        noradId: slot.noradId,
        atMs: epochMs,
        out: slot.sample,
      });
      writePathBuffers(slot.sample, DEFAULT_PATH_SAMPLES, slot.rgb, slot.positions, slot.colors);
      pushGeometry(line, slot);
      slot.lastWallMs = wallMs;
      slot.lastEpochMs = epochMs;
    } catch {
      // Decayed / unpropagatable — hide the line, keep the object's point.
      line.visible = false;
      slot.drawn = false;
    }
  }

  useFrame(() => {
    const wallMs = performance.now();
    const epochMs = frameStateRef.current.epochMs;
    if (epochMs <= 0) return; // the sim clock has not ticked yet
    // S4 (B.21): the paths fade with the satellites as the shell shrinks onto the Earth's pixel.
    const fade = layerFade(SATELLITE_LAYER_RADIUS_KM, camera.position.length());
    if (groupRef.current) groupRef.current.visible = fade > 0;
    if (fade === 0) return;
    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;

    for (let k = 0; k < featuredSlots.length; k++) {
      const slot = featuredSlots[k];
      const line = featuredLineRefs.current[k] ?? null;
      resampleIfDue(slot, line, wallMs, epochMs);
      if (!line || !slot.drawn) continue;
      applyCameraRelative(line, slot, camX, camY, camZ);
      // Hovering the object or its label thickens its path (S1, NASA Eyes).
      line.material.linewidth = featuredLineWidthPx(slot.noradId === hoveredNoradRef.current);
      line.material.opacity = fade;
    }

    const syncDynamic = (
      norad: string | null,
      slotRef: MutableRefObject<PathSlot | null>,
      line: Line2 | null,
      rgb: { readonly r: number; readonly g: number; readonly b: number },
    ) => {
      if (norad === null) {
        slotRef.current = null;
        if (line) line.visible = false;
      } else if (slotRef.current?.noradId !== norad) {
        const i = byNorad[norad];
        slotRef.current = i === undefined ? null : makeSlot(i, norad, satrecFromOmm(objects[i].record), rgb);
        if (line) line.visible = false;
      }
      if (slotRef.current) {
        resampleIfDue(slotRef.current, line, wallMs, epochMs);
        if (line && slotRef.current.drawn) {
          applyCameraRelative(line, slotRef.current, camX, camY, camZ);
          line.material.opacity = fade;
        }
      }
    };
    syncDynamic(selectedNoradRef.current, selectedSlotRef, selectionLineRef.current, cyan);
    syncDynamic(counterpartNoradRef.current, counterpartSlotRef, counterpartLineRef.current, critical);
  });

  return (
    <group ref={groupRef}>
      {featuredSlots.map((slot, k) => (
        <Line
          key={slot.noradId}
          ref={(l) => {
            featuredLineRefs.current[k] = l as Line2 | null;
          }}
          points={BOOTSTRAP_POINTS}
          vertexColors={BOOTSTRAP_COLORS}
          lineWidth={FEATURED_LINE_WIDTH_PX}
        />
      ))}
      <Line
        ref={(l) => {
          selectionLineRef.current = l as Line2 | null;
        }}
        points={BOOTSTRAP_POINTS}
        vertexColors={BOOTSTRAP_COLORS}
        lineWidth={SELECTION_LINE_WIDTH_PX}
      />
      <Line
        ref={(l) => {
          counterpartLineRef.current = l as Line2 | null;
        }}
        points={BOOTSTRAP_POINTS}
        vertexColors={BOOTSTRAP_COLORS}
        lineWidth={SELECTION_LINE_WIDTH_PX}
      />
    </group>
  );
}
