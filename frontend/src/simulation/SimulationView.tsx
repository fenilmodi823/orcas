import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCatalog, type CatalogOrigin } from '../data/use-catalog.js';
import { HISTORICAL_2009_COSMOS_NORAD, HISTORICAL_2009_IRIDIUM_NORAD, HISTORICAL_2009_TCA_MS, historical2009View } from '../data/historical-2009.js';
import { useProvenance } from '../data/use-provenance.js';
import { modelCreditSources } from '../data/model-credits.js';
import { useModelManifest } from '../data/use-model-manifest.js';
import { formatCreditLine, formatShortCredit, isStale, type CatalogProvenance } from '../data/catalog-provenance.js';
import type { CatalogSnapshot, NoradId } from '../data/catalog-types.js';
import { LiveScene } from '../renderer/live/LiveScene.js';
import { useLiveScene, type LiveSceneState } from '../renderer/live/use-live-scene.js';
import { countByOrbitClass } from '../renderer/points/points-filters.js';
import { GAIA_ACKNOWLEDGEMENT } from '../renderer/sky/star-sky.js';
import { EARTH_IMAGERY_CREDIT } from '../renderer/earth/earth-materials.js';
import { LAGRANGE_CREDIT } from '../renderer/earth/lagrange-labels.js';
import { PLANET_CREDIT } from '../renderer/solar/planets.js';
import { MOON_CREDIT } from '../renderer/solar/moons.js';
import { SPACECRAFT_CREDIT } from '../renderer/solar/spacecraft.js';
import { PLANET_MAP_CREDIT } from '../renderer/solar/planet-maps.js';
import { MOON_MAP_CREDIT } from '../renderer/solar/moon-maps.js';
import { isBodyId } from '../renderer/solar/bodies.js';
import { TimeDock } from '../ui/TimeDock.js';
import { presentMs } from '../data/site-mode.js';
import { DataProvenance } from '../ui/DataProvenance.js';
import { CoverageToggle } from '../ui/CoverageToggle.js';
import { DebrisToggle } from '../ui/DebrisToggle.js';
import { HeatmapToggle } from '../ui/HeatmapToggle.js';
import { ReplayControl, type ReplayHandle } from '../ui/ReplayControl.js';
import { DensitySlider } from '../ui/DensitySlider.js';
import { PanelErrorBoundary } from '../ui/PanelErrorBoundary.js';
import { useViewStore } from '../state/view-store.js';
import { useSelectionStore } from '../state/selection-store.js';
import { effectiveRate, useSimulationStore } from '../state/simulation-store.js';
import { useSimulationClock } from './use-simulation-clock.js';
import { StatusWindow } from './StatusWindow.js';
import { CreditLine } from './CreditLine.js';
import { BottomStack } from './BottomStack.js';
import { SimulationHeader } from './SimulationHeader.js';
import { SimulationPanels } from './SimulationPanels.js';
import { useSelectedBody } from './use-selected-body.js';
import { clampToRange, scrubRangeOf, type TimeRange } from './coverage.js';
import { useEdgeStop } from './use-edge-stop.js';
import { parseViewState } from './view-url.js';
import { useApplyInitialView, useWriteViewUrl } from './use-view-url.js';
import { toReplayHandle } from './replay-handle.js';
import { usePendingView, type PendingView } from './use-pending-view.js';
import './SimulationView.css';

/** `/` — the live 3D simulation route (single renderer shared with `/points`). */
export function SimulationView() {
  const { snapshot, origin, loading, error, replayAtMs, replayError, startReplay, endReplay } = useCatalog();
  const replay: ReplayHandle = toReplayHandle({ atMs: replayAtMs, error: replayError, start: startReplay, end: endReplay });
  // The link the page opened with (time, rate, selection — S1), applied once:
  // a replay remounts the scene and must not re-apply it.
  const [initialView] = useState(() => parseViewState(new URLSearchParams(window.location.search)));
  const { takeView, requestView, viewRequest } = usePendingView(initialView, { atMs: replayAtMs, start: startReplay });
  const startReplay2009 = useCallback(() => {
    useSelectionStore.getState().setWatchPair({ follow: HISTORICAL_2009_IRIDIUM_NORAD, counterpart: HISTORICAL_2009_COSMOS_NORAD });
    void requestView(historical2009View(), HISTORICAL_2009_TCA_MS);
  }, [requestView]);

  // Deep link support: `/?replay=2009` enters the 10 Feb 2009 replay once on initial load.
  const autoReplay2009Ref = useRef(false);
  useEffect(() => {
    if (autoReplay2009Ref.current) return;
    if (new URLSearchParams(window.location.search).get('replay') === '2009') {
      autoReplay2009Ref.current = true;
      startReplay2009();
    }
  }, [startReplay2009]);

  if (!snapshot || snapshot.objects.length === 0) {
    return (
      <p className="simulation__status" role="status" data-error={!loading || undefined}>
        {loading ? 'Loading catalogue…' : `No catalogue data available${error ? ` (${error})` : ''}.`}
      </p>
    );
  }
  return (
    <LiveSimulation
      key={replayAtMs ?? 'live'}
      snapshot={snapshot}
      origin={origin}
      replay={replay}
      takeInitialView={takeView}
      viewRequest={viewRequest}
      requestView={requestView}
      onReplay2009={startReplay2009}
    />
  );
}

