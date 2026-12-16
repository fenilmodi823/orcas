import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { CatalogProvenance } from '../data/catalog-provenance.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { getChromeRect, subscribeChromeRects } from '../state/chrome-rects.js';
import { GlassSurface } from '../ui/GlassSurface.js';
import { PanelErrorBoundary } from '../ui/PanelErrorBoundary.js';
import { SiteNotices } from '../ui/SiteNotices.js';
import { StatusPill } from '../ui/StatusPill.js';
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
}

/**
 * The top-right instrument window (Stage B.2 Fix 3): the element-set epoch and
 * the coverage note, then the close-approach section, on one glass surface.
 * On phones and short screens CSS shows only the chip; tapping it opens the
 * same surface full height. One tree on every tier, so nothing remounts when
 * the tier changes (a rotated phone keeps the warning's state).
 */
export function StatusWindow({ scene, provenance, replay, requestView, stale }: StatusWindowProps) {
  const root = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  useChromeRect(root, 'status');
  const [kind, setKind] = useState<WarningView['kind']>('loading');
  const [open, setOpen] = useState(false);
  const id = useId();
  const onKind = useCallback((k: WarningView['kind']) => setKind(k), []);
  const close = useCallback(() => {
    setOpen(false);
    chip.current?.focus();
  }, []);
  const critical = kind === 'message';
  const epoch = new Date(provenance.medianEpochMs);
  const { label, value } = epochWords(epoch, provenance.nowMs, stale);

  // Escape closes the open status sheet before global Escape can dismiss a hidden panel underneath (I-2).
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
    <div ref={root} className="status-window" data-critical={critical ? '' : undefined} data-open={open ? '' : undefined}>
      <button ref={chip} type="button" className="status-window__chip" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className="status-window__chip-label">{critical ? 'Close approach' : label}</span>
        <span className="status-window__chip-value">{critical ? 'due' : value}</span>
      </button>
      {/* Outside the button (its children are presentational) and outside any display:none ancestor. */}
      <span className="status-window__sr" aria-live="polite">{critical ? 'Close approach due' : ''}</span>
      <GlassSurface ref={surface} variant="floating" elevation={2} className="status-window__surface" id={id}>
        <button type="button" className="status-window__close" aria-label="Close orbit data and close approaches" onClick={close}>✕</button>
        <section className="status-window__data" aria-label="Orbit data">
          <StatusPill epoch={epoch} stale={stale} nowMs={provenance.nowMs} />
          <SiteNotices nowMs={provenance.nowMs} />
        </section>
        <section className="status-window__passes" aria-label="Close approaches">
          <PanelErrorBoundary label="Close-approach warning">
            <SimulationWarning scene={scene} provenance={provenance} replay={replay} requestView={requestView} onKind={onKind} />
          </PanelErrorBoundary>
        </section>
      </GlassSurface>
    </div>
  );
}
