import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useHorizonsManifest } from '../data/use-horizons-manifest.js';
import { modelAppearanceNote } from '../data/model-credits.js';
import { useModelManifest } from '../data/use-model-manifest.js';
import { useMoonSystemsVersion } from '../data/use-moon-systems.js';
import { usePlanetEphemerisState } from '../data/use-planet-ephemeris.js';
import { useCameraStatus } from '../renderer/camera/camera-status.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { modelFor } from '../renderer/models/model-registry.js';
import { bodySubtitle, type Body } from '../renderer/solar/bodies.js';
import { planetCentreFromHorizons } from '../renderer/solar/system-centres.js';
import { CameraViews } from '../ui/CameraViews.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { TelemetryReadout } from '../ui/TelemetryReadout.js';
import { formatTelemetryValue } from '../ui/telemetry-format.js';
import { fitChars } from '../ui/readout-fit.js';
import { ObjectDetail } from '../ui/ObjectDetail.js';
import { useChromeRect } from '../ui/use-chrome-rect.js';
import { useIsPhone } from '../ui/use-is-phone.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import { useSimulationClock } from './use-simulation-clock.js';
import { bodyDetailGroups, bodyReadouts, cameraViewOptions } from './body-detail.js';
import { moonPendingNote } from './moon-detail.js';
import { spacecraftPendingNote } from './spacecraft-detail.js';
import '../ui/ObjectPanel.css';

interface SimulationBodyPanelProps {
  readonly scene: LiveSceneState;
  readonly body: Body;
}

/**
 * The left panel for the Sun, a planet or the Moon (S5a), in the satellite panel's layout (B.15). It ticks on its
 * own slow clock, as that panel does, so its re-renders stay inside it. Esc and the close button clear the
 * selection, and the camera flies back to the Earth.
 */
export function SimulationBodyPanel({ scene, body }: SimulationBodyPanelProps) {
  const root = useRef<HTMLDivElement>(null);
  useChromeRect(root, 'object-panel');
  const currentTime = useSimulationClock(scene.loop);
  const ephemeris = usePlanetEphemerisState();
  const clearSelection = useSelectionStore((s) => s.clearSelection);
  const panelCollapsed = useViewStore((s) => s.panelCollapsed);
  const toggleCollapsed = useViewStore((s) => s.togglePanelCollapsed);
  const isPhone = useIsPhone();
  const collapsed = panelCollapsed && !isPhone;
  useMoonSystemsVersion(); // one re-render when a moon system lands or fails
  const manifest = useHorizonsManifest(body.horizons !== undefined);
  const modelManifest = useModelManifest();
  const modelRow = body.kind === 'spacecraft' ? modelFor(modelManifest, { kind: 'spacecraft', id: body.id }) : null;
  const view = useCameraStatus((s) => s.view);
  const requestView = useCameraStatus((s) => s.requestView);
  const epochMs = currentTime.getTime();
  const readouts = bodyReadouts(body, epochMs, ephemeris);
  // A moon wears its planet's hue, as its trail does (NASA: children inherit the parent's); the Moon keeps --moon.
  const token = body.kind === 'spacecraft' ? 'spacecraft' : body.horizons ? (body.parent ?? body.id) : body.id;
  const badge = body.kind === 'star' ? 'var(--text-hi)' : `var(--${token})`;
  const facts = { ephemerisLoaded: ephemeris !== null, centreFromHorizons: planetCentreFromHorizons(body.poleNaifId, epochMs), manifest };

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
        {!collapsed && <ObjectDetail groups={bodyDetailGroups(body, facts)} />}
      </div>
    </GlassSurface>
  );
}
