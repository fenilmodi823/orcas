import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { ObjectMeta } from '../data/catalog-types.js';
import { buildSearchIndex, searchIndex } from '../data/search-index.js';
import { countActiveFilters } from '../data/object-filters.js';
import { BODIES, bodySubtitle, isBodyId } from '../renderer/solar/bodies.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { FilterPanel } from './FilterPanel.js';
import { HeaderSearchResults } from './HeaderSearchResults.js';
import { HeaderSearchSheet } from './HeaderSearchSheet.js';
import './HeaderSearch.css';

const RESULT_LIMIT = 50;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
}

export interface HeaderSearchProps {
  readonly objects: readonly ObjectMeta[];
}

export function HeaderSearch({ objects = [] }: HeaderSearchProps) {
  const query = useSelectionStore((s) => s.searchQuery);
  const setQuery = useSelectionStore((s) => s.setSearchQuery);
  const filters = useSelectionStore((s) => s.filters);
  const setSelected = useSelectionStore((s) => s.setSelected);
  const setSelectedBody = useSelectionStore((s) => s.setSelectedBody);

  const [listOpen, setListOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const mobileBtnRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const index = useMemo(
    () => buildSearchIndex(objects, BODIES.map((b) => ({ id: b.id, name: b.name, detail: bodySubtitle(b) }))),
    [objects],
  );
  const { results, total } = useMemo(() => searchIndex(index, query, RESULT_LIMIT), [index, query]);
  const activeFilterCount = countActiveFilters(filters);
  const safeActiveIdx = results.length === 0 ? 0 : Math.min(activeIdx, results.length - 1);

  const selectEntry = useCallback(
    (id: string) => {
      if (isBodyId(id)) setSelectedBody(id);
      else setSelected(id as ObjectMeta['norad']);
      setListOpen(false);
      setSheetOpen(false);
    },
    [setSelected, setSelectedBody],
  );

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    mobileBtnRef.current?.focus();
  }, []);

  const focusSearch = useCallback(() => {
    const compact = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 63.99rem)').matches;
    setFiltersOpen(false);
    if (compact) {
      setSheetOpen(true);
      setTimeout(() => sheetInputRef.current?.focus(), 0);
    } else {
      inputRef.current?.focus();
      setListOpen(true);
    }
  }, []);

  useEffect(() => {
    return useViewStore.subscribe((state, prev) => {
      if (state.searchOpen && !prev.searchOpen) {
        focusSearch();
        useViewStore.getState().closeSearch();
      }
    });
  }, [focusSearch]);

  const showDropdown = listOpen && query.trim().length > 0;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && !isTypingTarget(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        focusSearch();
      } else if (event.key === 'Escape') {
        if (filtersOpen) {
          event.stopPropagation();
          setFiltersOpen(false);
          filterBtnRef.current?.focus();
        } else if (sheetOpen) {
          event.stopPropagation();
          closeSheet();
        } else if (showDropdown && event.target !== inputRef.current && containerRef.current?.contains(event.target as Node)) {
          event.stopPropagation();
          setListOpen(false);
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [focusSearch, filtersOpen, sheetOpen, showDropdown, closeSheet]);

  useEffect(() => {
    if (!listOpen && !filtersOpen && !sheetOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setListOpen(false);
        if (filtersOpen) setFiltersOpen(false);
        if (sheetOpen && typeof window !== 'undefined' && window.matchMedia?.('(min-width: 48rem)').matches) {
          setSheetOpen(false);
        }
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [listOpen, filtersOpen, sheetOpen]);

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setListOpen(true);
      if (results.length > 0) setActiveIdx((i) => (i + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length > 0) setActiveIdx((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === 'Enter' && results.length > 0) {
      event.preventDefault();
      selectEntry(results[safeActiveIdx].id);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setQuery('');
      setListOpen(false);
    }
  };

  const filterLabel = activeFilterCount > 0 ? `Filters, ${activeFilterCount} on` : 'Filters';
  const activeOptionId = showDropdown && results.length > 0 ? `${listId}-opt-${safeActiveIdx}` : undefined;

  return (
    <div ref={containerRef} className="header-search">
      <div className="header-search__desktop">
        <div className="header-search__box">
          <Search className="header-search__icon" size={14} aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            className="header-search__input"
            aria-label="Search objects"
            aria-expanded={showDropdown && results.length > 0}
            aria-controls={showDropdown && results.length > 0 ? listId : undefined}
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            placeholder="Search objects"
            value={query}
            onFocus={() => { setFiltersOpen(false); setListOpen(true); }}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
              setListOpen(true);
            }}
            onKeyDown={onInputKeyDown}
          />
          {query && (
            <button
              type="button"
              className="header-search__clear"
              aria-label="Clear search"
              onClick={() => { setQuery(''); inputRef.current?.focus(); }}
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </div>

        <button
          ref={filterBtnRef}
          type="button"
          className="header-search__filter-btn"
          aria-expanded={filtersOpen}
          aria-haspopup="dialog"
          data-active={activeFilterCount > 0 ? '' : undefined}
          onClick={() => { setFiltersOpen((v) => !v); setListOpen(false); }}
        >
          <SlidersHorizontal size={14} aria-hidden />
          <span>{filterLabel}</span>
        </button>

        {showDropdown && (
          <GlassSurface variant="floating" elevation={3} className="header-search__dropdown">
            <HeaderSearchResults id={listId} query={query} results={results} total={total} activeIndex={safeActiveIdx} onHover={setActiveIdx} onSelect={selectEntry} />
          </GlassSurface>
        )}

        {filtersOpen && (
          <div className="header-search__popover">
            <FilterPanel objects={objects} />
          </div>
        )}
      </div>

      <button
        ref={mobileBtnRef}
        type="button"
        className="header-search__mobile-btn"
        aria-label={activeFilterCount > 0 ? `Search and filters (${activeFilterCount} on)` : 'Search and filters'}
        aria-expanded={sheetOpen}
        data-active={activeFilterCount > 0 ? '' : undefined}
        onClick={() => { setSheetOpen((v) => !v); setTimeout(() => sheetInputRef.current?.focus(), 0); }}
      >
        <Search size={16} aria-hidden />
      </button>

      {sheetOpen && (
        <HeaderSearchSheet
          listId={listId}
          query={query}
          results={results}
          total={total}
          activeIndex={safeActiveIdx}
          objects={objects}
          inputRef={sheetInputRef}
          onQueryChange={(v) => { setQuery(v); setActiveIdx(0); }}
          onKeyDown={onInputKeyDown}
          onHover={setActiveIdx}
          onSelect={selectEntry}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}
