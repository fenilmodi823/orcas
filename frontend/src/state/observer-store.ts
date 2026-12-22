import { create } from 'zustand';
import type { NamedObserver } from '../data/observer-cities.js';

interface ObserverState {
  /** Active ground observer for pass prediction & 3D Earth pin. Session-only (never localStorage). */
  observer: NamedObserver | null;
  /** Whether to draw the selected satellite's geometric horizon circle on Earth. */
  showFootprint: boolean;
  setObserver: (observer: NamedObserver | null) => void;
  toggleFootprint: () => void;
}

export const useObserverStore = create<ObserverState>((set) => ({
  observer: null,
  showFootprint: false,
  setObserver: (observer) => set({ observer }),
  toggleFootprint: () => set((s) => ({ showFootprint: !s.showFootprint })),
}));
