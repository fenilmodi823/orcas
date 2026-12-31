import { useEffect, useState } from 'react';
import type { Conjunction } from '../data/conjunction-client.js';
import type { CatalogProvenance } from '../data/catalog-provenance.js';
import type { NoradId } from '../data/catalog-types.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { useSelectionStore } from '../state/selection-store.js';
import { effectiveRate, useSimulationStore } from '../state/simulation-store.js';
import { ConjunctionWarning, type ConjunctionWarningProps } from '../ui/ConjunctionWarning.js';
import { watchTarget } from '../ui/conjunction-warning.js';
import type { ReplayHandle } from '../ui/ReplayControl.js';
import { useConjunctionWarning, type WarningView } from '../ui/use-conjunction-warning.js';
import type { PendingView } from './use-pending-view.js';
import { useSimulationClock } from './use-simulation-clock.js';
import { goThereView, watchView } from './warning-views.js';

interface Props {
  readonly scene: LiveSceneState;
  readonly provenance: CatalogProvenance;
  readonly replay: ReplayHandle;
  readonly requestView: (view: PendingView, replayAtMs: number) => Promise<boolean>;
  /** Tells the status window which state the warning is in (it marks itself critical for a due pass). */
  readonly onKind?: (kind: WarningView['kind']) => void;
}

/** Wires the warning to the clock, the selection and the replay. Owns the 4 Hz clock read, so its re-renders stay here. */
export function SimulationWarning({ scene, provenance, replay, requestView, onKind }: Props) {
  const simulationMs = useSimulationClock(scene.loop).getTime();
  const rate = useSimulationStore((s) => (s.playing ? effectiveRate(s) : 0));
  // Go there keeps the stored rate even while paused (spec §3.3); the warning's lead window wants 0 then.
  const storedRate = useSimulationStore(effectiveRate);
  const selectedNorad = useSelectionStore((s) => s.selectedNorad);
  const setWatchPair = useSelectionStore((s) => s.setWatchPair);
  const { view, dismiss } = useConjunctionWarning(selectedNorad, simulationMs, rate);
  useEffect(() => { onKind?.(view.kind); }, [view.kind, onKind]);
  const [failed, setFailed] = useState(false);
  const run = view.kind === 'message' || view.kind === 'idle' ? view.run : null;

  const request = (next: PendingView, onFail?: () => void) => {
    if (!run) return;
    void requestView(next, run.windowStartMs).then((ok) => {
      setFailed(!ok);
      if (!ok) onFail?.();
    });
  };
  const watch = (c: Conjunction) => {
    const { follow, counterpart } = watchTarget(c, selectedNorad);
    setWatchPair({ follow: follow.noradId as NoradId, counterpart: counterpart.noradId as NoradId });
    request(watchView(c, selectedNorad), () => setWatchPair(null));
  };

  let bplanePair: ConjunctionWarningProps['bplanePair'] = null;
  if (view.kind === 'message') {
    const c = view.pick.conjunction;
    const pIdx = scene.byNorad[c.primary.noradId];
    const sIdx = scene.byNorad[c.secondary.noradId];
    const primaryOmm = pIdx !== undefined ? scene.objects[pIdx]?.record : undefined;
    const secondaryOmm = sIdx !== undefined ? scene.objects[sIdx]?.record : undefined;
    if (primaryOmm && secondaryOmm) {
      bplanePair = {
        primaryOmm,
        secondaryOmm,
        primaryNorad: c.primary.noradId,
        secondaryNorad: c.secondary.noradId,
        tcaMs: c.tcaMs,
        hbrKm: c.hardBodyRadiusKm,
        aspectRatio: c.aspectRatio,
      };
    }
  }

  return (
    <ConjunctionWarning
      view={view}
      simulationMs={simulationMs}
      wallNowMs={provenance.nowMs}
      onWatch={watch}
      onGoThere={() => {
        if (run) request(goThereView(run, storedRate));
      }}
      onDismiss={dismiss}
      error={failed ? replay.error : null}
      bplanePair={bplanePair}
    />
  );
}
