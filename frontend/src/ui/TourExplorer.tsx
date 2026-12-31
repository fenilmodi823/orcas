import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Compass, X } from 'lucide-react';
import { EMPTY_FILTERS } from '../data/object-filters.js';
import { useCameraStatus } from '../renderer/camera/camera-status.js';
import { applyTourStop, TOUR_STOPS, tourStopById, type TourStop } from '../simulation/tours.js';
import { useSelectionStore } from '../state/selection-store.js';
import { isTypingTarget } from '../state/use-global-hotkeys.js';
import { GlassSurface } from './GlassSurface.js';
import type { ReplayHandle } from './ReplayControl.js';
import './TourExplorer.css';

export interface TourExplorerProps {
  readonly replay?: ReplayHandle;
  readonly onReplay2009?: () => void;
}

/**
 * Summonable NASA Eyes–style "Explore" tours menu + adaptive caption card.
 * Docks bottom-right on desktop and converts to a collapsible top tour HUD
 * banner on phones so it never collides with bottom sheets or the TimeDock.
 */
export function TourExplorer({ replay, onReplay2009 }: TourExplorerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [cardCompact, setCardCompact] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('tour');
    return tourStopById(raw)?.id ?? null;
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const appliedInitialRef = useRef(false);

  const activeIdx = activeId ? TOUR_STOPS.findIndex((s) => s.id === activeId) : -1;
  const activeStop: TourStop | null = activeIdx >= 0 ? (TOUR_STOPS[activeIdx] ?? null) : null;

  const dispatchStop = useCallback(
    (stop: TourStop) => {
      const sel = useSelectionStore.getState();
      applyTourStop(stop, {
        isInReplay: replay?.atMs != null,
        endReplay: () => replay?.end(),
        startReplay2009: () => onReplay2009?.(),
        setFilters: sel.setFilters,
        clearSelection: sel.clearSelection,
        selectNorad: sel.setSelected,
        selectBody: sel.setSelectedBody,
        requestBodyView: (v) => useCameraStatus.getState().requestView(v),
        flyToEarth: () => useCameraStatus.getState().requestEarth(),
      });
    },
    [replay, onReplay2009],
  );

  const goToStop = useCallback(
    (stop: TourStop) => {
      dispatchStop(stop);
      setActiveId(stop.id);
      setMenuOpen(false);
    },
    [dispatchStop],
  );

  useEffect(() => {
    if (appliedInitialRef.current) return;
    appliedInitialRef.current = true;
    const raw = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tour') : null;
    const initial = tourStopById(raw);
    if (initial) dispatchStop(initial);
  }, [dispatchStop]);

  const closeTour = useCallback(() => {
    setActiveId(null);
    setMenuOpen(false);
    setCardCompact(false);
    useSelectionStore.getState().setFilters(EMPTY_FILTERS);
    if (replay?.atMs != null) replay.end();
  }, [replay]);

  useEffect(() => {
    if (!menuOpen && !activeStop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else if (activeStop) setActiveId(null);
      } else if (activeStop && !menuOpen && !isTypingTarget(e.target)) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goToStop(TOUR_STOPS[(activeIdx - 1 + TOUR_STOPS.length) % TOUR_STOPS.length]!);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goToStop(TOUR_STOPS[(activeIdx + 1) % TOUR_STOPS.length]!);
        }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (menuOpen && containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen, activeStop, activeIdx, goToStop]);

  return (
    <div ref={containerRef} className="tour-explorer">
      <button
        type="button"
        className="tour-explorer__btn"
        aria-label="Explore guided tours"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        data-active={menuOpen || activeStop ? '' : undefined}
        onClick={() => setMenuOpen((v) => !v)}
      >
        <Compass size={14} aria-hidden />
        <span className="tour-explorer__btn-label">Explore</span>
      </button>

      {menuOpen && (
        <GlassSurface variant="floating" elevation={3} className="tour-explorer__menu">
          <div className="tour-explorer__menu-head">
            <span className="tour-explorer__menu-title">Guided tours</span>
            <span className="tour-explorer__menu-sub">Real catalogue views</span>
          </div>
          <ul className="tour-explorer__list" role="menu">
            {TOUR_STOPS.map((stop, i) => (
              <li key={stop.id} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className="tour-explorer__item"
                  data-active={stop.id === activeId ? '' : undefined}
                  onClick={() => goToStop(stop)}
                >
                  <span className="tour-explorer__num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="tour-explorer__item-text">
                    <span className="tour-explorer__item-title">{stop.title}</span>
                    <span className="tour-explorer__item-sub">{stop.subtitle}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </GlassSurface>
      )}

      {activeStop && (
        <GlassSurface
          variant="floating"
          elevation={3}
          className="tour-explorer__card"
          data-compact={cardCompact ? '' : undefined}
        >
          <div className="tour-explorer__card-top">
            <span className="tour-explorer__step">
              Tour {activeIdx + 1} / {TOUR_STOPS.length}
              {cardCompact && <span className="tour-explorer__compact-title"> · {activeStop.title}</span>}
            </span>
            <div className="tour-explorer__card-actions">
              {cardCompact && (
                <>
                  <button
                    type="button"
                    className="tour-explorer__icon-btn"
                    aria-label="Previous tour stop"
                    onClick={() => goToStop(TOUR_STOPS[(activeIdx - 1 + TOUR_STOPS.length) % TOUR_STOPS.length]!)}
                  >
                    <ChevronLeft size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="tour-explorer__icon-btn"
                    aria-label="Next tour stop"
                    onClick={() => goToStop(TOUR_STOPS[(activeIdx + 1) % TOUR_STOPS.length]!)}
                  >
                    <ChevronRight size={14} aria-hidden />
                  </button>
                </>
              )}
              <button
                type="button"
                className="tour-explorer__icon-btn"
                aria-label={cardCompact ? 'Expand tour caption' : 'Collapse tour caption'}
                onClick={() => setCardCompact((v) => !v)}
              >
                {cardCompact ? <ChevronDown size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />}
              </button>
              <button type="button" className="tour-explorer__close" aria-label="Exit tour" onClick={closeTour}>
                <X size={14} aria-hidden />
              </button>
            </div>
          </div>

          {!cardCompact && (
            <>
              <h3 className="tour-explorer__card-title">{activeStop.title}</h3>
              <p className="tour-explorer__card-caption">{activeStop.caption}</p>
              <p className="tour-explorer__card-prov">{activeStop.provenance}</p>
              <div className="tour-explorer__card-nav">
                <button
                  type="button"
                  className="tour-explorer__nav-btn"
                  onClick={() => goToStop(TOUR_STOPS[(activeIdx - 1 + TOUR_STOPS.length) % TOUR_STOPS.length]!)}
                >
                  <ChevronLeft size={14} aria-hidden />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  className="tour-explorer__nav-btn"
                  onClick={() => goToStop(TOUR_STOPS[(activeIdx + 1) % TOUR_STOPS.length]!)}
                >
                  <span>Next</span>
                  <ChevronRight size={14} aria-hidden />
                </button>
              </div>
            </>
          )}
        </GlassSurface>
      )}
    </div>
  );
}
