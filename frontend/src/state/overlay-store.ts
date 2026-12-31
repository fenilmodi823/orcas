import { create } from 'zustand';

export type OverlayKey = 'equatorialGrid' | 'eclipticGrid' | 'altitudeShells';

export interface OverlayState {
  readonly equatorialGrid: boolean;
  readonly eclipticGrid: boolean;
  readonly altitudeShells: boolean;
  readonly toggleOverlay: (key: OverlayKey) => void;
}

export const useOverlayStore = create<OverlayState>((set) => ({
  equatorialGrid: false,
  eclipticGrid: false,
  altitudeShells: false,
  toggleOverlay: (key) => set((state) => ({ [key]: !state[key] })),
}));
