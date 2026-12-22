import { useRef, useState } from 'react';
import type { MutableRefObject, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { TierZeroPoints } from '../points/TierZeroPoints.js';
import { Tier1Objects } from '../instanced/Tier1Objects.js';
import { ModelLayer } from '../models/ModelLayer.js';
import { ModelEnvironment } from '../models/ModelEnvironment.js';
import { MAX_MODELS, MODEL_VOLUME_STRIDE } from '../models/model-registry.js';
import type { SpacecraftBodies } from '../solar/spacecraft-bodies.js';
import { OrbitPaths } from '../paths/OrbitPaths.js';
import { HorizonFootprint } from '../paths/HorizonFootprint.js';
import { ManeuverArc } from '../paths/ManeuverArc.js';
import { GroundTracks } from '../paths/GroundTracks.js';
import { ObjectLabels } from '../points/ObjectLabels.js';
import { StarSky } from '../sky/StarSky.js';
import { EarthSunMoon } from '../earth/EarthSunMoon.js';
import { BodyLabels, type BodyLabelRefs } from '../earth/BodyLabels.js';
import { DensityHeatmap } from '../density/DensityHeatmap.js';
import { isClickNotDrag } from '../points/points-pick-schedule.js';
import { classifyOrbitClass } from '../points/points-filters.js';
import { useCameraController } from '../camera/use-camera-controller.js';
import { useContextLoss } from '../use-context-loss.js';
import { ObjectTether } from '../../ui/ObjectTether.js';
import { PanelErrorBoundary } from '../../ui/PanelErrorBoundary.js';
import { useSelectionStore } from '../../state/selection-store.js';
import type { FrameState } from '../../simulation/frame-state.js';
import type { LiveSceneState } from './use-live-scene.js';
import { SceneLabels } from './SceneLabels.js';
import './LiveScene.css';

// R_GEO — matches the camera rig's default radius so the first frame does not jump.
const CAMERA_DISTANCE_KM = 42_164;

/** Runs the real camera system inside the R3F context (needs useThree/useFrame). */
function CameraController({
  frameStateRef,
  byNorad,
  canvasContainerRef,
  radiusKmRef,
  targetDistanceKmRef,
}: {
  frameStateRef: MutableRefObject<FrameState>;
  byNorad: Readonly<Record<string, number>>;
  canvasContainerRef: MutableRefObject<HTMLElement | null>;
  radiusKmRef: MutableRefObject<number>;
  targetDistanceKmRef: MutableRefObject<number>;
}) {
  useCameraController({ frameStateRef, byNorad, canvasContainerRef, radiusKmRef, targetDistanceKmRef });
  return null;
}

function toCanvasPixels(event: { clientX: number; clientY: number }, canvas: HTMLCanvasElement) {
  const rect = canvas.getBoundingClientRect();
  return { px: event.clientX - rect.left, py: event.clientY - rect.top };
}

/**
 * The live catalogue scene — the one renderer, used by `/` and by the
 * `/points` debug route alike (M1.9: "everything wired into the real route").
 * Everything inside `<Canvas>` plus the HTML overlays that track it: tethers,
 * labels, and the context-loss notice. Route chrome is the caller's.
 *
 * `canvasChildren` lets a route add inside-the-Canvas extras (the perf probe)
 * without this component knowing about them.
 */
export function LiveScene({ scene, canvasChildren }: { scene: LiveSceneState; canvasChildren?: ReactNode }) {
  const { objects, byNorad, loop, ranks, featuredNames, featuredNorads, resolvedHovered, resolvedSelected } = scene;
  const selectedMeta = scene.selectedObjectMeta;
  // Each ref gets its own binding rather than being read off a bag during
  // render: passing `viewportRef` to a `ref=` attribute teaches the compiler
  // the bag holds refs, and it then treats every `refs.x` read as a render-
  // time ref access. Individual bindings are what the original code had.
  const {
    pointsHandleRef,
    tetherRef,
    selectedTetherRef,
    labelRefs,
    viewportRef,
    tier1CountRef,
    activeCountRef,
    activeMembersRef,
    camRadiusKmRef,
    camTargetDistanceKmRef,
    tierZeroObjectRef,
  } = scene.refs;
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const contextLoss = useContextLoss(canvasEl);
  const pointerDownRef = useRef<{ px: number; py: number } | null>(null);
  const bodyLabelsRef = useRef<BodyLabelRefs>({ sun: null, moon: null, planets: [], moons: [], spacecraft: [], lagrange: [] });
  const spacecraftRef = useRef<SpacecraftBodies | null>(null);
  const hiddenModelIndicesRef = useRef<Int32Array>(new Int32Array(MAX_MODELS).fill(-1));
  const hiddenModelVolumesRef = useRef<Float64Array>(new Float64Array(MAX_MODELS * MODEL_VOLUME_STRIDE));
  const hiddenSpacecraftRef = useRef<Set<string>>(new Set());
  const hoveredNorad = useSelectionStore((state) => state.hoveredNorad);
  const setSelected = useSelectionStore((state) => state.setSelected);

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const canvas = event.currentTarget.querySelector('canvas');
    if (!canvas || !pointsHandleRef.current) return;
    const { px, py } = toCanvasPixels(event, canvas);
    pointsHandleRef.current.requestPick(px, py);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const canvas = event.currentTarget.querySelector('canvas');
    if (!canvas) return;
    pointerDownRef.current = toCanvasPixels(event, canvas);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const canvas = event.currentTarget.querySelector('canvas');
    const down = pointerDownRef.current;
    if (!canvas || !down) return;
    const up = toCanvasPixels(event, canvas);
    pointerDownRef.current = null;
    if (!isClickNotDrag(down.px, down.py, up.px, up.py)) return; // brief §D.5
    setSelected(hoveredNorad);
  }

  return (
    <div
      ref={viewportRef}
      className="live-scene"
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <PanelErrorBoundary label="3D scene">
        {/* dpr={[1, 2]} matches the Math.min(window.devicePixelRatio, 2) point-size math in TierZeroPoints.tsx / StarSky.tsx; per-tier DPR (brief §6.2) is a deliberate follow-up — it would desync those uniforms and needs live point-size verification. */}
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [CAMERA_DISTANCE_KM, 0, 0], fov: 35 }}
          // P7.D2: reversed float depth, so a metre-scale near plane and the
          // Moon at 400,000 km share one depth buffer. three falls back to the
          // ordinary buffer where EXT_clip_control is missing. Since r187
          // three keeps renderOrder under it by itself, so no custom sort
          // (three-render-order.test.ts; r185–r186 needed one).
          gl={{ reversedDepthBuffer: true }}
          onCreated={({ gl }) => {
            setCanvasEl(gl.domElement);
          }}
        >
          {/* ⚠️ ORDER IS LOAD-BEARING. R3F runs useFrame callbacks in mount
              order, so CameraController must come FIRST: everything below
              projects world positions with `camera`, and one frame of stale
              camera is not a rounding error up close. In object mode the
              camera sits ~82 m from a target moving 7.66 km/s, so it
              translates ~127 m per frame — further than the whole viewing
              distance. Mounted last (as it was), the selected object's
              tether was computed against the previous frame's camera and
              flung hundreds of pixels off-screen every frame, which read as
              the name flickering. Invisible when zoomed out, because 127 m
              against thousands of km is nothing. */}
          <CameraController
            frameStateRef={loop.frameStateRef}
            byNorad={byNorad}
            canvasContainerRef={viewportRef as unknown as MutableRefObject<HTMLElement | null>}
            radiusKmRef={camRadiusKmRef}
            targetDistanceKmRef={camTargetDistanceKmRef}
          />
          {/* After CameraController: OrbitPaths reads nothing from the
              camera, but keeping every projection consumer downstream of
              the controller is the load-bearing order M1.7a established. */}
          <OrbitPaths frameStateRef={loop.frameStateRef} objects={objects} byNorad={byNorad} />
          <HorizonFootprint frameStateRef={loop.frameStateRef} byNorad={byNorad} />
          <ManeuverArc />
          <StarSky />
          {/* A faint ambient only: the night side stays dark (brief §F.1). */}
          <ambientLight intensity={0.08} />
          <ModelEnvironment />
          <EarthSunMoon frameStateRef={loop.frameStateRef} labelsRef={bodyLabelsRef} spacecraftRef={spacecraftRef} hiddenSpacecraftRef={hiddenSpacecraftRef} />
          {/* After EarthSunMoon (spacecraftRef) and before TierZeroPoints / Tier1Objects (read hidden refs same frame). */}
          <ModelLayer frameStateRef={loop.frameStateRef} byNorad={byNorad} spacecraftRef={spacecraftRef} hiddenIndicesRef={hiddenModelIndicesRef} hiddenVolumesRef={hiddenModelVolumesRef} hiddenSpacecraftRef={hiddenSpacecraftRef} />
          <TierZeroPoints
            objects={objects}
            ranks={ranks}
            frameStateRef={loop.frameStateRef}
            tetherRef={tetherRef}
            selectedTetherRef={selectedTetherRef}
            pickHandleRef={pointsHandleRef}
            pointsObjectRef={tierZeroObjectRef}
            hiddenVolumesRef={hiddenModelVolumesRef}
          />
          <DensityHeatmap pointsObjectRef={tierZeroObjectRef} />
          <Tier1Objects
            frameStateRef={loop.frameStateRef}
            objects={objects}
            byNorad={byNorad}
            memberCountRef={tier1CountRef}
            activeCountRef={activeCountRef}
            activeMembersRef={activeMembersRef}
            hiddenIndicesRef={hiddenModelIndicesRef}
            hiddenVolumesRef={hiddenModelVolumesRef}
          />
          {/* After Tier1Objects: reads the active set it just wrote into
              activeMembersRef this same frame. */}
          <GroundTracks
            frameStateRef={loop.frameStateRef}
            objects={objects}
            byNorad={byNorad}
            activeMembersRef={activeMembersRef}
            activeCountRef={activeCountRef}
          />
          <ObjectLabels
            frameStateRef={loop.frameStateRef}
            objects={objects}
            byNorad={byNorad}
            ranks={ranks}
            camRadiusKmRef={camRadiusKmRef}
            labelRefs={labelRefs}
          />
          {canvasChildren}
        </Canvas>
      </PanelErrorBoundary>
      {contextLoss.lost && (
        /* Rules.md's error table: never a black canvas. The scene stays
           mounted and repaints itself once the GPU hands the context back,
           so this says what is happening instead of forcing a reload. */
        <p className="live-scene__context-lost" role="status">
          The graphics context was lost — usually the browser reclaiming GPU memory. The view will return on its own.
        </p>
      )}
      {/* Name and class from the catalogue, which needs no position: on a cold
          start the resolve is null and nothing re-renders once it isn't. */}
      <ObjectTether
        ref={selectedTetherRef}
        name={selectedMeta?.name ?? ''}
        orbitClass={selectedMeta ? (classifyOrbitClass(selectedMeta) ?? 'unknown') : 'unknown'}
        altitudeKm={resolvedSelected?.altitudeKm ?? 0}
        selected
      />
      <ObjectTether
        ref={tetherRef}
        name={resolvedHovered?.name ?? ''}
        orbitClass={resolvedHovered?.orbitClass ?? 'unknown'}
        altitudeKm={resolvedHovered?.altitudeKm ?? 0}
      />
      <SceneLabels
        labelRefs={labelRefs}
        objects={objects}
        byNorad={byNorad}
        featuredNames={featuredNames}
        featuredNorads={featuredNorads}
        selectedName={selectedMeta?.name ?? ''}
      />
      <BodyLabels labelsRef={bodyLabelsRef} />
    </div>
  );
}
