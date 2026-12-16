import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { FrameState } from '../../simulation/frame-state.js';
import type { ObjectMeta } from '../../data/catalog-types.js';
import { isEmptyFilters, matchesFilters, type ObjectFilters } from '../../data/object-filters.js';
import { pinnedLabelNorad, useSelectionStore } from '../../state/selection-store.js';
import { featuredIndices, FEATURED_OBJECT_IDS } from '../paths/featured-norads.js';
import { LABEL_SLOT_COUNT as SLOT_COUNT, PIN_SLOT, SELECTION_SLOT } from './label-slots.js';
import { computeLabelOpacities, labelOnScreen, type LabelCandidate } from './object-label-layout.js';
import type { ObjectLabelHandle } from '../../ui/ObjectLabel.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';

/** Hard cap on simultaneously-visible non-exempt labels (P4.D28). */
const LABEL_CAP = 12;
/** Slots (label-slots.ts): one per featured object, then the selection and Watch's pinned counterpart.
 * Mirrors OrbitPaths.tsx's "static featured slots + one selection slot"
 * shape; the candidate set only changes on a selection click or when Watch
 * pins or unpins its counterpart, never per frame, so it needs no slot
 * reconciliation (renderer/paths/slot-pool.ts). */
/** Placeholder rank for an empty slot — always loses the cap ordering
 * (significance-rank.ts never produces a rank this high). */
const EMPTY_RANK = 65535;

interface MutableCandidate {
  xPx: number;
  yPx: number;
  rank: number;
  visible: boolean;
}

function makeCandidate(): MutableCandidate {
  return { xPx: 0, yPx: 0, rank: EMPTY_RANK, visible: false };
}

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
  readonly objects: readonly ObjectMeta[];
  readonly byNorad: Readonly<Record<string, number>>;
  readonly ranks: Uint16Array;
  /** Camera distance from Earth's centre — the same signal `Tier1Readout`
   * already displays. Reused as-is for the label distance fade. */
  readonly camRadiusKmRef: MutableRefObject<number>;
  /** One entry per slot (`SLOT_COUNT`), written imperatively each frame —
   * the actual `<ObjectLabel>` DOM elements live outside the Canvas in
   * SceneLabels.tsx, same cross-boundary ref pattern `points-tether.ts`
   * already uses for the hover/selection tethers. */
  readonly labelRefs: MutableRefObject<(ObjectLabelHandle | null)[]>;
}

/**
 * Label declutter (P4.D28): projects each candidate's live position,
 * computes its opacity via `object-label-layout.ts`, and writes both
 * through refs into the DOM `<ObjectLabel>` elements. Returns null — all
 * of this component's work is the side effect of the per-frame writes.
 */
