import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronUp, Pause, Play } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { formatRate } from '../time/rate-ladder.js';
import { formatCompactIstMini, formatIstParts } from '../time/format-ist-utc.js';
import { GlassSurface } from './GlassSurface.js';
import { TimeTransport } from './TimeTransport.js';
import { TimeScrubber } from './TimeScrubber.js';
import { ObjectSummary } from './ObjectSummary.js';
import { ObjectDetail } from './ObjectDetail.js';
import type { DetailGroup } from './object-detail-model.js';
import { FilterChip } from './FilterChip.js';
import type { SelectableObject, FilterClass } from '../state/selection-store.js';
import { PANEL_SPRING } from './motion.js';
import './TimeDock.css';

export interface FilterOption {
  orbitClass: FilterClass;
  label: string;
  count: number;
  active: boolean;
}

interface TimeDockTimeProps {
  mode: 'time';
  playing: boolean;
  /** Signed: simulated seconds per real second (TimeTransport). */
  rate: number;
  currentTime: Date;
  rangeStart: Date;
  rangeEnd: Date;
  conjunctionMarkers?: readonly Date[];
  filters?: readonly FilterOption[];
  onTogglePlay: () => void;
  onStepRate: (direction: 1 | -1) => void;
  onSetTime: (epochMs: number) => void;
  /** Why the clock just stopped (the edge of the data), shown above it. */
  notice?: string | null;
  onJumpToNow: () => void;
  onScrub: (time: Date) => void;
  onToggleFilter?: (orbitClass: FilterClass) => void;
  /** Layer controls and data provenance, shown when expanded upward. */
  layers?: ReactNode;
}

interface TimeDockObjectProps {
  mode: 'object';
  object: SelectableObject;
  groups: readonly DetailGroup[];
  onBack: () => void;
  actions?: ReactNode;
}

export type TimeDockProps = TimeDockTimeProps | TimeDockObjectProps;

/**
 * Bottom time bar & expandable layers/data drawer. Supports collapsing the
 * entire time bar into a slim floating IST (UTC) clock pill so the 3D scene
 * stays unobstructed while exploring.
 */
export function TimeDock(props: TimeDockProps) {
  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    if (props.mode !== 'object') return;
    const onBack = props.onBack;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onBack();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props]);

  if (props.mode === 'time' && minimized) {
    const clock = formatIstParts(props.currentTime.getTime());
    const mini = formatCompactIstMini(props.currentTime.getTime());
    return (
      <GlassSurface variant="docked" elevation={3} className="time-dock time-dock--minimized">
        <button
          type="button"
          className="time-dock__mini-btn"
          onClick={props.onTogglePlay}
          aria-label={props.playing ? 'Pause' : 'Play'}
        >
          {props.playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
        </button>
        <span className="time-dock__mini-clock time-dock__mini-clock--full">
          {clock.ist} <span className="time-dock__mini-utc">{clock.utcBracket}</span>
        </span>
        <span className="time-dock__mini-clock time-dock__mini-clock--short" aria-hidden="true">
          {mini.ist} <span className="time-dock__mini-utc">{mini.utcBracket}</span>
        </span>
        {props.rate !== 1 && <span className="time-dock__mini-rate">{formatRate(props.rate)}</span>}
        <button
          type="button"
          className="time-dock__mini-restore"
          onClick={() => setMinimized(false)}
          aria-label="Show time bar"
        >
          <span>Time</span>
          <ChevronUp size={14} aria-hidden />
        </button>
      </GlassSurface>
    );
  }

  return (
    <GlassSurface variant="docked" elevation={3} className="time-dock">
      <AnimatePresence>
        {expanded && (
          <motion.div
            key="expanded"
            className="time-dock__expanded"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={PANEL_SPRING}
          >
            {props.mode === 'time' ? (
              <>
                {props.filters && props.filters.length > 0 && props.onToggleFilter && (
                  <div className="time-dock__filters">
                    {props.filters.map((filter) => (
                      <FilterChip
                        key={filter.orbitClass}
                        orbitClass={filter.orbitClass}
                        label={filter.label}
                        count={filter.count}
                        active={filter.active}
                        onToggle={() => props.onToggleFilter?.(filter.orbitClass)}
                      />
                    ))}
                  </div>
                )}
                {props.layers && <div className="time-dock__layers">{props.layers}</div>}
              </>
            ) : (
              <>
                <ObjectDetail groups={props.groups} />
                {props.actions}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {props.mode === 'time' ? (
        <>
          {props.notice && (
            <p className="time-dock__notice" role="status">
              {props.notice}
            </p>
          )}
          <TimeTransport
            playing={props.playing}
            rate={props.rate}
            currentTime={props.currentTime}
            expanded={expanded}
            onTogglePlay={props.onTogglePlay}
            onStepRate={props.onStepRate}
            onSetTime={props.onSetTime}
            onJumpToNow={props.onJumpToNow}
            onToggleExpanded={() => setExpanded((value) => !value)}
            onMinimize={() => {
              setExpanded(false);
              setMinimized(true);
            }}
          />
          <TimeScrubber
            currentTime={props.currentTime}
            rangeStart={props.rangeStart}
            rangeEnd={props.rangeEnd}
            conjunctionMarkers={props.conjunctionMarkers}
            onScrub={props.onScrub}
          />
        </>
      ) : (
        <div role="region" aria-live="polite" aria-label={`Selected object: ${props.object.name}`}>
          <ObjectSummary
            object={props.object}
            detailOpen={expanded}
            onToggleDetail={() => setExpanded((value) => !value)}
            onBack={props.onBack}
          />
        </div>
      )}
    </GlassSurface>
  );
}
