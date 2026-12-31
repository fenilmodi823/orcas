import {
  HISTORICAL_2009_COSMOS_NORAD,
  HISTORICAL_2009_FACTS,
  HISTORICAL_2009_IRIDIUM_NORAD,
  HISTORICAL_2009_RECORDS,
  HISTORICAL_2009_TCA_MS,
} from '../data/historical-2009.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { useSimulationClock } from '../simulation/use-simulation-clock.js';
import { useSimulationStore } from '../state/simulation-store.js';
import { BPlaneCard } from './BPlaneCard.js';
import { ManeuverSandbox } from './ManeuverSandbox.js';
import './Historical2009Panel.css';

interface Props {
  readonly scene: LiveSceneState;
  readonly onExit: () => void;
}

function formatSeparation(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return '—';
  if (km < 2) return `${(km * 1000).toFixed(1)} m`;
  return `${km.toFixed(2)} km`;
}

function formatCountdown(deltaMs: number): string {
  if (!Number.isFinite(deltaMs)) return '—';
  const sign = deltaMs <= 0 ? 'T−' : 'T+';
  const totalSec = Math.abs(deltaMs) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec - mins * 60;
  const secText = totalSec < 10 ? secs.toFixed(1).padStart(4, '0') : Math.floor(secs).toString().padStart(2, '0');
  return `${sign}${String(mins).padStart(2, '0')}:${secText}`;
}

/**
 * Live telemetry & honest provenance card for the 10 February 2009 Iridium 33 /
 * Cosmos 2251 historical collision replay. Reads live SGP4 positions from the
 * shared simulation frame buffer so separation updates smoothly in real time.
 */
export function Historical2009Panel({ scene, onExit }: Props) {
  const nowMs = useSimulationClock(scene.loop).getTime();
  const frame = scene.loop.frameStateRef.current;
  const idxI = scene.byNorad[HISTORICAL_2009_IRIDIUM_NORAD];
  const idxC = scene.byNorad[HISTORICAL_2009_COSMOS_NORAD];

  let separationKm: number | null = null;
  if (idxI !== undefined && idxC !== undefined && idxI < frame.count && idxC < frame.count) {
    const dx = (frame.positions[idxI * 3] ?? NaN) - (frame.positions[idxC * 3] ?? NaN);
    const dy = (frame.positions[idxI * 3 + 1] ?? NaN) - (frame.positions[idxC * 3 + 1] ?? NaN);
    const dz = (frame.positions[idxI * 3 + 2] ?? NaN) - (frame.positions[idxC * 3 + 2] ?? NaN);
    const dist = Math.hypot(dx, dy, dz);
    if (Number.isFinite(dist)) separationKm = dist;
  }

  const jump = (targetMs: number, pause: boolean) => {
    const store = useSimulationStore.getState();
    store.leaveLive();
    if (pause) store.pause();
    else store.play();
    scene.loop.scrubTo(targetMs);
  };

  return (
    <div className="hist-2009" role="region" aria-label="2009 Iridium 33 and Cosmos 2251 historical replay">
      <p className="hist-2009__eyebrow">Historical collision replay</p>
      <p className="hist-2009__title">{HISTORICAL_2009_FACTS.title}</p>

      <div className="hist-2009__live">
        <div>
          <span className="hist-2009__k">Live separation</span>
          <span className="hist-2009__v hist-2009__v--cyan">{formatSeparation(separationKm)}</span>
        </div>
        <div>
          <span className="hist-2009__k">Closest approach</span>
          <span className="hist-2009__v">{formatCountdown(nowMs - HISTORICAL_2009_TCA_MS)}</span>
        </div>
      </div>

      <dl className="hist-2009__facts">
        <div>
          <dt>Pre-event miss</dt>
          <dd>{HISTORICAL_2009_FACTS.preEventMissLabel}</dd>
        </div>
        <div>
          <dt>Relative speed</dt>
          <dd>{HISTORICAL_2009_FACTS.relativeSpeedLabel}</dd>
        </div>
        <div>
          <dt>Altitude</dt>
          <dd>{HISTORICAL_2009_FACTS.altitudeLabel}</dd>
        </div>
        <div>
          <dt>Maximum P<sub>c</sub></dt>
          <dd>{HISTORICAL_2009_FACTS.maxPcLabel}</dd>
        </div>
      </dl>

      <p className="hist-2009__note">{HISTORICAL_2009_FACTS.sourceLabel}. SGP4 propagation in browser.</p>

      <div className="hist-2009__actions">
        <button type="button" className="hist-2009__btn" onClick={() => jump(HISTORICAL_2009_TCA_MS - 30_000, false)}>
          T−30s
        </button>
        <button type="button" className="hist-2009__btn" onClick={() => jump(HISTORICAL_2009_TCA_MS, true)}>
          At TCA
        </button>
        <button type="button" className="hist-2009__btn hist-2009__btn--exit" onClick={onExit}>
          Exit replay
        </button>
      </div>

      <BPlaneCard
        primaryOmm={HISTORICAL_2009_RECORDS[0]!}
        secondaryOmm={HISTORICAL_2009_RECORDS[1]!}
        primaryNorad={HISTORICAL_2009_IRIDIUM_NORAD}
        secondaryNorad={HISTORICAL_2009_COSMOS_NORAD}
        tcaMs={HISTORICAL_2009_TCA_MS}
      />

      <ManeuverSandbox
        primaryName="IRIDIUM 33"
        secondaryName="COSMOS 2251"
        primaryOmm={HISTORICAL_2009_RECORDS[0]!}
        secondaryOmm={HISTORICAL_2009_RECORDS[1]!}
        nominalTcaMs={HISTORICAL_2009_TCA_MS}
      />
    </div>
  );
}
