import { useEffect, useRef } from 'react';
import { isHistorical2009Ms } from '../data/historical-2009.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { bodyById } from '../renderer/solar/bodies.js';
import { useCameraStatus } from '../renderer/camera/camera-status.js';
import { getChromeRect, subscribeChromeRects } from '../state/chrome-rects.js';
import { useSelectionStore } from '../state/selection-store.js';
import { Breadcrumb, type Crumb } from '../ui/Breadcrumb.js';
import { DistanceToolPopover } from '../ui/DistanceToolPopover.js';
import type { ReplayHandle } from '../ui/ReplayControl.js';
import { SceneToggle } from '../ui/SceneToggle.js';
import { ShareViewButton } from '../ui/ShareViewButton.js';
import { TourExplorer } from '../ui/TourExplorer.js';
import { useChromeRect } from '../ui/use-chrome-rect.js';
import { HeaderSearch } from './HeaderSearch.js';
import { useSelectedBody } from './use-selected-body.js';

interface SimulationHeaderProps {
  readonly scene: LiveSceneState;
  readonly replay?: ReplayHandle;
  readonly onReplay2009?: () => void;
}

/**
 * The one-line header (Stage B §5.3). Left, after the brand mark the landing
 * sequence keeps: the scene button and NASA Eyes' trail, "Solar System ▸ Jupiter ▸ Io"
 * (the planet crumb flies to the planet; a satellite sits under the Earth, a moon
 * under its planet). Right end: the Stage C search slot, beside the status window
 * (the element-set epoch lives there, always on screen).
 */
export function SimulationHeader({ scene, replay, onReplay2009 }: SimulationHeaderProps) {
  const meta = scene.selectedObjectMeta;
  const body = useSelectedBody();
  const setSelectedBody = useSelectionStore((s) => s.setSelectedBody);

  const root = useRef<HTMLElement>(null);
  useChromeRect(root, 'header');

  // Mirror the live measured width of StatusWindow so the header never overlaps it at any tier or zoom.
  useEffect(() => {
    const sync = () => {
      const el = root.current;
      if (!el) return;
      const r = getChromeRect('status');
      if (r && r.width > 0) el.style.setProperty('--status-live-w', `${Math.ceil(r.width)}px`);
      else el.style.removeProperty('--status-live-w');
    };
    sync();
    const off = subscribeChromeRects(sync);
    window.addEventListener('resize', sync);
    return () => {
      off();
      window.removeEventListener('resize', sync);
    };
  }, []);
  const atEarth = useCameraStatus((s) => s.scene) === 'earth';
  const crumbs: Crumb[] = [];
  const parent = meta ? bodyById('earth') : body?.parent ? bodyById(body.parent) : undefined;
  if (parent) crumbs.push({ label: parent.name, onSelect: () => setSelectedBody(parent.id) });
  if (meta) crumbs.push({ label: meta.name });
  else if (body) crumbs.push({ label: body.name });
  // The scene button names the other scene; a leading crumb of the same name would read "Earth ▸ Earth".
  if (crumbs[0]?.label === (atEarth ? 'Solar System' : 'Earth')) crumbs.shift();

  useEffect(() => {
    if (isHistorical2009Ms(replay?.atMs)) {
      document.title = '10 Feb 2009 Collision Replay · ORCAS';
    } else if (meta) {
      document.title = `${meta.name} · ORCAS`;
    } else if (body) {
      document.title = `${body.name} · ORCAS`;
    } else {
      document.title = 'ORCAS — Live Orbital Simulation';
    }
  }, [replay?.atMs, meta, body]);

  return (
    <header ref={root} className="simulation__header">
      <div className="simulation__trail">
        <SceneToggle />
        {crumbs.length > 0 && <Breadcrumb crumbs={crumbs} />}
      </div>
      <div className="simulation__header-slot" data-slot="search">
        <TourExplorer replay={replay} onReplay2009={onReplay2009} />
        <DistanceToolPopover scene={scene} />
        <ShareViewButton />
        <HeaderSearch objects={scene.objects} />
      </div>
    </header>
  );
}
