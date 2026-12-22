import { useState } from 'react';
import { formatEpochUtc } from '../data/catalog-provenance.js';
import { formatIstParts } from '../time/format-ist-utc.js';
import { parseUtcInput } from '../time/utc-input.js';
import './TimeClock.css';

export interface TimeClockProps {
  time: Date;
  /** A typed time, ms since the Unix epoch, UTC. */
  onSetTime: (epochMs: number) => void;
}

/**
 * The dock's clock: shows IST with the UTC equivalent in brackets, and opens a
 * UTC text input on click so exact orbital timestamps can still be typed directly.
 */
export function TimeClock({ time, onSetTime }: TimeClockProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const parts = formatIstParts(time.getTime());

  if (draft === null) {
    return (
      <button
        type="button"
        className="time-clock"
        onClick={() => {
          setDraft(formatEpochUtc(time.getTime()).replace(/ UTC$/, ''));
          setError(false);
        }}
        aria-label={`${parts.full}. Go to another time`}
      >
        <span className="time-clock__ist">{parts.ist}</span>
        <span className="time-clock__utc">{parts.utcBracket}</span>
      </button>
    );
  }

  function close() {
    setDraft(null);
    setError(false);
  }

  return (
    <span className="time-clock time-clock--editing">
      <input
        className="time-clock__input"
        aria-label="Go to time (UTC)"
        aria-invalid={error}
        value={draft}
        autoFocus
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={close}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') close();
          if (event.key !== 'Enter') return;
          const ms = parseUtcInput(draft);
          if (ms === null) return setError(true);
          close();
          onSetTime(ms);
        }}
      />
      <span className="time-clock__zone">UTC</span>
      {error && (
        <span role="alert" className="time-clock__error">
          Use YYYY-MM-DD HH:MM:SS (UTC)
        </span>
      )}
    </span>
  );
}
