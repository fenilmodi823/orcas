import { useMemo } from 'react';
import type { ObjectMeta } from '../data/catalog-types.js';
import {
  CONSTELLATION_FAMILIES,
  constellationById,
  countConstellation,
  type ConstellationId,
} from '../data/constellation-families.js';
import './DebrisFamilyChips.css';

export interface ConstellationChipsProps {
  readonly objects: readonly ObjectMeta[];
  readonly selected: ConstellationId | null;
  readonly onSelect: (constellation: ConstellationId | null) => void;
}

/**
 * Curated operational constellation explorer chips: filters directly on real
 * Space-Track GP fields (`OBJECT_NAME`, `OrbitClass`, `MEAN_MOTION`) and
 * displays the live object count and provenance note (`Rules.md §7`).
 */
export function ConstellationChips({ objects, selected, onSelect }: ConstellationChipsProps) {
  const counts = useMemo(
    () => new Map(CONSTELLATION_FAMILIES.map((c) => [c.id, countConstellation(objects, c.id)])),
    [objects],
  );
  const active = selected ? constellationById(selected) : undefined;

  return (
    <fieldset className="filter-panel__group debris-families">
      <legend className="filter-panel__legend">Operational constellations</legend>
      <div className="debris-families__chips">
        {CONSTELLATION_FAMILIES.map((fam) => {
          const isSelected = selected === fam.id;
          const count = counts.get(fam.id) ?? 0;
          return (
            <button
              key={fam.id}
              type="button"
              className="debris-families__chip"
              aria-pressed={isSelected}
              data-active={isSelected ? '' : undefined}
              onClick={() => onSelect(isSelected ? null : fam.id)}
            >
              <span>{fam.label}</span>
              <span className="debris-families__count">{count.toLocaleString('en-GB')}</span>
            </button>
          );
        })}
      </div>
      {active && <p className="debris-families__note">{active.provenance}</p>}
    </fieldset>
  );
}
