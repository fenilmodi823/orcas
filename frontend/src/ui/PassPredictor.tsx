import { useMemo, useState } from 'react';
import { Eye, LocateFixed, MapPin } from 'lucide-react';
import { predictPasses, satrecFromOmm, type PassVisibility } from '@orcas/physics';
import type { ObjectMeta } from '../data/catalog-types.js';
import { OBSERVER_CITIES } from '../data/observer-cities.js';
import { useObserverStore } from '../state/observer-store.js';
import './PassPredictor.css';

const VISIBILITY_LABEL: Record<PassVisibility, string> = {
  optical: 'Visible (sunlit)',
  daylight: 'Daylight',
  eclipsed: 'In shadow',
};

function fmtUtcHm(ms: number): string {
  return new Date(ms).toISOString().slice(11, 16) + ' UTC';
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

  // Quantize pass prediction start to 5-minute buckets so 4 Hz panel clock ticks never recompute passes.
  const bucketMs = Math.floor(startMs / 300_000) * 300_000;
  const passes = useMemo(() => {
    if (!observer) return [];
    try {
      const satrec = satrecFromOmm(object.record);
      return predictPasses(satrec, object.norad, observer, bucketMs, 86_400_000, 10, 5);
    } catch {
      return [];
    }
  }, [object, observer, bucketMs]);

  const locateMe = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation unavailable — pick a city above.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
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

        {observer && passes.length > 0 && (
          <ul className="pass-predictor__list">
            {passes.map((p) => (
              <li key={p.aosMs}>
                <button
                  type="button"
                  className="pass-predictor__item"
                  onClick={() => onJumpToTime?.(p.maxElMs)}
                  title="Jump simulation clock to max elevation"
                >
                  <span className="pass-predictor__time">
                    {fmtUtcHm(p.aosMs)} → {fmtUtcHm(p.losMs)}
                  </span>
                  <span className="pass-predictor__el">{p.maxElevationDeg.toFixed(0)}° max</span>
                  <span className="pass-predictor__vis" data-vis={p.visibility}>
                    {p.visibility === 'optical' && <Eye size={11} aria-hidden />}
                    {VISIBILITY_LABEL[p.visibility]}
                  </span>
                </button>
              </li>
            ))}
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
