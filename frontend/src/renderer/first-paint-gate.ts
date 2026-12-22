/**
 * First-paint staging gate: defers large non-critical background binaries
 * (11.9 MB Gaia DR3 sky, 2.2 MB DE421 planets, 4K Earth upgrade) until after
 * the first WebGL frame paints so LCP and first interaction are never blocked.
 *
 * Includes a short fallback timer (250 ms) so a headless test or paused tab
 * never deadlocks waiting for WebGL.
 */

const FALLBACK_DELAY_MS = 250;

let painted = false;
const listeners = new Set<() => void>();

export function isFirstPaintDone(): boolean {
  return painted;
}

/** Called once from the live WebGL scene on its first rendered frame. */
export function markFirstPaint(): void {
  if (painted) return;
  painted = true;
  for (const fn of listeners) fn();
  listeners.clear();
}

/**
 * Run `callback` after the first WebGL frame paints (and an idle slice when
 * supported), or immediately if first paint already happened or `immediate` is
 * true (e.g. a `?body=` deep link that needs planets right away).
 * Returns a cancellation function.
 */
export function whenAfterFirstPaint(callback: () => void, immediate = false): () => void {
  if (immediate || painted || typeof window === 'undefined') {
    callback();
    return () => {};
  }

  let cancelled = false;
  let idleId: number | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleRun = () => {
    if (cancelled) return;
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      idleId = ric(() => {
        idleId = null;
        if (!cancelled) callback();
      }, { timeout: 200 });
    } else {
      fallbackTimer = setTimeout(() => {
        fallbackTimer = null;
        if (!cancelled) callback();
      }, 0);
    }
  };

  listeners.add(scheduleRun);
  fallbackTimer = setTimeout(() => {
    listeners.delete(scheduleRun);
    scheduleRun();
  }, FALLBACK_DELAY_MS);

  return () => {
    cancelled = true;
    listeners.delete(scheduleRun);
    if (fallbackTimer !== null) clearTimeout(fallbackTimer);
    const cic = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (idleId !== null && typeof cic === 'function') cic(idleId);
  };
}

/** Tests only: reset the first-paint gate between runs. */
export function resetFirstPaintForTest(): void {
  painted = false;
  listeners.clear();
}
