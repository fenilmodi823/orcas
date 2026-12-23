import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { GlassSurface } from './GlassSurface.js';
import { TelemetryReadout } from './TelemetryReadout.js';
import { formatTelemetryValue } from './telemetry-format.js';
import { fitChars } from './readout-fit.js';
import { ObjectAbout } from './ObjectAbout.js';
import { ObjectDetail } from './ObjectDetail.js';
import { objectMetaLine } from './object-meta.js';
import type { DetailGroup } from './object-detail-model.js';
import type { AboutInfo } from '../data/body-facts.js';
import type { ObjectMeta } from '../data/catalog-types.js';
import { isEmptyFilters, matchesFilters } from '../data/object-filters.js';
import { modelAppearanceNote } from '../data/model-credits.js';
import { useModelManifest } from '../data/use-model-manifest.js';
import { modelFor } from '../renderer/models/model-registry.js';
import { useSelectionStore, type SelectableObject } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import { useChromeRect } from './use-chrome-rect.js';
import { useIsPhone } from './use-is-phone.js';
import './ObjectPanel.css';

const ORBIT_CLASS_VAR: Record<SelectableObject['orbitClass'], string> = {
  leo: 'var(--leo)',
  meo: 'var(--meo)',
  geo: 'var(--geo)',
  heo: 'var(--heo)',
  debris: 'var(--debris)',
  unknown: 'var(--text-lo)',
};

export interface ObjectPanelProps {
  /** Who the object is — known from the catalogue alone. */
  object: Pick<SelectableObject, 'name' | 'noradId' | 'orbitClass'>;
  /** Full metadata when available, so "Hidden by filters" evaluates every active filter dimension. */
  objectMeta?: ObjectMeta;
  /** Live readouts, or null while its position has not been computed yet. */
  readouts: SelectableObject | null;
  /** Concise sourced description, or null when omitted for this object. */
  about?: AboutInfo | null;
  groups: readonly DetailGroup[];
  onClose: () => void;
  /** Controls under the groups, e.g. the ephemeris export. */
  actions?: ReactNode;
}

export function ObjectPanel({ object, objectMeta, readouts, about = null, groups, onClose, actions }: ObjectPanelProps) {
  const root = useRef<HTMLDivElement>(null);
  const filters = useSelectionStore((s) => s.filters);
  const panelCollapsed = useViewStore((s) => s.panelCollapsed);
  const toggleCollapsed = useViewStore((s) => s.togglePanelCollapsed);
  const isPhone = useIsPhone();
  const collapsed = panelCollapsed && !isPhone;
  const modelManifest = useModelManifest();
  const modelRow = modelFor(modelManifest, { kind: 'norad', norad: object.noradId });
  const hiddenByFilters = !isEmptyFilters(filters) && (
    objectMeta
      ? !matchesFilters(objectMeta, filters)
      : filters.classes.size > 0 && object.orbitClass !== 'unknown' && !filters.classes.has(object.orbitClass)
  );
  useChromeRect(root, 'object-panel');
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <GlassSurface ref={root} variant="floating" elevation={3} className="object-panel">
      <header className="object-panel__header">
        <span className="object-panel__badge" style={{ background: ORBIT_CLASS_VAR[object.orbitClass] }} aria-hidden />
        <div className="object-panel__identity">
          <h2 className="object-panel__name">{object.name}</h2>
          <span className="object-panel__class">
            {objectMetaLine(object.orbitClass, object.noradId)}
          </span>
          <span className="object-panel__model">{modelAppearanceNote(modelRow)}</span>
          {hiddenByFilters && <span className="object-panel__filtered">Hidden by filters</span>}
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
        <button type="button" className="object-panel__close" onClick={onClose} aria-label="Close panel (Esc)">
          <X aria-hidden size={16} />
        </button>
      </header>
      {/* aria-live announces the selection and its telemetry (Design.md §9). */}
      <div className="object-panel__body" role="region" aria-live="polite" aria-label={`Selected object: ${object.name}`}>
        {readouts ? (
          <div
            className="object-panel__summary readout-fit"
            style={{ '--readout-chars': fitChars([
              formatTelemetryValue(readouts.altitudeKm, 1),
              formatTelemetryValue(readouts.velocityKmS, 2),
              formatTelemetryValue(readouts.inclinationDeg, 2),
            ]) } as CSSProperties}
          >
            <TelemetryReadout label="Altitude" value={readouts.altitudeKm} unit="km" precision={1} />
            <TelemetryReadout label="Velocity" value={readouts.velocityKmS} unit="km/s" precision={2} />
            <TelemetryReadout label="Inclination" value={readouts.inclinationDeg} unit="°" precision={2} />
          </div>
        ) : (
          <p className="object-panel__pending">Computing position…</p>
        )}
        {!collapsed && about && <ObjectAbout about={about} />}
        {!collapsed && <ObjectDetail groups={groups} />}
        {!collapsed && actions && <div className="object-panel__actions">{actions}</div>}
      </div>
    </GlassSurface>
  );
}
