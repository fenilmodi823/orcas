import type { SpacecraftEvent } from '../simulation/spacecraft-events.js';
import './EventsBlock.css';

export interface EventsBlockProps {
  readonly events: readonly SpacecraftEvent[];
  readonly approaches: 'loading' | 'ready' | 'failed';
  readonly inRange: (utcMs: number) => boolean;
  readonly onChoose: (utcMs: number) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatEventUtc(utcMs: number): string {
  const d = new Date(utcMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC`;
}

function formatDistanceKm(km: number): string {
  return km.toLocaleString('en-US', {
    minimumFractionDigits: km < 1000 ? 1 : 0,
    maximumFractionDigits: 1,
  });
}

/**
 * S6c2 Events block: computed exclusively from the Horizons manifest and baked
 * ephemeris, with every row naming its source. Choosing an in-range event moves
 * the simulation clock there without pausing; out-of-range events stay disabled.
 */
export function EventsBlock({ events, approaches, inRange, onChoose }: EventsBlockProps) {
  if (events.length === 0 && approaches === 'ready') return null;

  return (
    <section className="events-block" aria-label="Events">
      <h3 className="events-block__title">Events</h3>
      {events.length > 0 && (
        <ol className="events-block__list">
          {events.map((ev, index) => {
            const enabled = inRange(ev.utcMs);
            return (
              <li key={`${ev.kind}-${ev.utcMs}-${index}`} className="events-block__item">
                <button
                  type="button"
                  className="events-block__row"
                  disabled={!enabled}
                  onClick={() => onChoose(ev.utcMs)}
                >
                  <span className="events-block__headline">
                    <span className="events-block__name">{ev.title}</span>
                    {ev.valueKm !== undefined && (
                      <span className="events-block__dist">
                        <span className="num">{formatDistanceKm(ev.valueKm)}</span>{' '}
                        <span className="events-block__unit">km</span>
                      </span>
                    )}
                  </span>
                  <span className="events-block__time">{formatEventUtc(ev.utcMs)}</span>
                  <span className="events-block__source">{ev.source}</span>
                  {!enabled && (
                    <span className="events-block__out">Outside the simulation&apos;s time range</span>
                  )}
                </button>
                {ev.roughAccuracy && <p className="events-block__note">{ev.roughAccuracy}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {approaches === 'loading' && (
        <p className="events-block__status" role="status">
          Working out closest approaches…
        </p>
      )}
      {approaches === 'failed' && (
        <p className="events-block__status" role="status">
          Closest approaches unavailable: the spacecraft data didn&apos;t load.
        </p>
      )}
    </section>
  );
}
