import { useMemo, useState } from 'react';
import { Eye, LocateFixed, MapPin } from 'lucide-react';
import {
  compassPoint8,
  gmstRad,
  predictPasses,
  propagate,
  samplePassSkyArc,
  satrecFromOmm,
  topocentricAerDeg,
  type PassVisibility,
  type PredictedPass,
} from '@orcas/physics';
import type { ObjectMeta } from '../data/catalog-types.js';
import { OBSERVER_CITIES } from '../data/observer-cities.js';
import { useObserverStore } from '../state/observer-store.js';
import { formatIstPassRange } from '../time/format-ist-utc.js';
import { PassSkyDome } from './PassSkyDome.js';
import './PassPredictor.css';

const VISIBILITY_LABEL: Record<PassVisibility, string> = {
  optical: 'Visible (sunlit)',
  daylight: 'Daylight',
  eclipsed: 'In shadow',
};

function passBearingLabel(pass: PredictedPass): string {
  return `${compassPoint8(pass.aosAzimuthDeg)} → ${pass.maxElevationDeg.toFixed(0)}° ${compassPoint8(pass.maxAzimuthDeg)} → ${compassPoint8(pass.losAzimuthDeg)}`;
}

export interface PassPredictorProps {
  readonly object: ObjectMeta;
  readonly startMs: number;
  readonly onJumpToTime?: (utcMs: number) => void;
}

/**
 * Ground-observer pass predictor & visibility footprint controls (Stage 5).
 * Opt-in city selector or browser geolocation (never prompts on load).
 */
export function PassPredictor({ object, startMs, onJumpToTime }: PassPredictorProps) {
  const observer = useObserverStore((s) => s.observer);
  const setObserver = useObserverStore((s) => s.setObserver);
  const showFootprint = useObserverStore((s) => s.showFootprint);
  const toggleFootprint = useObserverStore((s) => s.toggleFootprint);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const satrec = useMemo(() => {
    try {
      return satrecFromOmm(object.record);
    } catch {
      return null;
    }
  }, [object.record]);

  // Quantize pass prediction start to 5-minute buckets so 4 Hz panel clock ticks never recompute passes.
  const bucketMs = Math.floor(startMs / 300_000) * 300_000;
  const passes = useMemo(() => {
    if (!observer || !satrec) return [];
    try {
      return predictPasses(satrec, object.norad, observer, bucketMs, 86_400_000, 10, 5);
    } catch {
      return [];
    }
  }, [satrec, object.norad, observer, bucketMs]);

  const activeIdx = Math.min(selectedIdx, Math.max(0, passes.length - 1));
  const selectedPass = passes[activeIdx] ?? null;

  const arc = useMemo(() => {
    if (!satrec || !observer || !selectedPass) return [];
    return samplePassSkyArc(satrec, object.norad, observer, selectedPass.aosMs, selectedPass.losMs, 25);
  }, [satrec, object.norad, observer, selectedPass]);

  const liveLook = useMemo(() => {
    if (!satrec || !observer) return null;
    try {
      const at = new Date(startMs);
      const state = propagate(satrec, at, object.norad);
      return topocentricAerDeg(state.positionEciKm, observer, gmstRad(at));
    } catch {
      return null;
    }
  }, [satrec, object.norad, observer, startMs]);

  const locateMe = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation unavailable — pick a city above.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setSelectedIdx(0);
        setObserver({
          id: 'custom-geo',
          name: `My location (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`,
          latitudeDeg: pos.coords.latitude,
          longitudeDeg: pos.coords.longitude,
        });
      },
      () => setGeoError('Location permission denied — pick a city above.'),
      { timeout: 6000 },
    );
  };

  return (
    <details className="pass-predictor">
      <summary className="pass-predictor__summary">
        <MapPin size={13} aria-hidden />
        <span>Passes &amp; horizon footprint</span>
      </summary>

      <div className="pass-predictor__body">
        <label className="pass-predictor__toggle">
          <input type="checkbox" checked={showFootprint} onChange={toggleFootprint} />
          <span>Show visibility circle on Earth</span>
        </label>

        <div className="pass-predictor__row">
          <select
            aria-label="Observer city"
            className="pass-predictor__select"
            value={observer?.id ?? ''}
            onChange={(e) => {
              setGeoError(null);
              setSelectedIdx(0);
              const found = OBSERVER_CITIES.find((c) => c.id === e.target.value) ?? null;
              setObserver(found);
            }}
          >
            <option value="">Choose observer city…</option>
            {OBSERVER_CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            {observer?.id === 'custom-geo' && <option value="custom-geo">{observer.name}</option>}
          </select>
          <button type="button" className="pass-predictor__geo-btn" onClick={locateMe} aria-label="Use my location">
            <LocateFixed size={14} aria-hidden />
          </button>
        </div>

        {geoError && (
          <p className="pass-predictor__error" role="status">
            {geoError}
          </p>
        )}

        {observer && passes.length === 0 && (
          <p className="pass-predictor__empty">No passes above 10° elevation in the next 24 h.</p>
        )}

        {observer && selectedPass && (
          <PassSkyDome
            arc={arc}
            visibility={selectedPass.visibility}
            liveLook={liveLook}
            passLabel={passBearingLabel(selectedPass)}
          />
        )}

        {observer && passes.length > 0 && (
          <ul className="pass-predictor__list">
            {passes.map((p, idx) => {
              const selected = idx === activeIdx;
              return (
                <li key={p.aosMs} className="pass-predictor__item" data-selected={selected || undefined}>
                  <button
                    type="button"
                    className="pass-predictor__select-btn"
                    aria-pressed={selected}
                    onClick={() => setSelectedIdx(idx)}
                    onFocus={() => setSelectedIdx(idx)}
                  >
                    <span className="pass-predictor__time">{formatIstPassRange(p.aosMs, p.losMs)}</span>
                    <span className="pass-predictor__bearing">{passBearingLabel(p)}</span>
                    <span className="pass-predictor__vis" data-vis={p.visibility}>
                      {p.visibility === 'optical' && <Eye size={11} aria-hidden />}
                      {VISIBILITY_LABEL[p.visibility]}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="pass-predictor__jump-btn"
                    onClick={() => onJumpToTime?.(p.maxElMs)}
                    title="Jump simulation clock to max elevation"
                    aria-label="Jump simulation clock to max elevation"
                  >
                    Jump
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <p className="pass-predictor__note">
          Geometric elevation &ge; 10° from SGP4 over WGS-84 (unrefracted). Optical passes require a sunlit satellite
          above civil twilight (Sun &lt; &minus;6°).
        </p>
      </div>
    </details>
  );
}
