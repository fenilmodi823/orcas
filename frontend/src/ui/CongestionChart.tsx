import { useMemo, useState } from 'react';
import type { ObjectMeta } from '../data/catalog-types.js';
import { computeAltitudeShells, type AltitudeBin } from '../data/altitude-shells.js';
import type { ObjectFilters } from '../data/object-filters.js';
import './CongestionChart.css';

export interface CongestionChartProps {
  readonly objects: readonly ObjectMeta[];
  readonly filters: ObjectFilters;
  readonly onSelectBand: (minKm: number | null, maxKm: number | null) => void;
}

/**
 * Interactive LEO altitude congestion histogram (Stage 3): pure CSS/HTML bars
 * backed by `tokens.css` colours (zero charting libraries), showing the 550 km
 * mega-constellation spike and ~800 km debris belt. Clicking any bar filters
 * the 3D scene by that perigee band.
 */
export function CongestionChart({ objects, filters, onSelectBand }: CongestionChartProps) {
  const [hovered, setHovered] = useState<AltitudeBin | null>(null);
  const summary = useMemo(() => computeAltitudeShells(objects), [objects]);

  const activeMin = filters.perigeeKm.min;
  const activeMax = filters.perigeeKm.max;
  const activeBin =
    summary.leoBins.find((b) => activeMin === b.minKm && activeMax === b.maxKm) ?? null;
  const focusBin = hovered ?? activeBin ?? summary.peakBin;

  const toggleBin = (bin: AltitudeBin) => {
    if (activeMin === bin.minKm && activeMax === bin.maxKm) {
      onSelectBand(null, null);
    } else {
      onSelectBand(bin.minKm, bin.maxKm);
    }
  };

  return (
    <details className="filter-panel__group congestion-chart">
      <summary className="congestion-chart__summary">
        <span className="filter-panel__legend">LEO altitude congestion</span>
        {summary.peakBin && (
          <span className="congestion-chart__peak">
            Peak {summary.peakBin.minKm}–{summary.peakBin.maxKm} km
          </span>
        )}
      </summary>

      <div className="congestion-chart__body">
        {focusBin && (
          <p className="congestion-chart__readout" aria-live="polite">
            <span className="congestion-chart__band">
              {focusBin.minKm}–{focusBin.maxKm} km
            </span>
            <span className="congestion-chart__counts">
              {focusBin.payloads.toLocaleString('en-GB')} payloads ·{' '}
              {(focusBin.debris + focusBin.rocketBodies).toLocaleString('en-GB')} debris/R/B
            </span>
          </p>
        )}

        <div className="congestion-chart__bars" role="group" aria-label="LEO 50 km altitude shells">
          {summary.leoBins.map((bin) => {
            const scale = summary.maxBinTotal > 0 ? bin.total / summary.maxBinTotal : 0;
            const debrisShare = bin.total > 0 ? (bin.debris + bin.rocketBodies) / bin.total : 0;
            const isSelected = activeMin === bin.minKm && activeMax === bin.maxKm;
            return (
              <button
                key={bin.minKm}
                type="button"
                className="congestion-chart__bar-btn"
                aria-pressed={isSelected}
                data-active={isSelected ? '' : undefined}
                aria-label={`${bin.minKm} to ${bin.maxKm} km: ${bin.payloads} payloads, ${bin.debris + bin.rocketBodies} debris and rocket bodies`}
                title={`${bin.minKm}–${bin.maxKm} km: ${bin.total.toLocaleString('en-GB')} objects`}
                onMouseEnter={() => setHovered(bin)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(bin)}
                onBlur={() => setHovered(null)}
                onClick={() => toggleBin(bin)}
              >
                <span className="congestion-chart__bar" style={{ height: `${Math.max(bin.total > 0 ? 4 : 0, scale * 100)}%` }}>
                  <span className="congestion-chart__bar-debris" style={{ height: `${debrisShare * 100}%` }} />
                </span>
              </button>
            );
          })}
        </div>

        <div className="congestion-chart__axis" aria-hidden="true">
          <span>200 km</span>
          <span>800 km</span>
          <span>1,400 km</span>
          <span>2,000 km</span>
        </div>

        <p className="congestion-chart__note">
          Mean altitude from OMM semi-major axis above WGS-84 (6,378.1 km). Click a bar to filter by perigee shell.
        </p>
      </div>
    </details>
  );
}
