import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { InstancedMesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { sunPositionJ2000Km } from '@orcas/physics';
import { OrbitClass, type ObjectMeta } from '../../data/catalog-types.js';
import type { FrameState } from '../../simulation/frame-state.js';
import { PLACEHOLDER_RADIUS_KM } from '../object-extents.js';
import { readColorToken, readCyanToken } from '../scene-colors.js';
import { readOrbitClassColor } from '../paths/path-orbit-class-tint.js';
import { useSelectionStore } from '../../state/selection-store.js';
import { buildActiveSet, createActiveSetBuffer } from '../../simulation/active-set.js';
import { createTier1Buffer, selectTier1, TIER1_CAP } from '../lod/tier1-select.js';
import { useCameraTunables } from '../camera/camera-tunables.js';
import { LOD_BAND_PX } from '../lod/lod-band.js';
import { writeTier1ClassInstances } from './tier1-write.js';
import {
  classifyProxyShape,
  createProxyGeometry,
  PROXY_SHAPE_IDS,
  PROXY_SHAPE_INDEX,
} from './satellite-classes.js';

/** Indexed by the OrbitClass enum (LEO=0..Unknown=4) — the same order
 * TierZeroPoints.tsx's uOrbitClassColors uniform assumes (P4.D23/24). */
const ORBIT_CLASS_ORDER: readonly OrbitClass[] = [
  OrbitClass.LEO,
  OrbitClass.MEO,
  OrbitClass.GEO,
  OrbitClass.HEO,
  OrbitClass.Unknown,
];

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly objects: readonly ObjectMeta[];
  /** norad → catalogue index, for resolving selection and hover. */
  readonly byNorad: Readonly<Record<string, number>>;
  /** Written each frame so the debug panel can read membership. */
  readonly memberCountRef?: MutableRefObject<number>;
  /** Written each frame: the size of the active set (brief §G.6). */
  readonly activeCountRef?: MutableRefObject<number>;
  /** Written each frame with the SAME buffer `buildActiveSet` fills — the
   * first `activeCountRef.current` entries are the live active-set
   * catalogue indices. M1.7b's ground tracks (`renderer/paths/GroundTracks.tsx`)
   * read this rather than recomputing the active set a second time. */
  readonly activeMembersRef?: MutableRefObject<Uint32Array | null>;
  /** Catalogue indices hidden by ModelLayer once a real 3D model is ready. */
  readonly hiddenIndicesRef?: MutableRefObject<Int32Array>;
  /** Ready 3D model spheres `[xKm, yKm, zKm, radiusKm]` for suppressing co-located proxies. */
  readonly hiddenVolumesRef?: MutableRefObject<Float64Array>;
}

/**
 * Tier 1 (brief §B.4): objects large enough on screen that a point sprite
 * reads as a dot rather than an object are drawn as a low-poly satellite
 * silhouette, nadir-aligned, cross-faded against Tier 0 across a shared
 * band. The silhouette is generic and says nothing about any particular
 * object — see satellite-proxy.ts.
 *
 * A raw InstancedMesh, not drei's <Instances> — §6.1 notes <Instances>
 * needs one React element per instance, and our cap is 2,000 against a
 * realistic membership of 0–2. `mesh.count` is set per frame so the GPU
 * draws only live members; the buffer is allocated once at the cap.
 *
 * ponytail: with a 10 m assumed radius an object only reaches the 3 px
 * threshold at ~4 km, so today this tier is effectively "the object you
 * flew to". The machinery is size-driven and correct; the visual payoff
 * arrives with real per-object sizes.
 */
