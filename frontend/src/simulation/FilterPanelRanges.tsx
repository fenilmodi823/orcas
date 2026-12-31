import type { Dispatch, ReactElement, SetStateAction } from 'react';
import type { ObjectFilters, Range } from '../data/object-filters.js';

export type RangeKey = 'perigeeKm' | 'periodMin' | 'inclinationDeg' | 'launchYear';

export interface DraftRange {
  readonly min: string;
  readonly max: string;
}

const RANGE_FIELDS: readonly { readonly key: RangeKey; readonly label: string; readonly unit: string; readonly step?: string }[] = [
  { key: 'perigeeKm', label: 'Perigee', unit: 'km', step: 'any' },
  { key: 'periodMin', label: 'Period', unit: 'min', step: 'any' },
  { key: 'inclinationDeg', label: 'Inclination', unit: '°', step: 'any' },
  { key: 'launchYear', label: 'Launch year', unit: 'year', step: '1' },
];

const rangeToDraft = (r: Range): DraftRange => ({
  min: r.min === null ? '' : String(r.min),
  max: r.max === null ? '' : String(r.max),
});

function parseBound(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export interface FilterPanelRangesProps {
  readonly filters: ObjectFilters;
  readonly drafts: Partial<Record<RangeKey, DraftRange>>;
  readonly setDrafts: Dispatch<SetStateAction<Partial<Record<RangeKey, DraftRange>>>>;
  readonly setFilters: (next: ObjectFilters) => void;
}

export function FilterPanelRanges({ filters, drafts, setDrafts, setFilters }: FilterPanelRangesProps): ReactElement {
  const updateRange = (key: RangeKey, part: 'min' | 'max', value: string) => {
    const base = drafts[key] ?? rangeToDraft(filters[key]);
    const nextDraft: DraftRange = { ...base, [part]: value };
    setDrafts((prev) => ({ ...prev, [key]: nextDraft }));
    const min = parseBound(nextDraft.min);
    const max = parseBound(nextDraft.max);
    if (min !== null && max !== null && min > max) return;
    setFilters({ ...filters, [key]: { min, max } });
  };

  return (
    <div className="filter-panel__ranges">
      {RANGE_FIELDS.map(({ key, label, unit, step }) => {
        const d = drafts[key] ?? rangeToDraft(filters[key]);
        const minN = parseBound(d.min);
        const maxN = parseBound(d.max);
        const invalid = minN !== null && maxN !== null && minN > maxN;
        return (
          <div key={key} className="filter-panel__range">
            <span className="filter-panel__range-label">
              {label} <span className="filter-panel__unit">({unit})</span>
            </span>
            <div className="filter-panel__inputs">
              <input
                type="number"
                step={step}
                aria-label={`${label} minimum (${unit})`}
                placeholder="Min"
                value={d.min}
                onChange={(e) => updateRange(key, 'min', e.target.value)}
              />
              <input
                type="number"
                step={step}
                aria-label={`${label} maximum (${unit})`}
                placeholder="Max"
                value={d.max}
                onChange={(e) => updateRange(key, 'max', e.target.value)}
              />
            </div>
            {invalid && (
              <p className="filter-panel__error" role="alert">
                Minimum is above maximum
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
