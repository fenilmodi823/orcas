import type { KeyboardEvent, RefObject } from 'react';
import { Search, X } from 'lucide-react';
import type { ObjectMeta } from '../data/catalog-types.js';
import type { SearchEntry } from '../data/search-index.js';
import { BottomSheet } from '../ui/BottomSheet.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { FilterPanel } from './FilterPanel.js';
import { HeaderSearchResults } from './HeaderSearchResults.js';

interface HeaderSearchSheetProps {
  readonly listId: string;
  readonly query: string;
  readonly results: readonly SearchEntry[];
  readonly total: number;
  readonly activeIndex: number;
  readonly objects: readonly ObjectMeta[];
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly onQueryChange: (value: string) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onHover: (index: number) => void;
  readonly onSelect: (id: string) => void;
  readonly onClose: () => void;
}

export function HeaderSearchSheet({
  listId,
  query,
  results,
  total,
  activeIndex,
  objects,
  inputRef,
  onQueryChange,
  onKeyDown,
  onHover,
  onSelect,
  onClose,
}: HeaderSearchSheetProps) {
  return (
    <div className="header-search__sheet-wrap">
      <BottomSheet label="Search and filters" chromeId="search-sheet" initialSnap="full">
        <GlassSurface variant="floating" elevation={3} className="header-search__sheet">
          <div className="header-search__sheet-head">
            <div className="header-search__box header-search__box--full">
              <Search className="header-search__icon" size={14} aria-hidden />
              <input
                ref={inputRef}
                type="text"
                className="header-search__input header-search__input--full"
                aria-label="Search objects (mobile)"
                placeholder="Search objects"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={onKeyDown}
              />
              {query && (
                <button
                  type="button"
                  className="header-search__clear"
                  aria-label="Clear search"
                  onClick={() => {
                    onQueryChange('');
                    inputRef.current?.focus();
                  }}
                >
                  <X size={14} aria-hidden />
                </button>
              )}
            </div>
            <button type="button" className="header-search__sheet-close" aria-label="Close search and filters" onClick={onClose}>
              <X size={16} aria-hidden />
            </button>
          </div>
          <div className="header-search__sheet-body">
            <HeaderSearchResults
              id={`${listId}-sheet`}
              query={query}
              results={results}
              total={total}
              activeIndex={activeIndex}
              onHover={onHover}
              onSelect={onSelect}
            />
            <FilterPanel objects={objects} embedded />
          </div>
        </GlassSurface>
      </BottomSheet>
    </div>
  );
}
