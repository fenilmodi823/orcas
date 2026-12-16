export interface Placement {
  readonly left: number;
  readonly width: number;
}

/**
 * Mirror of `.simulation__centre` in SimulationView.css (Stage B.2 Fix 2), in
 * px: the widest column up to `maxPx` that fits between the reserves, centred
 * on the viewport when it can be, otherwise moved the least distance that
 * clears the reserve it would cross. CSS clamp(MIN, VAL, MAX) is
 * max(MIN, min(VAL, MAX)), written the same way here.
 */
export function centrePlacement(viewportPx: number, reserveLeftPx: number, reserveRightPx: number, maxPx = 880): Placement {
  const width = Math.max(0, Math.min(maxPx, viewportPx - reserveLeftPx - reserveRightPx));
  const centred = (viewportPx - width) / 2;
  const left = Math.max(reserveLeftPx, Math.min(centred, viewportPx - reserveRightPx - width));
  return { left, width };
}