export function Tier1Objects({
  frameStateRef,
  objects,
  byNorad,
  memberCountRef,
  activeCountRef,
  activeMembersRef,
  hiddenIndicesRef,
  hiddenVolumesRef,
}: Props): React.ReactElement {
  const { camera, size } = useThree();
  const meshRefs = useRef<(InstancedMesh | null)[]>(Array.from({ length: PROXY_SHAPE_IDS.length }, () => null));
  const countsRef = useRef<Int32Array>(new Int32Array(PROXY_SHAPE_IDS.length));
  const members = useMemo(() => createTier1Buffer(), []);
  const activeSet = useMemo(() => createActiveSetBuffer(), []);
  const shapeByIndex = useMemo(() => {
    const arr = new Uint8Array(objects.length);
    for (let i = 0; i < objects.length; i++) {
      arr[i] = PROXY_SHAPE_INDEX[classifyProxyShape(objects[i])];
    }
    return arr;
  }, [objects]);
  // A ref, not a memo: it is mutated inside useFrame, which the React
  // compiler rightly refuses for a memoised value.
  const bandRef = useRef({ loPx: LOD_BAND_PX.loPx, hiPx: LOD_BAND_PX.hiPx });
  // The Sun for eclipse shading, recomputed only when the simulated clock
  // moves more than a minute (the Sun moves ~1° a day, so 60 s is ~0.0007°).
  const sunRef = useRef({ epochMs: Number.NaN, km: new Vector3() });
  // Selection and hover reach the frame loop through refs, kept current by a
  // vanilla subscribe outside React's render cycle — the same pattern
  // use-camera-controller.tsx uses, and the reason this component never
  // re-renders on a selection change.
  const selectedIndexRef = useRef(-1);
  const hoveredIndexRef = useRef(-1);
  // Read once — colour tokens, like every other colour in the renderer.
  const selectedColor = useMemo(() => readCyanToken(), []);
  // Instance colours tint only the diffuse term, so the shadow-side emissive is one uniform token.
  const proxyEmissive = useMemo(() => readColorToken('--text-mid', '#a6b2c6'), []);
  const orbitClassColors = useMemo(() => ORBIT_CLASS_ORDER.map((orbitClass) => readOrbitClassColor(orbitClass)), []);
  const geometries = useMemo(() => PROXY_SHAPE_IDS.map((id) => createProxyGeometry(id)), []);
  const sharedMaterial = useMemo(
    () => new MeshStandardMaterial({ roughness: 0.6, emissive: proxyEmissive, emissiveIntensity: 0.12 }),
    [proxyEmissive],
  );
  useEffect(
    () => () => {
      for (const g of geometries) g.dispose();
    },
    [geometries],
  );
  useEffect(() => () => sharedMaterial.dispose(), [sharedMaterial]);

  useEffect(() => {
    for (const mesh of meshRefs.current) {
      if (mesh) mesh.count = 0; // nothing promoted until the first frame says so
    }
  }, []);

  useEffect(() => {
    const resolve = (norad: string | null): number =>
      norad === null ? -1 : byNorad[norad] ?? -1;
    const read = (state: { selectedNorad: string | null; hoveredNorad: string | null }) => {
      selectedIndexRef.current = resolve(state.selectedNorad);
      hoveredIndexRef.current = resolve(state.hoveredNorad);
    };
    read(useSelectionStore.getState());
    return useSelectionStore.subscribe(read);
  }, [byNorad]);

  useFrame(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const frame = frameStateRef.current;
    const pixelsPerRadian = size.height / ((camera.fov * Math.PI) / 180);
    // One read per frame, shared by membership and brightness — and it is
    // the SAME store TierZeroPoints reads for its uniforms, which is what
    // keeps the two alphas summing to one while the sliders move. Mutated
    // in place rather than rebuilt: this runs 60 times a second.
    const tunables = useCameraTunables.getState();
    const band = bandRef.current;
    band.loPx = tunables.lodLoPx;
    band.hiPx = tunables.lodHiPx;

    const memberCount = selectTier1(
      {
        positions: frame.positions,
        flags: frame.flags,
        count: frame.count,
        camPosKm: camera.position,
        pixelsPerRadian,
        radiusKm: PLACEHOLDER_RADIUS_KM,
        band,
      },
      members,
    );

    const sun = sunRef.current;
    if (!(Math.abs(frame.epochMs - sun.epochMs) < 60_000)) {
      const s = sunPositionJ2000Km(new Date(frame.epochMs));
      sun.km.set(s.x, s.y, s.z);
      sun.epochMs = frame.epochMs;
    }

    const written = writeTier1ClassInstances({
      meshes: meshRefs.current,
      counts: countsRef.current,
      shapeByIndex,
      frame,
      members,
      memberCount,
      camPosKm: camera.position,
      pixelsPerRadian,
      objects,
      orbitClassColors,
      selectedColor,
      band,
      selectedIndex: selectedIndexRef.current,
      sunJ2000Km: sun.km,
      hiddenIndices: hiddenIndicesRef?.current,
      hiddenVolumes: hiddenVolumesRef?.current,
    });
    if (memberCountRef) memberCountRef.current = written;

    // ACTIVE SET = selected ∪ hovered ∪ tier 1 (brief §G.6), the full
    // 2048-cap set the ground tracks read (activeMembersRef).
    const activeCount = buildActiveSet(
      {
        tier1: members,
        tier1Count: memberCount,
        selectedIndex: selectedIndexRef.current,
        hoveredIndex: hoveredIndexRef.current,
      },
      activeSet,
    );
    if (activeCountRef) activeCountRef.current = activeCount;
    if (activeMembersRef) activeMembersRef.current = activeSet;
  });

  return (
    <>
      {PROXY_SHAPE_IDS.map((shapeId, idx) => (
        <instancedMesh
          key={shapeId}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          args={[geometries[idx], sharedMaterial, TIER1_CAP]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}
