import { useEffect, useRef } from 'react';
import { GlassSurface } from './GlassSurface.js';
import { useChromeRect } from './use-chrome-rect.js';
import './ObjectNotFound.css';

export interface ObjectNotFoundProps {
  readonly requestedId: string;
  readonly onClear: () => void;
}

/**
 * Shown in the left panel slot when `?object=<id>` names a NORAD ID absent
 * from the loaded catalogue (R3 B.33, Stage C own choice 5).
 */
export function ObjectNotFound({ requestedId, onClear }: ObjectNotFoundProps) {
  const root = useRef<HTMLDivElement>(null);
  useChromeRect(root, 'object-panel');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClear();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClear]);

  return (
    <GlassSurface ref={root} variant="floating" elevation={3} className="object-not-found">
      <p className="object-not-found__msg" role="status">
        No object <span className="object-not-found__id">{requestedId}</span> in this data
      </p>
      <button type="button" className="object-not-found__clear" onClick={onClear}>
        Clear
      </button>
    </GlassSurface>
  );
}
