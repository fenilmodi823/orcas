import { useMemo, useState } from 'react';
import type { ObjectMeta } from '../data/catalog-types.js';
import {
  EMPTY_FILTERS,
  isEmptyFilters,
  matchesFilters,
  type ObjectFilters,
  type TypeFilter,
} from '../data/object-filters.js';
import { useSelectionStore, type FilterClass } from '../state/selection-store.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { CongestionChart } from '../ui/CongestionChart.js';
import { ORBIT_CLASS_ROWS } from '../ui/orbit-class-rows.js';
import { ConstellationChips } from './ConstellationChips.js';
import { DebrisFamilyChips } from './DebrisFamilyChips.js';
import { FilterPanelRanges, type DraftRange, type RangeKey } from './FilterPanelRanges.js';
import { SceneOverlaysGroup } from './SceneOverlaysGroup.js';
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

      <ConstellationChips
        objects={objects}
        selected={filters.constellation ?? null}
        onSelect={(constellation) =>
          setFilters({ ...filters, constellation, family: constellation ? null : filters.family })
        }
      />

      <DebrisFamilyChips
        objects={objects}
        selected={filters.family ?? null}
        onSelect={(family) =>
          setFilters({ ...filters, family, constellation: family ? null : filters.constellation })
        }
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

      <FilterPanelRanges
        filters={filters}
        drafts={drafts}
        setDrafts={setDrafts}
        setFilters={setFilters}
      />

      <SceneOverlaysGroup />
    </div>
  );

  if (embedded) return body;
  return (
    <GlassSurface variant="floating" elevation={3} className="filter-panel">
      {body}
    </GlassSurface>
  );
}
