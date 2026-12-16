import { useRef, useState, type PointerEvent, type ReactNode, type TransitionEvent } from 'react';
import { setChromeRect } from '../state/chrome-rects.js';
import { snapAfterDrag, type SheetSnap } from './sheet-drag.js';
import { useChromeRect } from './use-chrome-rect.js';
import './BottomSheet.css';

interface BottomSheetProps {
  readonly label: string;
  readonly chromeId: string;
  readonly initialSnap?: SheetSnap;
  readonly children: ReactNode;
}

/**
 * A phone bottom sheet (Stage B.2): peek or full, from a tap on the handle or
 * a drag. On wider tiers CSS makes the wrapper `display: contents` and hides
 * the handle, so the same tree is the desktop panel and nothing remounts when
 * the tier changes. The caller keys it by selection, so a new object starts at
 * peek. The drag moves the sheet by `transform` on the element, never React
 * state per pointer move.
 */
export function BottomSheet({ label, chromeId, initialSnap = 'peek', children }: BottomSheetProps) {
  const [snap, setSnap] = useState<SheetSnap>(initialSnap);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; moved: boolean; ended: boolean } | null>(null);
  useChromeRect(root, chromeId, snap);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    drag.current = { y: e.clientY, moved: false, ended: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const el = root.current;
    if (!d || d.ended || !el) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 8) d.moved = true;
    el.style.setProperty('--drag-y', `${dy}px`);
  };
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    root.current?.style.removeProperty('--drag-y');
    if (d) d.ended = true;
    if (d?.moved) setSnap((s) => snapAfterDrag(s, e.clientY - d.y));
    // Keep `moved` for the click that follows this pointerup, then forget it.
    setTimeout(() => { drag.current = null; }, 0);
  };
  const onCancelDrag = () => {
    if (!drag.current || drag.current.ended) return;
    root.current?.style.removeProperty('--drag-y');
    drag.current = null;
  };
  const onClick = () => {
    if (drag.current?.moved) return;
    setSnap((s) => (s === 'full' ? 'peek' : 'full'));
  };

  // The layout-effect measure lands at t=0 of the transform transition; re-measure at its end.
  const onTransitionEnd = (e: TransitionEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform' || !root.current) return;
    setChromeRect(chromeId, root.current.getBoundingClientRect());
  };

  return (
    <div ref={root} className="sheet" data-snap={snap} onTransitionEnd={onTransitionEnd}>
      <button
        type="button"
        className="sheet__handle"
        aria-expanded={snap === 'full'}
        aria-label={`${snap === 'full' ? 'Shrink' : 'Expand'} ${label}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onCancelDrag}
        onLostPointerCapture={onCancelDrag}
        onClick={onClick}
      />
      {children}
    </div>
  );
}
