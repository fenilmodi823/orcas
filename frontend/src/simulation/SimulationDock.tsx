import { useCallback, useMemo } from 'react';
import type { CatalogProvenance } from '../data/catalog-provenance.js';
import type { NoradId } from '../data/catalog-types.js';
import { presentMs } from '../data/site-mode.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { countByOrbitClass } from '../renderer/points/points-filters.js';
import { isBodyId } from '../renderer/solar/bodies.js';
import { TimeDock } from '../ui/TimeDock.js';
import { DataProvenance } from '../ui/DataProvenance.js';
import { CoverageToggle } from '../ui/CoverageToggle.js';
import { DebrisToggle } from '../ui/DebrisToggle.js';
import { HeatmapToggle } from '../ui/HeatmapToggle.js';
import { ReplayControl, type ReplayHandle } from '../ui/ReplayControl.js';
import { DensitySlider } from '../ui/DensitySlider.js';
import { useSelectionStore } from '../state/selection-store.js';
import { effectiveRate, useSimulationStore } from '../state/simulation-store.js';
import { useSimulationClock } from './use-simulation-clock.js';
import { clampToRange, type TimeRange } from './coverage.js';
import { useEdgeStop } from './use-edge-stop.js';
import { useApplyInitialView, useWriteViewUrl } from './use-view-url.js';
import type { PendingView } from './use-pending-view.js';

/** Owns the slow display clock, so its re-renders stay inside the dock. */
export interface SimulationDockProps {
  readonly scene: LiveSceneState;
  readonly provenance: CatalogProvenance;
  readonly replay: ReplayHandle;
  readonly range: TimeRange | null;
  readonly takeInitialView: () => PendingView | null;
  readonly viewRequest: number;
  readonly onReplay2009: () => void;
}

export function SimulationDock({ scene, provenance, replay, range, takeInitialView, viewRequest, onReplay2009 }: SimulationDockProps) {
  const { objects, loop } = scene;
  const currentTime = useSimulationClock(loop);
  const playing = useSimulationStore((s) => s.playing);
  const rate = useSimulationStore((s) => effectiveRate(s));
  const togglePlaying = useSimulationStore((s) => s.togglePlaying);
  const stepRate = useSimulationStore((s) => s.stepRate);

  const counts = useMemo(() => countByOrbitClass(objects), [objects]);
  // The scrubber's end-stops are the union of every object's coverage
  // (brief §E.5): past them there is genuinely no data.
  const rangeStart = new Date(range?.startMs ?? currentTime.getTime());
  const rangeEnd = new Date(range?.endMs ?? currentTime.getTime());
  const scrubTo = useCallback(
    (epochMs: number) => loop.scrubTo(range ? clampToRange(epochMs, range) : epochMs),
    [loop, range],
  );
  // Stop at the edge of the data and say so; typed times jump and pause (S1).
  const edge = useEdgeStop(currentTime.getTime(), playing, range, scrubTo);
  // The view lives in the address bar, as in NASA Eyes (S1).
  const selected = useSelectionStore((s) => s.selectedNorad ?? s.selectedBody ?? s.requestedObject);
  const objectFilters = useSelectionStore((s) => s.filters);
  const searchQuery = useSelectionStore((s) => s.searchQuery);
  const setSelected = useSelectionStore((s) => s.setSelected);
  const setSelectedBody = useSelectionStore((s) => s.setSelectedBody);
  const setRequestedObject = useSelectionStore((s) => s.setRequestedObject);
  const select = useCallback(
    (id: string) => {
      if (isBodyId(id)) setSelectedBody(id);
      else if (scene.byNorad[id] !== undefined) setSelected(id as NoradId);
      else setRequestedObject(id);
    },
    [scene.byNorad, setSelected, setSelectedBody, setRequestedObject],
  );
  useApplyInitialView(takeInitialView, { select, jumpTo: edge.jumpTo }, viewRequest);
  const live = useSimulationStore((s) => s.live);
  useWriteViewUrl({ epochMs: currentTime.getTime(), rate, playing, live, selected, filters: objectFilters, query: searchQuery });

  return (
    <TimeDock
      mode="time"
      playing={playing}
      rate={rate}
      currentTime={currentTime}
      rangeStart={rangeStart}
      rangeEnd={rangeEnd}
      onTogglePlay={togglePlaying}
      onStepRate={stepRate}
      onSetTime={edge.jumpTo}
      notice={edge.notice}
      onJumpToNow={() => {
        // During a replay, NOW means the present catalogue, not today's time
        // propagated from the replay's old element sets.
        if (replay.atMs !== null) return replay.end();
        useSimulationStore.getState().jumpToNow();
        scrubTo(presentMs());
      }}
      onScrub={(time) => {
        useSimulationStore.getState().leaveLive();
        scrubTo(time.getTime());
      }}
      layers={
        <div className="time-dock__drawer-grid">
          <div className="time-dock__section">
            <p className="time-dock__section-title">Scene layers</p>
            <DensitySlider />
            <DebrisToggle count={counts.debris} />
            <CoverageToggle />
            <HeatmapToggle />
          </div>
          <div className="time-dock__section">
            <p className="time-dock__section-title">Catalogue &amp; replay</p>
            <DataProvenance provenance={provenance} />
            <ReplayControl replay={replay} onReplay2009={onReplay2009} />
          </div>
        </div>
      }
    />
  );
}
