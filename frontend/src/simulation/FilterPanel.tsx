import { useMemo, useState } from 'react';
import type { ObjectMeta } from '../data/catalog-types.js';
import {
  EMPTY_FILTERS,
  isEmptyFilters,
  matchesFilters,
  type ObjectFilters,
  type Range,
  type TypeFilter,
} from '../data/object-filters.js';
import { useSelectionStore, type FilterClass } from '../state/selection-store.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { CongestionChart } from '../ui/CongestionChart.js';
import { ORBIT_CLASS_ROWS } from '../ui/orbit-class-rows.js';
import { DebrisFamilyChips } from './DebrisFamilyChips.js';
import './FilterPanel.css';

const TYPE_OPTIONS: readonly { readonly key: TypeFilter; readonly label: string }[] = [
  { key: 'payload', label: 'Payload' },
  { key: 'rocket-body', label: 'Rocket body' },
  { key: 'debris', label: 'Debris' },
  { key: 'unknown', label: 'Unknown' },
];

const STATUS_OPTIONS: readonly { readonly key: ObjectFilters['active']; readonly label: string }[] = [
  { key: 'any', label: 'Any' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
];

type RangeKey = 'perigeeKm' | 'periodMin' | 'inclinationDeg' | 'launchYear';

const RANGE_FIELDS: readonly { readonly key: RangeKey; readonly label: string; readonly unit: string; readonly step?: string }[] = [
  { key: 'perigeeKm', label: 'Perigee', unit: 'km', step: 'any' },
  { key: 'periodMin', label: 'Period', unit: 'min', step: 'any' },
  { key: 'inclinationDeg', label: 'Inclination', unit: '°', step: 'any' },
  { key: 'launchYear', label: 'Launch year', unit: 'year', step: '1' },
];

interface DraftRange {
  min: string;
  max: string;
}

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

export interface FilterPanelProps {
  readonly objects: readonly ObjectMeta[];
  readonly embedded?: boolean;
}

export function FilterPanel({ objects, embedded = false }: FilterPanelProps) {
  const filters = useSelectionStore((s) => s.filters);
  const setFilters = useSelectionStore((s) => s.setFilters);
  const [drafts, setDrafts] = useState<Partial<Record<RangeKey, DraftRange>>>({});

  const shownCount = useMemo(() => {
    if (isEmptyFilters(filters)) return objects.length;
    let count = 0;
    for (const o of objects) if (matchesFilters(o, filters)) count += 1;
    return count;
  }, [objects, filters]);

  const toggleType = (key: TypeFilter) => {
    const next = new Set(filters.types);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setFilters({ ...filters, types: next });
  };

  const toggleClass = (key: FilterClass) => {
    const next = new Set(filters.classes);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setFilters({ ...filters, classes: next });
  };

  const setActive = (active: ObjectFilters['active']) => {
    setFilters({ ...filters, active });
  };

  const updateRange = (key: RangeKey, part: 'min' | 'max', value: string) => {
    const base = drafts[key] ?? rangeToDraft(filters[key]);
    const nextDraft: DraftRange = { ...base, [part]: value };
    setDrafts((prev) => ({ ...prev, [key]: nextDraft }));
    const min = parseBound(nextDraft.min);
    const max = parseBound(nextDraft.max);
    if (min !== null && max !== null && min > max) return;
    setFilters({ ...filters, [key]: { min, max } });
  };

  const clearAll = () => {
    setDrafts({});
    setFilters(EMPTY_FILTERS);
  };

  const empty = isEmptyFilters(filters);

  const body = (
    <div className="filter-panel__inner" role="region" aria-label="Catalogue filters">
      <div className="filter-panel__head">
        <div>
          <h3 className="filter-panel__title">Filters</h3>
          {objects.length === 0 ? (
            <p className="filter-panel__status">Loading the catalogue…</p>
          ) : (
            <p className="filter-panel__count">
              <span className="filter-panel__num">{shownCount.toLocaleString('en-GB')}</span> of{' '}
              <span className="filter-panel__num">{objects.length.toLocaleString('en-GB')}</span> objects
              {empty && <span className="filter-panel__empty">. Everything is shown.</span>}
            </p>
          )}
        </div>
        <button type="button" className="filter-panel__clear" onClick={clearAll} disabled={empty && Object.keys(drafts).length === 0}>
          Clear all
        </button>
      </div>

      <DebrisFamilyChips
        objects={objects}
        selected={filters.family ?? null}
        onSelect={(family) => setFilters({ ...filters, family })}
      />

      <CongestionChart
        objects={objects}
        filters={filters}
        onSelectBand={(min, max) => {
          setDrafts((prev) => ({ ...prev, perigeeKm: { min: min === null ? '' : String(min), max: max === null ? '' : String(max) } }));
          setFilters({ ...filters, perigeeKm: { min, max } });
        }}
      />

      <fieldset className="filter-panel__group">
        <legend className="filter-panel__legend">Type</legend>
        <div className="filter-panel__checks">
          {TYPE_OPTIONS.map(({ key, label }) => (
            <label key={key} className="filter-panel__check">
              <input type="checkbox" checked={filters.types.has(key)} onChange={() => toggleType(key)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="filter-panel__group">
        <legend className="filter-panel__legend">Orbit class</legend>
        <div className="filter-panel__checks">
          {ORBIT_CLASS_ROWS.map(({ key, label, Icon, colorVar }) => (
            <label key={key} className="filter-panel__check">
              <input type="checkbox" checked={filters.classes.has(key)} onChange={() => toggleClass(key)} />
              <Icon size={13} style={{ color: colorVar }} aria-hidden />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="filter-panel__group">
        <legend className="filter-panel__legend">Status</legend>
        <div className="filter-panel__radios">
          {STATUS_OPTIONS.map(({ key, label }) => (
            <label key={key} className="filter-panel__check">
              <input
                type="radio"
                name={embedded ? 'filter-status-sheet' : 'filter-status'}
                checked={filters.active === key}
                onChange={() => setActive(key)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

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
    </div>
  );

  if (embedded) return body;
  return (
    <GlassSurface variant="floating" elevation={3} className="filter-panel">
      {body}
    </GlassSurface>
  );
}