export function ObjectLabels({ frameStateRef, objects, byNorad, ranks, camRadiusKmRef, labelRefs }: Props): null {
  const { camera, size } = useThree();

  const featuredBuf = useMemo(() => {
    const buf = new Uint32Array(FEATURED_OBJECT_IDS.size);
    const n = featuredIndices(objects, buf);
    return { buf, n };
  }, [objects]);

  // slotIndex[k] = catalogue index occupying label slot k, or -1 if empty.
  // Featured slots are fixed once per catalogue load; only the last
  // (selection) slot changes at runtime, inside useFrame below.
  const slotIndex = useRef(new Int32Array(SLOT_COUNT).fill(-1));
  useEffect(() => {
    const arr = slotIndex.current;
    arr.fill(-1);
    for (let k = 0; k < featuredBuf.n; k++) arr[k] = featuredBuf.buf[k];
  }, [featuredBuf]);

  const scratch = useMemo(() => new Vector3(), []);
  const world = useMemo(() => new Vector3(), []);
  // useRef, not useMemo: these entries are mutated in place every frame
  // inside useFrame below, and the React Compiler's hooks-immutability
  // rule forbids mutating a memoised value after render.
  const candidatesRef = useRef<MutableCandidate[]>(Array.from({ length: SLOT_COUNT }, makeCandidate));
  const filterCacheRef = useRef<{ filters: ObjectFilters | null; objects: readonly ObjectMeta[] | null; allow: Uint8Array }>({
    filters: null,
    objects: null,
    allow: new Uint8Array(SLOT_COUNT).fill(1),
  });

  useFrame(() => {
    const epochMs = frameStateRef.current.epochMs;
    if (epochMs <= 0) return; // the sim clock has not ticked yet

    const state = useSelectionStore.getState();
    const selectedIndex = state.selectedNorad === null ? -1 : (byNorad[state.selectedNorad] ?? -1);

    let alreadyFeatured = false;
    for (let k = 0; k < SELECTION_SLOT; k++) {
      if (slotIndex.current[k] === selectedIndex) {
        alreadyFeatured = true;
        break;
      }
    }
    slotIndex.current[SELECTION_SLOT] = selectedIndex !== -1 && !alreadyFeatured ? selectedIndex : -1;
    const pinned = pinnedLabelNorad(state);
    const pinnedIndex = pinned === null ? -1 : (byNorad[pinned] ?? -1);
    let pinFeatured = false;
    for (let k = 0; k < SELECTION_SLOT; k++) if (slotIndex.current[k] === pinnedIndex) pinFeatured = true;
    slotIndex.current[PIN_SLOT] = pinnedIndex !== -1 && !pinFeatured && pinnedIndex !== selectedIndex ? pinnedIndex : -1;

    // Cache featured-slot filter pass on filters & objects identity so useFrame never re-runs matchesFilters every frame.
    if (filterCacheRef.current.filters !== state.filters || filterCacheRef.current.objects !== objects) {
      const empty = isEmptyFilters(state.filters);
      const allow = filterCacheRef.current.allow;
      for (let k = 0; k < SELECTION_SLOT; k++) {
        const idx = slotIndex.current[k];
        allow[k] = empty || idx === -1 || matchesFilters(objects[idx], state.filters) ? 1 : 0;
      }
      filterCacheRef.current.filters = state.filters;
      filterCacheRef.current.objects = objects;
    }

    const positions = frameStateRef.current.positions;
    const widthPx = size.width;
    const heightPx = size.height;
    const candidates = candidatesRef.current;
    const allow = filterCacheRef.current.allow;
    let selectedSlot = -1;
    let pinnedSlot = -1;

    for (let k = 0; k < SLOT_COUNT; k++) {
      const idx = slotIndex.current[k];
      const candidate = candidates[k];
      if (idx === -1 || (k < SELECTION_SLOT && allow[k] === 0 && idx !== selectedIndex && idx !== pinnedIndex)) {
        candidate.visible = false;
        candidate.rank = EMPTY_RANK;
        continue;
      }
      world.set(positions[idx * 3], positions[idx * 3 + 1], positions[idx * 3 + 2]);
      scratch.copy(world).project(camera);
      // Behind the camera (z > 1, else it draws mirrored across the screen)
      // or behind the Earth: no label (B.14 — NASA Eyes labels nothing a
      // body hides). An object with no position yet sits at the origin,
      // inside the Earth, so it is hidden too.
      candidate.visible = labelOnScreen(scratch.z, camera.position, world);
      candidate.xPx = (scratch.x * 0.5 + 0.5) * widthPx;
      candidate.yPx = (1 - (scratch.y * 0.5 + 0.5)) * heightPx;
      candidate.rank = ranks[idx];
      if (idx === selectedIndex) selectedSlot = k;
      if (idx === pinnedIndex && idx !== selectedIndex) pinnedSlot = k;
    }

    const opacities = computeLabelOpacities({
      candidates: candidates as readonly LabelCandidate[],
      selectedSlot,
      pinnedSlot,
      camRadiusKm: camRadiusKmRef.current,
      cap: LABEL_CAP,
    });

    // S4 (B.21): the labels fade with the satellites past ~2 × 10⁶ km.
    const fade = layerFade(SATELLITE_LAYER_RADIUS_KM, camera.position.length());
    for (let k = 0; k < SLOT_COUNT; k++) {
      const handle = labelRefs.current[k];
      if (!handle) continue;
      const candidate = candidates[k];
      if (candidate.visible) handle.setPosition(candidate.xPx, candidate.yPx);
      handle.setOpacity(opacities[k] * fade);
    }
  });

  return null;
}
