import { create } from 'zustand';

export type EntityTarget =
  | { readonly kind: 'body'; readonly id: string }
  | { readonly kind: 'norad'; readonly norad: string };

export type CompareReferenceId = 'none' | 'astronaut' | 'bus' | 'pitch';

const EARTH_TARGET: EntityTarget = { kind: 'body', id: 'earth' };
const MOON_TARGET: EntityTarget = { kind: 'body', id: 'moon' };

export function sameEntityTarget(a: EntityTarget, b: EntityTarget): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind === 'body' && b.kind === 'body' ? a.id === b.id : a.kind === 'norad' && b.kind === 'norad' && a.norad === b.norad;
}

function fallbackCounterpart(target: EntityTarget): EntityTarget {
  return sameEntityTarget(target, EARTH_TARGET) ? MOON_TARGET : EARTH_TARGET;
}

interface ToolboxState {
  rulerOpen: boolean;
  targetA: EntityTarget;
  targetB: EntityTarget;
  compareRef: CompareReferenceId;
  setRulerOpen: (open: boolean) => void;
  toggleRuler: (seedTarget?: EntityTarget | null) => void;
  setTargetA: (target: EntityTarget) => void;
  setTargetB: (target: EntityTarget) => void;
  swapTargets: () => void;
  setCompareRef: (ref: CompareReferenceId) => void;
}

export const useToolboxStore = create<ToolboxState>((set) => ({
  rulerOpen: false,
  targetA: EARTH_TARGET,
  targetB: MOON_TARGET,
  compareRef: 'none',
  setRulerOpen: (rulerOpen) => set({ rulerOpen }),
  toggleRuler: (seedTarget) =>
    set((s) => {
      if (s.rulerOpen) return { rulerOpen: false };
      if (!seedTarget) return { rulerOpen: true };
      const nextB = sameEntityTarget(seedTarget, s.targetB) ? fallbackCounterpart(seedTarget) : s.targetB;
      return { rulerOpen: true, targetA: seedTarget, targetB: nextB };
    }),
  setTargetA: (targetA) => set({ targetA }),
  setTargetB: (targetB) => set({ targetB }),
  swapTargets: () => set((s) => ({ targetA: s.targetB, targetB: s.targetA })),
  setCompareRef: (compareRef) => set({ compareRef }),
}));
