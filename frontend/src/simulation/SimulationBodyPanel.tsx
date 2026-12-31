import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { bodyFactsFor } from '../data/body-facts.js';
import { moonFactsFor } from '../data/moon-facts.js';
import { spacecraftFactsFor } from '../data/spacecraft-facts.js';
import { useHorizonsManifest } from '../data/use-horizons-manifest.js';
import { modelAppearanceNote } from '../data/model-credits.js';
import { useModelManifest } from '../data/use-model-manifest.js';
import { moonSystem, moonSystemStatus, requestMoonSystem } from '../data/moon-systems.js';
import { useMoonSystemsVersion } from '../data/use-moon-systems.js';
import { usePlanetEphemerisState } from '../data/use-planet-ephemeris.js';
import { useCameraStatus } from '../renderer/camera/camera-status.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { modelFor } from '../renderer/models/model-registry.js';
import { SPACECRAFT_PROXY_SCALE_KM } from '../renderer/models/spacecraft-proxy.js';
import { bodyById, bodySubtitle, type Body } from '../renderer/solar/bodies.js';
import { SPACECRAFT } from '../renderer/solar/spacecraft.js';
import { planetCentreFromHorizons } from '../renderer/solar/system-centres.js';
import { CameraViews } from '../ui/CameraViews.js';
import { CompareSizeBar } from '../ui/CompareSizeBar.js';
import { EventsBlock } from '../ui/EventsBlock.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { RelatedBlock } from '../ui/RelatedBlock.js';
import { TelemetryReadout } from '../ui/TelemetryReadout.js';
import { formatTelemetryValue } from '../ui/telemetry-format.js';
import { fitChars } from '../ui/readout-fit.js';
import { ObjectAbout } from '../ui/ObjectAbout.js';
import { ObjectDetail } from '../ui/ObjectDetail.js';
import { useChromeRect } from '../ui/use-chrome-rect.js';
import { useIsPhone } from '../ui/use-is-phone.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import type { TimeRange } from './coverage.js';
import { useSimulationClock } from './use-simulation-clock.js';
import { bodyDetailGroups, bodyReadouts, cameraViewOptions } from './body-detail.js';
import { moonPendingNote } from './moon-detail.js';
import { relatedBodies, relatedSpacecraft } from './related.js';
import { spacecraftPendingNote } from './spacecraft-detail.js';
import { approachEvents, manifestEvents } from './spacecraft-events.js';
import '../ui/ObjectPanel.css';

const SPACECRAFT_NAME = new Map(SPACECRAFT.map((s) => [s.id, s.name]));

interface SimulationBodyPanelProps {
  readonly scene: LiveSceneState;
  readonly body: Body;
  readonly range?: TimeRange | null;
  readonly onJumpToTime?: (utcMs: number) => void;
}

/**
 * The left panel for the Sun, a planet or the Moon (S5a), in the satellite panel's layout (B.15). It ticks on its
 * own slow clock, as that panel does, so its re-renders stay inside it. Esc and the close button clear the
 * selection, and the camera flies back to the Earth.
 */
