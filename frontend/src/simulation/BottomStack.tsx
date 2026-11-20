import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { OrbitClassLegend } from '../ui/OrbitClassLegend.js';
import { PanelErrorBoundary } from '../ui/PanelErrorBoundary.js';
import { useChromeRect } from '../ui/use-chrome-rect.js';

/**
 * The bottom edge (Stage B.2 Fix 2): the dock and the credit in one column
 * centred on the viewport (SimulationView.css `.simulation__centre`,
 * mirrored by centre-placement.ts), and the legend in its own corner at
 * equal right and bottom insets. The column's height is published as
 * --centre-h for the phone layout (layout events only, never per frame).
 */
export function BottomStack({ dock, credit }: { readonly dock: ReactNode; readonly credit: ReactNode }) {
  const centre = useRef<HTMLDivElement>(null);
  const legend = useRef<HTMLDivElement>(null);
  useChromeRect(centre, 'bottom');
  useChromeRect(legend, 'legend');
  useLayoutEffect(() => {
    const el = centre.current;
    const host = el?.closest<HTMLElement>('.simulation');
    if (!el || !host) return;
    const publish = () => host.style.setProperty('--centre-h', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(el);
    return () => observer?.disconnect();
  }, []);
  return (
    <>
      <div className="simulation__bottom">
        <div ref={centre} className="simulation__centre">
          <div className="simulation__dock">{dock}</div>
          {credit}
        </div>
      </div>
      <div ref={legend} className="simulation__legend">
        <PanelErrorBoundary label="Orbit class legend">
          <OrbitClassLegend />
        </PanelErrorBoundary>
      </div>
    </>
  );
}
