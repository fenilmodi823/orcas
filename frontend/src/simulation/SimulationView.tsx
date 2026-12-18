import { useCallback, useMemo, useState } from 'react';
import { useCatalog } from '../data/use-catalog.js';
import type { CatalogOrigin } from '../data/use-catalog.js';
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

/**
 * `/` — the product (M1.9). Design.md §7: at rest the scene owns the screen,
 * and the only chrome is the logo (the landing sequence's persistent brand
 * mark, mounted by App), the epoch pill, the dock and the orbit-class legend.
 * Everything else is summoned by expanding the dock.
 *
 * The scene is the same `LiveScene` the `/points` debug route runs, so there
 * is exactly one renderer.
 */
export function SimulationView() {
  const { snapshot, origin, loading, error, replayAtMs, replayError, startReplay, endReplay } = useCatalog();
  const replay: ReplayHandle = toReplayHandle({ atMs: replayAtMs, error: replayError, start: startReplay, end: endReplay });
  // The link the page opened with (time, rate, selection — S1), applied once:
  // a replay remounts the scene and must not re-apply it.
  const [initialView] = useState(() => parseViewState(new URLSearchParams(window.location.search)));
  const { takeView, requestView, viewRequest } = usePendingView(initialView, { atMs: replayAtMs, start: startReplay });

  if (!snapshot || snapshot.objects.length === 0) {
    // useCatalog falls back to cache and then to bundled fixtures, so this is
    // almost always the brief load while the landing sequence plays over it.
    // Never a blank screen (Rules.md error table): say what is happening.
    return (
      <p className="simulation__status" role="status" data-error={!loading || undefined}>
        {loading ? 'Loading catalogue…' : `No catalogue data available${error ? ` (${error})` : ''}.`}
      </p>
    );
  }
  // Keyed on the replay instant: a replay is a different catalogue, and the
  // scene's buffers are sized to its catalogue at mount, so it remounts.
  return (
    <LiveSimulation
      key={replayAtMs ?? 'live'}
      snapshot={snapshot}
      origin={origin}
      replay={replay}
      takeInitialView={takeView}
      viewRequest={viewRequest}
      requestView={requestView}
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
}

function LiveSimulation({ snapshot, origin, replay, takeInitialView, viewRequest, requestView }: LiveSimulationProps) {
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
      <SimulationHeader scene={scene} />
      <SimulationPanels scene={scene} provenance={provenance} range={range} onJumpToTime={jumpToTime} />
      <PanelErrorBoundary label="Status">
        <StatusWindow scene={scene} provenance={provenance} replay={replay} requestView={requestView} stale={isStale(origin)} />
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
            />
          </PanelErrorBoundary>
        }
        /* The credit is one line that still names every source (Fenil 2026-11-10,
            Stage B §9.1 item 2). Attribution is a licence condition (RA-14 §2.3,
            RA14.D3; ESA's Gaia acknowledgement), so the full wording that used to
            be on screen is the first item behind Sources, word for word. */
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
}

function SimulationDock({ scene, provenance, replay, range, takeInitialView, viewRequest }: SimulationDockProps) {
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
        <>
          <DensitySlider />
          <DebrisToggle count={counts.debris} />
          <HeatmapToggle />
          <ReplayControl replay={replay} />
          <DataProvenance provenance={provenance} />
        </>
      }
    />
  );
}