export function SimulationBodyPanel({ scene, body, range = null, onJumpToTime }: SimulationBodyPanelProps) {
  const root = useRef<HTMLDivElement>(null);
  useChromeRect(root, 'object-panel');
  const currentTime = useSimulationClock(scene.loop);
  const ephemeris = usePlanetEphemerisState();
  const clearSelection = useSelectionStore((s) => s.clearSelection);
  const setSelectedBody = useSelectionStore((s) => s.setSelectedBody);
  const panelCollapsed = useViewStore((s) => s.panelCollapsed);
  const toggleCollapsed = useViewStore((s) => s.togglePanelCollapsed);
  const isPhone = useIsPhone();
  const collapsed = panelCollapsed && !isPhone;
  const moonVersion = useMoonSystemsVersion(); // one re-render when a moon/spacecraft system lands or fails
  const manifest = useHorizonsManifest(body.kind !== 'star');
  const modelManifest = useModelManifest();
  const modelRow = body.kind === 'spacecraft' ? modelFor(modelManifest, { kind: 'spacecraft', id: body.id }) : null;
  const view = useCameraStatus((s) => s.view);
  const requestView = useCameraStatus((s) => s.requestView);
  const epochMs = currentTime.getTime();
  const readouts = bodyReadouts(body, epochMs, ephemeris);

  useEffect(() => {
    if (body.kind === 'spacecraft') requestMoonSystem('spacecraft');
  }, [body.kind]);

  const relatedItems = useMemo(() => {
    if (!manifest || body.kind === 'star') return [];
    if (body.kind === 'spacecraft' && body.horizons) {
      return relatedBodies(manifest, body.horizons.naifId).map((id) => ({ id, name: bodyById(id)?.name ?? id }));
    }
    return relatedSpacecraft(manifest, body.id).map((id) => ({ id, name: SPACECRAFT_NAME.get(id) ?? id }));
  }, [manifest, body]);

  const scStatus = moonSystemStatus('spacecraft');
  const approachesState: 'loading' | 'ready' | 'failed' =
    scStatus === 'failed' ? 'failed' : scStatus === 'ready' && moonSystem('spacecraft')?.ephemeris ? 'ready' : 'loading';

  const events = useMemo(() => {
    if (!manifest || body.kind !== 'spacecraft' || !body.horizons) return [];
    const naifId = body.horizons.naifId;
    const base = manifestEvents(manifest, naifId);
    const eph = moonVersion >= 0 ? moonSystem('spacecraft')?.ephemeris : undefined;
    if (!eph) return base;
    return [...base, ...approachEvents(manifest, eph, naifId)].sort((a, b) => a.utcMs - b.utcMs);
  }, [manifest, body, moonVersion]);

  const inRange = useCallback(
    (utcMs: number) => range !== null && utcMs >= range.startMs && utcMs <= range.endMs,
    [range],
  );
  const handleChooseEvent = useCallback(
    (utcMs: number) => {
      if (onJumpToTime && inRange(utcMs)) onJumpToTime(utcMs);
    },
    [onJumpToTime, inRange],
  );
  // A moon wears its planet's hue, as its trail does (NASA: children inherit the parent's); the Moon keeps --moon.
  const token = body.kind === 'spacecraft' ? 'spacecraft' : body.horizons ? (body.parent ?? body.id) : body.id;
  const badge = body.kind === 'star' ? 'var(--text-hi)' : `var(--${token})`;
  const about = spacecraftFactsFor(body.id)?.about ?? moonFactsFor(body.id)?.about ?? bodyFactsFor(body.id)?.about ?? null;
  const facts = {
    ephemerisLoaded: ephemeris !== null,
    centreFromHorizons: planetCentreFromHorizons(body.poleNaifId, epochMs),
    manifest,
    epochMs,
    ephemeris,
  };

  return (
    <GlassSurface ref={root} variant="floating" elevation={3} className="object-panel">
      <header className="object-panel__header">
        <span className="object-panel__badge" style={{ background: badge }} aria-hidden />
        <div className="object-panel__identity">
          <h2 className="object-panel__name">{body.name}</h2>
          <span className="object-panel__class">{bodySubtitle(body)}</span>
          {body.kind === 'spacecraft' && (
            <span className="object-panel__model">{modelAppearanceNote(modelRow)}</span>
          )}
        </div>
        <button
          type="button"
          className="object-panel__collapse"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand panel' : 'Collapse panel'}
        >
          {collapsed ? <ChevronDown aria-hidden size={16} /> : <ChevronUp aria-hidden size={16} />}
        </button>
        <button type="button" className="object-panel__close" onClick={clearSelection} aria-label="Close panel (Esc)">
          <X aria-hidden size={16} />
        </button>
      </header>
      {!collapsed && <CameraViews options={cameraViewOptions(body)} active={view} onSelect={requestView} />}
      <div className="object-panel__body" role="region" aria-live="polite" aria-label={`Selected body: ${body.name}`}>
        {readouts ? (
          <div
            className="object-panel__summary readout-fit"
            style={{ '--readout-chars': fitChars(readouts.map((r) => (typeof r.value === 'number' ? formatTelemetryValue(r.value, r.precision) : r.value))) } as CSSProperties}
          >
            {readouts.map((r) => (
              <TelemetryReadout key={r.label} label={r.label} value={r.value} unit={r.unit} precision={r.precision} />
            ))}
          </div>
        ) : (
          <p className="object-panel__pending">{body.kind === 'spacecraft' ? spacecraftPendingNote(body, ephemeris !== null, manifest) : moonPendingNote(body, ephemeris !== null)}</p>
        )}
        {!collapsed && body.kind === 'spacecraft' && (
          <CompareSizeBar objectSpanM={modelRow?.realSizeM ?? SPACECRAFT_PROXY_SCALE_KM * 2000} section />
        )}
        {!collapsed && about && <ObjectAbout about={about} />}
        {!collapsed && <ObjectDetail groups={bodyDetailGroups(body, facts)} />}
        {!collapsed && <RelatedBlock items={relatedItems} onSelect={setSelectedBody} />}
        {!collapsed && body.kind === 'spacecraft' && (
          <EventsBlock
            events={events}
            approaches={approachesState}
            inRange={inRange}
            onChoose={handleChooseEvent}
          />
        )}
      </div>
    </GlassSurface>
  );
}
