import { create } from 'zustand';

/**
 * Camera facts other subsystems need, and the one command the dev panel
 * needs to send back.
 *
 * Kept out of `CameraSystem` itself because the system is deliberately
 * headless — it owns no React and no store — and out of `camera-tunables`
 * because these are not tunables. Written only on CHANGE, never per frame
 * (Rules.md: React state must not be updated every frame).
 */
/** NASA Eyes' camera views (CameraViewBlock): Nearby / System, and the Sun's Inner / Outer (S6b). */
/** Which scene is on screen: the Earth, or the Solar System (the camera is far from the Earth). */
export type CameraScene = 'earth' | 'solar';
export type CameraView = 'nearby' | 'system' | 'inner' | 'outer';

interface CameraStatus {
  /** True while a focus flight or an exit is playing. Picking is suppressed
   * for the duration (brief §D.3): the cursor is not aimed at anything
   * during a 2-second automatic move, so every pick in that window is a
   * GPU round trip whose answer is discarded. */
  flying: boolean;
  /** Bumped by "Reset view & tunables". A counter rather than a boolean so
   * a second press while already at rest still registers. */
  resetRequests: number;
  /** Bumped by the breadcrumb's root: NASA Eyes' home view, the Sun from above the ecliptic (S5a). */
  homeRequests: number;
  /** The view the panel shows as current: Nearby on each new selection, as NASA's `defaultSelectionIndex` 0. */
  view: CameraView;
  /** Bumped with each request, so asking for the same view again still flies. */
  viewRequests: number;
  /** True while a `requestView` has not yet been consumed by `subscribeCameraViews`. */
  viewPending: boolean;
  scene: CameraScene;
  /** Bumped by the Earth button and the logo: fly back to the opening view. */
  earthRequests: number;
  setScene(scene: CameraScene): void;
  requestEarth(): void;
  setFlying(flying: boolean): void;
  requestView(view: CameraView): void;
  setView(view: CameraView): void;
  consumeViewRequest(): void;
  requestReset(): void;
  requestHome(): void;
}

export const useCameraStatus = create<CameraStatus>((set) => ({
  flying: false,
  resetRequests: 0,
  homeRequests: 0,
  view: 'nearby',
  viewRequests: 0,
  viewPending: false,
  scene: 'earth',
  earthRequests: 0,
  setScene: (scene) => set((s) => (s.scene === scene ? s : { scene })),
  requestEarth: () => set((s) => ({ earthRequests: s.earthRequests + 1 })),
  setFlying: (flying) => set((s) => (s.flying === flying ? s : { flying })),
  requestView: (view) => set((s) => ({ view, viewRequests: s.viewRequests + 1, viewPending: true })),
  setView: (view) => set((s) => (s.view === view && !s.viewPending ? s : { view, viewPending: false })),
  consumeViewRequest: () => set((s) => (s.viewPending ? { viewPending: false } : s)),
  requestReset: () => set((s) => ({ resetRequests: s.resetRequests + 1 })),
  requestHome: () => set((s) => ({ homeRequests: s.homeRequests + 1 })),
}));
