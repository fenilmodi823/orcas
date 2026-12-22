import { create } from 'zustand';
import type { FilterClass } from './selection-store.js';

interface ViewState {
  activeFilters: ReadonlySet<FilterClass>;
  searchOpen: boolean;
  /** P4.D26, 0-100: the density slider's cut, as a percentage of the
   * catalogue (by `significance-rank.ts`'s rank order). 100 = everything,
   * matching today's behaviour with no slider at all. Session state only —
   * never persisted, same as every other view toggle here. */
  density: number;
  /** P4.D29: the `/points` debug panel's collapsed state. Session state
   * only, deliberately not `localStorage` — see the M1.7b design doc. */
  panelCollapsed: boolean;
  /** M1.7c: `OrbitClassLegend`'s dismissed state, same shape as
   * `panelCollapsed` — session only, not `localStorage`. */
  orbitClassLegendDismissed: boolean;
  /** P4.D25: debris visibility layer. Default off; only ever affects
   * `ObjType.Debris` objects, never payloads or rocket bodies. Session
   * state only, like every other view toggle here. */
  showDebris: boolean;
  /** Stage 2 (NASA Eyes §10): hide objects outside their trusted SGP4 coverage window. Default on. */
  hideExtrapolated: boolean;
  /** Phase 5 crowding heatmap: where catalogued objects crowd on screen.
   * Default off; a layer over the scene, never a change to what is
   * propagated. Not the `density` slider, which sets how many are shown. */
  showHeatmap: boolean;
  /** The OS's `prefers-reduced-motion` value, mirrored into the store so the
   * camera state machine and the renderer read one source (brief §6.5).
   * Updated live — users toggle it mid-session. */
  osPrefersReducedMotion: boolean;
  /** An in-app override. The OS setting is global; a user may want reduced
   * motion everywhere *except* here, or only here. `null` means "follow the
   * OS", which is the default: respect the OS value, never lock to it. */
  reducedMotionOverride: boolean | null;
  toggleFilter: (filterClass: FilterClass) => void;
  setOsPrefersReducedMotion: (value: boolean) => void;
  setReducedMotionOverride: (value: boolean | null) => void;
  openSearch: () => void;
  closeSearch: () => void;
  setDensity: (density: number) => void;
  toggleDebris: () => void;
  toggleHideExtrapolated: () => void;
  toggleHeatmap: () => void;
  togglePanel: () => void;
  /** Stage C: collapses/expands the selected object or body panel to its summary row. */
  togglePanelCollapsed: () => void;
  toggleOrbitClassLegend: () => void;
  setOrbitClassLegendDismissed: (dismissed: boolean) => void;
}

/** Layers, filters, camera mode — Architecture.md §5. Camera mode joins P4. */
export const useViewStore = create<ViewState>((set) => ({
  activeFilters: new Set(),
  searchOpen: false,
  density: 100,
  showDebris: false,
  hideExtrapolated: true,
  showHeatmap: false,
  panelCollapsed: false,
  orbitClassLegendDismissed: false,
  osPrefersReducedMotion: false,
  reducedMotionOverride: null,
  setOsPrefersReducedMotion: (value) => set({ osPrefersReducedMotion: value }),
  setReducedMotionOverride: (value) => set({ reducedMotionOverride: value }),
  toggleFilter: (filterClass) =>
    set((state) => {
      const next = new Set(state.activeFilters);
      if (next.has(filterClass)) {
        next.delete(filterClass);
      } else {
        next.add(filterClass);
      }
      return { activeFilters: next };
    }),
  openSearch: () => set({ searchOpen: true }),
  closeSearch: () => set({ searchOpen: false }),
  setDensity: (density) => set({ density }),
  toggleDebris: () => set((state) => ({ showDebris: !state.showDebris })),
  toggleHideExtrapolated: () => set((state) => ({ hideExtrapolated: !state.hideExtrapolated })),
  toggleHeatmap: () => set((state) => ({ showHeatmap: !state.showHeatmap })),
  togglePanel: () => set((state) => ({ panelCollapsed: !state.panelCollapsed })),
  togglePanelCollapsed: () => set((state) => ({ panelCollapsed: !state.panelCollapsed })),
  toggleOrbitClassLegend: () => set((state) => ({ orbitClassLegendDismissed: !state.orbitClassLegendDismissed })),
  setOrbitClassLegendDismissed: (dismissed) => set({ orbitClassLegendDismissed: dismissed }),
}));

/** The effective preference: the in-app override when set, else the OS. */
export function selectReducedMotion(state: ViewState): boolean {
  return state.reducedMotionOverride ?? state.osPrefersReducedMotion;
}
