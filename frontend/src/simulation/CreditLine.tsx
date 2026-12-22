import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './CreditLine.css';

export interface CreditLineProps {
  /** Always on screen, one line naming every source (RA-14 §2.3, RA14.D3; Stage B §5.7). */
  readonly required: string;
  /** The full wording of every credit, word for word, behind the Sources control. */
  readonly sources: readonly string[];
}

/**
 * Compact map-credit line. Required attributions stay visible in a low-profile
 * bottom pill; clicking Sources opens a centered, scrollable modal dialog so
 * the full catalogue and 3D-model credit list is easy to read on any screen.
 */
export function CreditLine({ required, sources }: CreditLineProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  const close = useCallback(() => {
    if (detailsRef.current) detailsRef.current.open = false;
    setOpen(false);
  }, []);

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

  return (
    <div className="credit-line">
      <p className="credit-line__required">{required}</p>
      <details
        ref={detailsRef}
        className="credit-line__sources"
        onToggle={(e) => setOpen(e.currentTarget.open)}
      >
        <summary className="credit-line__toggle">Sources</summary>
        <div className="credit-line__backdrop" onClick={close}>
          <div
            className="credit-line__list"
            role="dialog"
            aria-modal="true"
            aria-label="Data and 3D model sources"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="credit-line__modal-head">
              <div>
                <h2 className="credit-line__modal-title">Data &amp; 3D Model Sources</h2>
                <p className="credit-line__modal-sub">{sources.length} attributions</p>
              </div>
              <button
                type="button"
                className="credit-line__modal-close"
                aria-label="Close sources"
                onClick={close}
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <div className="credit-line__modal-body">
              {sources.map((credit) => (
                <p key={credit} className="credit-line__item">{credit}</p>
              ))}
            </div>
          </div>
        </div>
      </details>
      <a
        className="credit-line__link"
        href="https://orcas-portfolio.vercel.app/projects/orcas"
        target="_blank"
        rel="noopener"
      >
        About ORCAS<span aria-hidden="true"> ↗</span>
      </a>
    </div>
  );
}
