import { advanceTicks, ticksToEpochMs } from '../time/clock.js';
import type { KeyframeRing } from './keyframe-ring.js';

/** Ask for the next window with this fraction of the current one still ahead, so
 * it is ready before this one runs out at real speed. Fast-forward rates outrun
 * it; while the satellites are faded out no window is asked for at all (Roadmap
 * 1b), so zoomed-out fast-forward no longer stalls on rebuilds nobody can see. */
export const PREFETCH_FRACTION = 0.25;

export interface StepResult {
  readonly clockTicks: number;
  readonly epochMs: number;
  /** True once the clock has left the ring's current window, or is within
   * PREFETCH_FRACTION of its end in the direction of travel — brief
   * §A.5 "Segment scheduling": the caller should request the next
   * window now, before the clock actually runs out of valid data. Always
   * false while the satellite layer is faded out. */
  readonly needsRebuild: boolean;
}

/**
 * One clock tick plus the segment-boundary check — brief §A.7 step 1
 * and §A.5. Pure: no I/O, no worker calls, so it is fully unit-testable
 * without a real rAF loop or real Workers — the same split M1.1 used
 * for its worker pool (testable scheduling logic vs. the thin real
 * binding, verified live in `use-simulation-loop.ts`). `dtMs` is
 * expected already clamped by the caller (brief §A.7 step 0:
 * `min(dt, 100ms)`).
 */
export function stepClock(
  clockTicks: number,
  dtMs: number,
  rate: number,
  ring: KeyframeRing,
  /** False while the satellite layer is faded out: nothing it shows needs fresh
   * keyframes, so none are asked for. The first visible frame asks at once. */
  layerVisible = true,
): StepResult {
  const nextTicks = advanceTicks(clockTicks, dtMs, rate);
  const epochMs = ticksToEpochMs(nextTicks);
  const outsideWindow = epochMs < ring.windowT0Ms || epochMs >= ring.windowT1Ms;
  const remaining = rate < 0 ? epochMs - ring.windowT0Ms : ring.windowT1Ms - epochMs;
  const needsRebuild =
    layerVisible && (outsideWindow || remaining < (ring.windowT1Ms - ring.windowT0Ms) * PREFETCH_FRACTION);
  return { clockTicks: nextTicks, epochMs, needsRebuild };
}

/** Extra coverage past the current epoch when running in reverse. The window
 * is half-open, [t0, t1), so a reverse window ending exactly at the epoch
 * would exclude the epoch itself and ask for another rebuild on the spot. */
export const REVERSE_LEAD_MS = 1_000;

/**
 * Which span to build keyframes for, given the direction time is running.
 *
 * The window has to lie *ahead of the clock in the direction of travel*. It
 * used to be `[epoch, epoch + window)` regardless, which is right forwards and
 * wrong backwards: the epoch falls while the asynchronous rebuild runs, so
 * every rebuild finished already behind its own window, the ring never caught
 * up, and every object read as stale for as long as time ran in reverse.
 * Forwards is unchanged. Paused counts as forwards.
 */
export function rebuildWindowFor(
  epochMs: number,
  rate: number,
  windowMs: number,
): { readonly t0Ms: number; readonly t1Ms: number } {
  if (rate < 0) return { t0Ms: epochMs - windowMs, t1Ms: epochMs + REVERSE_LEAD_MS };
  return { t0Ms: epochMs, t1Ms: epochMs + windowMs };
}

/** Default keyframe ring window for real-time and gentle playback rates (<= 10x). */
export const BASE_WINDOW_MS = 30_000;

/** 5-minute ceiling keeping LEO cubic Hermite midpoint error <= ~230 m,
 * sub-pixel at fast-forward framing, while extending wall-clock window
 * lifetime by up to 10x. */
export const MAX_WINDOW_MS = 300_000;

/**
 * Scales the Hermite keyframe window with playback speed so fast-forward
 * rebuilds last longer in wall-clock time without exceeding MAX_WINDOW_MS.
 */
export function windowMsForRate(rate: number): number {
  const absRate = Math.abs(rate);
  if (!Number.isFinite(absRate) || absRate <= 10) return BASE_WINDOW_MS;
  return Math.min(MAX_WINDOW_MS, Math.max(BASE_WINDOW_MS, Math.round(absRate * 3_000)));
}
