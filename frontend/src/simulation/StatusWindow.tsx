import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { CatalogProvenance } from '../data/catalog-provenance.js';
import { isHistorical2009Ms } from '../data/historical-2009.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { getChromeRect, subscribeChromeRects } from '../state/chrome-rects.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { Historical2009Panel } from '../ui/Historical2009Panel.js';
import { PanelErrorBoundary } from '../ui/PanelErrorBoundary.js';
import { SiteNotices } from '../ui/SiteNotices.js';
import { StatusPill } from '../ui/StatusPill.js';
import { formatCompactIstChip } from '../time/format-ist-utc.js';
import { epochWords } from '../ui/epoch-words.js';
import type { ReplayHandle } from '../ui/ReplayControl.js';
import type { WarningView } from '../ui/use-conjunction-warning.js';
import { useChromeRect } from '../ui/use-chrome-rect.js';
import { SimulationWarning } from './SimulationWarning.js';
import { statusMaxHeight } from './status-max-height.js';
import type { PendingView } from './use-pending-view.js';
import './StatusWindow.css';

interface StatusWindowProps {
  readonly scene: LiveSceneState;
  readonly provenance: CatalogProvenance;
  readonly replay: ReplayHandle;
  readonly requestView: (view: PendingView, replayAtMs: number) => Promise<boolean>;
  readonly stale: boolean;
  readonly onReplay2009?: () => void;
}

/**
 * Top-right instrument window: element-set epoch header plus collapsible
 * close-approach screening & historical replay panel. Starts collapsed on
 * desktop for an unobstructed 3D view and auto-expands during urgent close
 * approaches or the 2009 Historical Replay.
 */
export function StatusWindow({ scene, provenance, replay, requestView, stale, onReplay2009 }: StatusWindowProps) {
  const root = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useChromeRect(root, 'status');
  const is2009 = isHistorical2009Ms(replay.atMs);
  const [kind, setKind] = useState<WarningView['kind']>('loading');
  const [open, setOpen] = useState(() => is2009);
  const [desktopExpanded, setDesktopExpanded] = useState(false);
  const id = useId();
  const passesId = useId();
  const onKind = useCallback((k: WarningView['kind']) => setKind(k), []);
  const close = useCallback(() => {
    setOpen(false);
    chip.current?.focus();
  }, []);
  const critical = is2009 || kind === 'message';
  const showBody = critical || desktopExpanded;
  const epoch = new Date(provenance.medianEpochMs);
  const { label, value } = epochWords(epoch, provenance.nowMs, stale);
  const chipValue = formatCompactIstChip(epoch.getTime(), provenance.nowMs);

  // Escape closes the open mobile status sheet before global Escape can dismiss a hidden panel underneath (I-2).
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, close]);

  // Grows down to 8 px above the legend or the bottom column when either sits under it.
  useEffect(() => {
    const cap = () => {
      const el = surface.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const below = ['legend', 'bottom'].map(getChromeRect).filter((x): x is DOMRectReadOnly => x !== undefined);
      el.style.setProperty('--status-max-h', `${statusMaxHeight(r, below, 8, window.innerHeight)}px`);
    };
    cap();
    window.addEventListener('resize', cap);
    const off = subscribeChromeRects(cap);
    return () => { off(); window.removeEventListener('resize', cap); };
  }, []);

  return (
    <div
      ref={root}
      className="status-window"
      data-critical={critical ? '' : undefined}
      data-replay-2009={is2009 ? '' : undefined}
      data-open={open ? '' : undefined}
      data-desktop-collapsed={!showBody ? '' : undefined}
    >
      <button
        ref={chip}
        type="button"
        className="status-window__chip"
        aria-expanded={open}
        aria-controls={id}
        title={`${label} ${value}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="status-window__chip-label">{is2009 ? '2009 Replay' : critical ? 'Close approach' : 'Elements'}</span>
        <span className="status-window__chip-value">{is2009 ? 'Iridium–Cosmos' : critical ? 'due' : chipValue}</span>
      </button>
      {/* Outside the button (its children are presentational) and outside any display:none ancestor. */}
      <span className="status-window__sr" aria-live="polite">{critical ? 'Close approach due' : ''}</span>
      <GlassSurface ref={surface} variant="floating" elevation={2} className="status-window__surface" id={id}>
        <button type="button" className="status-window__close" aria-label="Close orbit data and close approaches" onClick={close}>✕</button>
        <section className="status-window__data" aria-label="Orbit data">
          <div className="status-window__bar">
            <StatusPill epoch={epoch} stale={stale} nowMs={provenance.nowMs} />
            {!critical && (
              <button
                type="button"
                className="status-window__toggle"
                aria-expanded={showBody}
                aria-controls={passesId}
                aria-label={showBody ? 'Hide — collapse close approaches and replay' : 'Passes — expand close approaches and replay'}
                onClick={() => setDesktopExpanded((v) => !v)}
              >
                <span className="status-window__toggle-text">{showBody ? 'Hide' : 'Passes'}</span>
                {showBody ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
              </button>
            )}
          </div>
          {!is2009 && (
            <div className="status-window__notices">
              <SiteNotices nowMs={provenance.nowMs} />
            </div>
          )}
        </section>
        <section id={passesId} className="status-window__passes" aria-label={is2009 ? '2009 historical replay' : 'Close approaches'}>
          <PanelErrorBoundary label={is2009 ? '2009 historical replay' : 'Close-approach warning'}>
            {is2009 ? (
              <Historical2009Panel scene={scene} onExit={replay.end} />
            ) : (
              <>
                <p className="status-window__eyebrow">Close-approach screening</p>
                <SimulationWarning scene={scene} provenance={provenance} replay={replay} requestView={requestView} onKind={onKind} />
                {onReplay2009 && (
                  <div className="status-window__hist-wrap">
                    <p className="status-window__eyebrow">Historical replay</p>
                    <div className="status-window__hist">
                      <span>10 Feb 2009 · Iridium 33 / Cosmos 2251</span>
                      <button type="button" className="status-window__hist-btn" onClick={onReplay2009}>
                        Replay 2009
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </PanelErrorBoundary>
        </section>
      </GlassSurface>
    </div>
  );
}
