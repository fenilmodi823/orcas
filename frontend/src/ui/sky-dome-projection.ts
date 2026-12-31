/** Project azimuth/elevation (deg) onto polar sky-dome SVG coordinates (N up, E right). */
export function skyDomeXY(
  azimuthDeg: number,
  elevationDeg: number,
  radiusPx: number,
  centerPx: number,
): { readonly x: number; readonly y: number } {
  const dist = radiusPx * (1 - Math.max(0, Math.min(90, elevationDeg)) / 90);
  const rad = (azimuthDeg * Math.PI) / 180;
  return { x: centerPx + dist * Math.sin(rad), y: centerPx - dist * Math.cos(rad) };
}
