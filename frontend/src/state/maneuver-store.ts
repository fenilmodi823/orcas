import { create } from 'zustand';

interface ManeuverState {
  /** Post-burn deflected trajectory points in J2000 km (`n * 3` floats), or null when idle. */
  readonly deflectedArcJ2000Km: Float32Array | null;
  readonly setDeflectedArc: (arc: Float32Array | null) => void;
}

/** Session-only state linking the What-If Δv sandbox UI to the 3D ManeuverArc renderer. */
export const useManeuverStore = create<ManeuverState>((set) => ({
  deflectedArcJ2000Km: null,
  setDeflectedArc: (deflectedArcJ2000Km) => set({ deflectedArcJ2000Km }),
}));