interface LiveSimulationProps {
  readonly snapshot: CatalogSnapshot;
  readonly origin: CatalogOrigin;
  readonly replay: ReplayHandle;
  readonly takeInitialView: () => PendingView | null;
  readonly viewRequest: number;
  /** Used by the close-approach warning (Watch, Go there). */
  readonly requestView: (view: PendingView, replayAtMs: number) => Promise<boolean>;
  readonly onReplay2009: () => void;
}

function LiveSimulation({ snapshot, origin, replay, takeInitialView, viewRequest, requestView, onReplay2009 }: LiveSimulationProps) {
  const scene = useLiveScene(snapshot.objects, snapshot.byNorad, replay.atMs ?? undefined);
  const provenance = useProvenance(snapshot, origin);
  const modelManifest = useModelManifest();
  const modelCredits = useMemo(() => modelCreditSources(modelManifest), [modelManifest]);
  const range = useMemo(() => scrubRangeOf(scene.objects), [scene.objects]);
  const jumpToTime = useCallback(
    (epochMs: number) => {
      useSimulationStore.getState().leaveLive();
      scene.loop.scrubTo(range ? clampToRange(epochMs, range) : epochMs);
    },
    [scene.loop, range],
  );
  const body = useSelectedBody();
  const requestedObject = useSelectionStore((s) => s.requestedObject);
  const panelOpen = scene.selectedObjectMeta !== null || body !== null || (requestedObject !== null && scene.byNorad[requestedObject] === undefined);
  const legendFolded = useViewStore((s) => s.orbitClassLegendDismissed);

  return (
    <main className="simulation" data-object-panel={panelOpen ? '' : undefined} data-legend-folded={legendFolded ? '' : undefined}>
      <LiveScene scene={scene} />
      <SimulationHeader scene={scene} replay={replay} onReplay2009={onReplay2009} />
      <SimulationPanels scene={scene} provenance={provenance} range={range} onJumpToTime={jumpToTime} />
      <PanelErrorBoundary label="Status">
        <StatusWindow scene={scene} provenance={provenance} replay={replay} requestView={requestView} stale={isStale(origin)} onReplay2009={onReplay2009} />
      </PanelErrorBoundary>
      {/* The bottom edge: one centred column, the legend in its own corner (UI audit B.30, Stage B.2 Fix 2). */}
      <BottomStack
        dock={
          <PanelErrorBoundary label="Time dock">
            <SimulationDock
              scene={scene}
              provenance={provenance}
              replay={replay}
              range={range}
              takeInitialView={takeInitialView}
              viewRequest={viewRequest}
              onReplay2009={onReplay2009}
            />
          </PanelErrorBoundary>
        }
        credit={
          <CreditLine
            required={formatShortCredit(provenance)}
            sources={[
              `${formatCreditLine(provenance)} Stars: ${GAIA_ACKNOWLEDGEMENT}`,
              EARTH_IMAGERY_CREDIT, PLANET_CREDIT, MOON_CREDIT, SPACECRAFT_CREDIT, PLANET_MAP_CREDIT, MOON_MAP_CREDIT, LAGRANGE_CREDIT,
              ...modelCredits,
            ]}
          />
        }
      />
    </main>
  );
}

/** Owns the slow display clock, so its re-renders stay inside the dock. */
interface SimulationDockProps {
  readonly scene: LiveSceneState;
  readonly provenance: CatalogProvenance;
  readonly replay: ReplayHandle;
  readonly range: TimeRange | null;
  readonly takeInitialView: () => PendingView | null;
  readonly viewRequest: number;
  readonly onReplay2009: () => void;
}

function SimulationDock({ scene, provenance, replay, range, takeInitialView, viewRequest, onReplay2009 }: SimulationDockProps) {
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
