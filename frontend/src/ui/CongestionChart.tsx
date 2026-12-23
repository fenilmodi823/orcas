import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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
 * Interactive LEO altitude congestion histogram (Stage 3 + Stage E touch scrub):
 * pure CSS/HTML bars backed by `tokens.css` colours, supporting hover/click on
 * desktop plus horizontal finger-scrubbing and a 44 px shell stepper/apply bar
 * on touch devices.
 */
export function CongestionChart({ objects, filters, onSelectBand }: CongestionChartProps) {
  const [hovered, setHovered] = useState<AltitudeBin | null>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);
  const summary = useMemo(() => computeAltitudeShells(objects), [objects]);
  const bins = summary.leoBins;

  const activeMin = filters.perigeeKm.min;
  const activeMax = filters.perigeeKm.max;
  const activeBin = bins.find((b) => activeMin === b.minKm && activeMax === b.maxKm) ?? null;
  const focusBin = hovered ?? activeBin ?? summary.peakBin ?? bins[0] ?? null;
  const focusIdx = focusBin ? bins.findIndex((b) => b.minKm === focusBin.minKm) : -1;
  const focusIsActive =
    focusBin !== null && activeMin === focusBin.minKm && activeMax === focusBin.maxKm;

  const toggleBin = (bin: AltitudeBin) => {
    if (activeMin === bin.minKm && activeMax === bin.maxKm) {
      onSelectBand(null, null);
    } else {
      onSelectBand(bin.minKm, bin.maxKm);
    }
  };

  const stepFocus = (delta: -1 | 1) => {
    if (bins.length === 0) return;
    const base = focusIdx >= 0 ? focusIdx : 0;
    const next = bins[(base + delta + bins.length) % bins.length];
    if (next) setHovered(next);
  };

  const scrubAt = (clientX: number) => {
    const el = barsRef.current;
    if (!el || bins.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (clientX - rect.left) / rect.width;
    const idx = Math.max(0, Math.min(bins.length - 1, Math.floor(ratio * bins.length)));
    setHovered(bins[idx] ?? null);
  };

  const onBarsPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    scrubbingRef.current = true;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    scrubAt(e.clientX);
  };

  const onBarsPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    scrubAt(e.clientX);
  };

  const onBarsPointerUp = () => {
    scrubbingRef.current = false;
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

        <div
          ref={barsRef}
          className="congestion-chart__bars"
          role="group"
          aria-label="LEO 50 km altitude shells"
          onPointerDown={onBarsPointerDown}
          onPointerMove={onBarsPointerMove}
          onPointerUp={onBarsPointerUp}
          onPointerCancel={onBarsPointerUp}
        >
          {bins.map((bin) => {
            const scale = summary.maxBinTotal > 0 ? bin.total / summary.maxBinTotal : 0;
            const debrisShare = bin.total > 0 ? (bin.debris + bin.rocketBodies) / bin.total : 0;
            const isSelected = activeMin === bin.minKm && activeMax === bin.maxKm;
            const isFocused = focusBin?.minKm === bin.minKm;
            return (
              <button
                key={bin.minKm}
                type="button"
                className="congestion-chart__bar-btn"
                aria-pressed={isSelected}
                data-active={isSelected ? '' : undefined}
                data-focused={isFocused ? '' : undefined}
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

        {focusBin && (
          <div className="congestion-chart__controls">
            <button
              type="button"
              className="congestion-chart__step"
              aria-label="Inspect lower 50 km altitude shell"
              onClick={() => stepFocus(-1)}
            >
              <ChevronLeft size={14} aria-hidden />
            </button>
            <button
              type="button"
              className="congestion-chart__apply"
              data-active={focusIsActive ? '' : undefined}
              onClick={() => toggleBin(focusBin)}
            >
              {focusIsActive
                ? `Clear ${focusBin.minKm}–${focusBin.maxKm} km filter`
                : `Filter ${focusBin.minKm}–${focusBin.maxKm} km shell`}
            </button>
            <button
              type="button"
              className="congestion-chart__step"
              aria-label="Inspect higher 50 km altitude shell"
              onClick={() => stepFocus(1)}
            >
              <ChevronRight size={14} aria-hidden />
            </button>
          </div>
        )}

        <p className="congestion-chart__note">
          Mean altitude from OMM semi-major axis above WGS-84 (6,378.1 km). Drag or click to inspect and filter by perigee shell.
        </p>
      </div>
    </details>
  );
}
