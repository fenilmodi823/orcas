import { useViewStore } from '../state/view-store.js';
import './DebrisToggle.css';

/**
 * NASA Eyes coverage standard (Rules §10): hides objects whose element sets
 * have aged outside their trusted SGP4 window (LEO +5 d / other +14 d, -3 d)
 * unless the user turns this off to inspect extrapolated trajectories.
 */
export function CoverageToggle() {
  const hideExtrapolated = useViewStore((state) => state.hideExtrapolated);
  const toggleHideExtrapolated = useViewStore((state) => state.toggleHideExtrapolated);

  return (
    <label className="debris-toggle">
      <input type="checkbox" checked={hideExtrapolated} onChange={toggleHideExtrapolated} />
      <span className="debris-toggle__label">Hide extrapolated orbits</span>
    </label>
  );
}
