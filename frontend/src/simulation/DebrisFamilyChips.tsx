import { useMemo } from 'react';
import type { ObjectMeta } from '../data/catalog-types.js';
import {
  countDebrisFamily,
  DEBRIS_FAMILIES,
  debrisFamilyById,
  type DebrisFamilyId,
} from '../data/debris-families.js';
import './DebrisFamilyChips.css';

export interface DebrisFamilyChipsProps {
  readonly objects: readonly ObjectMeta[];
  readonly selected: DebrisFamilyId | null;
  readonly onSelect: (family: DebrisFamilyId | null) => void;
}

/**
 * Historical orbital breakup filter chips (Stage 2): filters directly on real
 * Space-Track `OBJECT_ID` launch prefixes and displays the live surviving
 * fragment count and provenance note (`Rules.md §7`).
 */
export function DebrisFamilyChips({ objects, selected, onSelect }: DebrisFamilyChipsProps) {
  const counts = useMemo(
    () => new Map(DEBRIS_FAMILIES.map((f) => [f.id, countDebrisFamily(objects, f.id)])),
    [objects],
  );
  const active = selected ? debrisFamilyById(selected) : undefined;

  return (
    <fieldset className="filter-panel__group debris-families">
      <legend className="filter-panel__legend">Breakup debris clouds</legend>
      <div className="debris-families__chips">
        {DEBRIS_FAMILIES.map((fam) => {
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
