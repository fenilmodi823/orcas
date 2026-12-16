import type { SearchEntry } from '../data/search-index.js';

interface HeaderSearchResultsProps {
  readonly id: string;
  readonly query: string;
  readonly results: readonly SearchEntry[];
  readonly total: number;
  readonly activeIndex: number;
  readonly onHover: (index: number) => void;
  readonly onSelect: (id: string) => void;
}

export function HeaderSearchResults({
  id,
  query,
  results,
  total,
  activeIndex,
  onHover,
  onSelect,
}: HeaderSearchResultsProps) {
  const trimmed = query.trim();
  if (!trimmed) return null;
  if (total === 0) {
    return (
      <p className="header-search__empty" role="status">
        No match for &apos;{trimmed}&apos;
      </p>
    );
  }
  return (
    <>
      {total > results.length && (
        <p className="header-search__cap">
          Showing {results.length} of {total}
        </p>
      )}
      <ul id={id} className="header-search__list" role="listbox" aria-label="Search results">
        {results.map((entry, i) => (
          <li key={entry.id} id={`${id}-opt-${i}`} role="option" aria-selected={i === activeIndex}>
            <button
              type="button"
              className="header-search__row"
              data-active={i === activeIndex ? '' : undefined}
              onMouseEnter={() => onHover(i)}
              onClick={() => onSelect(entry.id)}
            >
              <span className="header-search__name">{entry.name}</span>
              <span className="header-search__detail">{entry.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
