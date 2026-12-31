import { useEffect, useRef, useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import './ShareViewButton.css';

async function copyCurrentUrl(): Promise<boolean> {
  const url = window.location.href;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fall through to temporary textarea fallback.
  }
  try {
    const el = document.createElement('textarea');
    el.value = url;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 1-click Share button in the simulation header (Stage 7).
 * Copies the full current deep-link URL (selected object/body, epoch, rate,
 * filters, debris family, or replay state) to the user's clipboard.
 */
export function ShareViewButton() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  const handleClick = () => {
    void copyCurrentUrl().then((ok) => {
      if (!ok) return;
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <button
      type="button"
      className="share-view-btn"
      data-copied={copied || undefined}
      onClick={handleClick}
      aria-label={copied ? 'Copied — view link copied to clipboard' : 'Share — copy shareable link to this view'}
      title="Copy shareable link to this view"
    >
      {copied ? <Check size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
      <span className="share-view-btn__label">{copied ? 'Copied' : 'Share'}</span>
    </button>
  );
}
