import { isHistorical2009Ms } from '../data/historical-2009.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useSimulationStore } from '../state/simulation-store.js';
import type { ReplayHandle } from '../ui/ReplayControl.js';

/**
 * The replay control's handle. Starting a replay by hand or leaving one ends
 * Watch's pin (spec §4); Watch's own replay goes through `usePendingView` on
 * the raw `start`, so it keeps the pair it just set.
 */
export function toReplayHandle(replay: ReplayHandle): ReplayHandle {
  const clearPair = () => useSelectionStore.getState().setWatchPair(null);
  return {
    ...replay,
    start: (atMs) => {
      clearPair();
      return replay.start(atMs);
    },
    end: () => {
      clearPair();
      if (isHistorical2009Ms(replay.atMs)) {
        useSelectionStore.getState().clearSelection();
        useSimulationStore.getState().jumpToNow();
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          if (url.searchParams.has('replay')) {
            url.searchParams.delete('replay');
            window.history.replaceState(null, '', url.toString());
          }
        }
      }
      replay.end();
    },
  };
}
