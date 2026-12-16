import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GlassSurface } from './GlassSurface.js';
import { TimeTransport } from './TimeTransport.js';
import { TimeScrubber } from './TimeScrubber.js';
import { ObjectSummary } from './ObjectSummary.js';
import { ObjectDetail } from './ObjectDetail.js';
import type { DetailGroup } from './object-detail-model.js';
import { FilterChip } from './FilterChip.js';
import type { SelectableObject, FilterClass } from '../state/selection-store.js';
import './TimeDock.css';

/** Design.md §5: panels spring, stiffness 220 / damping 26. */
const PANEL_SPRING = { type: 'spring', stiffness: 220, damping: 26 } as const;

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
  /** Layer controls and the full data-provenance block, shown under the
   * filters when the dock is expanded — Design.md §7: "filters and layers by
   * expanding the dock upward". Summoned, never on screen at rest. */
  layers?: ReactNode;
}

interface TimeDockObjectProps {
  mode: 'object';
  object: SelectableObject;
  /** The info panel's field groups (brief §13.4.2), from `buildDetailGroups`. */
  groups: readonly DetailGroup[];
  onBack: () => void;
  /** Controls shown under the detail grid, e.g. the ephemeris export. */
  actions?: ReactNode;
}

export type TimeDockProps = TimeDockTimeProps | TimeDockObjectProps;

/**
 * The interface (Design.md §6, D7) — the most-attended component in the
 * inventory. Two modes: `time` (persistent transport + scrubber, expands
 * upward into filters) and `object` (identity + telemetry, expands into the
 * full detail grid). Split from a single file per the P3.2 brief.
 */
export function TimeDock(props: TimeDockProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (props.mode !== 'object') return;
    const onBack = props.onBack;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onBack();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props]);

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
        // aria-live announces the selection change and its telemetry to
        // screen readers (Design.md §9) — the "more information" toggle
        // itself is a direct user action, so it doesn't need the live
        // region; only the object *becoming* selected does.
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
