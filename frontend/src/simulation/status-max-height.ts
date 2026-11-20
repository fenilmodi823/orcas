interface Span {
  readonly top: number;
  readonly left: number;
  readonly right: number;
}

/**
 * How tall the status window may grow (CSS px): down to `gapPx` above the
 * highest chrome rectangle that sits under it, else to the viewport's bottom
 * inset. Rectangles beside it, not under it, do not count.
 */
export function statusMaxHeight(win: Span, below: readonly Span[], gapPx: number, viewportPx: number): number {
  const limit = below
    .filter((r) => r.top > win.top && r.left < win.right && r.right > win.left)
    .reduce((top, r) => Math.min(top, r.top - gapPx), viewportPx - win.top);
  return Math.max(0, limit - win.top);
}
