export type SheetSnap = 'peek' | 'full';

/** Where a sheet rests after a vertical drag of `dyPx` (negative is up). Under the threshold it stays. */
export function snapAfterDrag(start: SheetSnap, dyPx: number, thresholdPx = 48): SheetSnap {
  if (start === 'peek' && dyPx <= -thresholdPx) return 'full';
  if (start === 'full' && dyPx >= thresholdPx) return 'peek';
  return start;
}
