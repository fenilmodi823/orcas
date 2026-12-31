import type { ReactElement } from 'react';
import { useOverlayStore, type OverlayKey } from '../state/overlay-store.js';

const OVERLAY_OPTIONS: readonly { readonly key: OverlayKey; readonly label: string }[] = [
  { key: 'equatorialGrid', label: 'Equatorial grid (J2000)' },
  { key: 'eclipticGrid', label: 'Ecliptic plane (AU rings)' },
  { key: 'altitudeShells', label: 'LEO / MEO / GEO shells' },
];

export function SceneOverlaysGroup(): ReactElement {
  const equatorialGrid = useOverlayStore((s) => s.equatorialGrid);
  const eclipticGrid = useOverlayStore((s) => s.eclipticGrid);
  const altitudeShells = useOverlayStore((s) => s.altitudeShells);
  const toggleOverlay = useOverlayStore((s) => s.toggleOverlay);

  const values: Record<OverlayKey, boolean> = {
    equatorialGrid,
    eclipticGrid,
    altitudeShells,
  };

  return (
    <fieldset className="filter-panel__group">
      <legend className="filter-panel__legend">3D reference grids</legend>
      <div className="filter-panel__checks">
        {OVERLAY_OPTIONS.map(({ key, label }) => (
          <label key={key} className="filter-panel__check">
            <input type="checkbox" checked={values[key]} onChange={() => toggleOverlay(key)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
