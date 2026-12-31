import type { ReactElement } from 'react';
import {
  compassPoint8,
  type PassVisibility,
  type SkyPoint,
  type TopocentricLook,
} from '@orcas/physics';
import './PassSkyDome.css';

const VIEW_SIZE = 144;
const CENTER = 72;
const RADIUS = 56;
const RING_30 = (RADIUS * 2) / 3;
const RING_60 = RADIUS / 3;

const CARDINALS = [
  { label: 'N', x: CENTER, y: 8 },
  { label: 'E', x: VIEW_SIZE - 8, y: CENTER },
  { label: 'S', x: CENTER, y: VIEW_SIZE - 8 },
  { label: 'W', x: 8, y: CENTER },
] as const;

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

export interface PassSkyDomeProps {
  readonly arc: readonly SkyPoint[];
  readonly visibility: PassVisibility;
  readonly liveLook: TopocentricLook | null;
  readonly passLabel: string;
}

/** Polar overhead sky chart (N up, E right) for a predicted satellite pass. */
export function PassSkyDome({ arc, visibility, liveLook, passLabel }: PassSkyDomeProps): ReactElement {
  const coords = arc.map((pt) => skyDomeXY(pt.azimuthDeg, pt.elevationDeg, RADIUS, CENTER));
  const pointsAttr = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  let peakIdx = -1;
  let peakEl = -1;
  for (let i = 0; i < arc.length; i++) {
    if (arc[i]!.elevationDeg > peakEl) {
      peakEl = arc[i]!.elevationDeg;
      peakIdx = i;
    }
  }

  const aosPt = coords[0] ?? null;
  const peakPt = peakIdx >= 0 ? coords[peakIdx]! : null;
  const liveVisible = liveLook !== null && liveLook.elevationDeg >= 0;
  const livePt = liveVisible ? skyDomeXY(liveLook.azimuthDeg, liveLook.elevationDeg, RADIUS, CENTER) : null;

  return (
    <div className="pass-sky-dome">
      <svg
        className="pass-sky-dome__svg"
        viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
        role="img"
        aria-label={`Sky pass chart: ${passLabel}`}
      >
        <circle className="pass-sky-dome__horizon" cx={CENTER} cy={CENTER} r={RADIUS} />
        <circle className="pass-sky-dome__ring" cx={CENTER} cy={CENTER} r={RING_30} />
        <circle className="pass-sky-dome__ring" cx={CENTER} cy={CENTER} r={RING_60} />
        <line className="pass-sky-dome__axis" x1={CENTER} y1={CENTER - RADIUS} x2={CENTER} y2={CENTER + RADIUS} />
        <line className="pass-sky-dome__axis" x1={CENTER - RADIUS} y1={CENTER} x2={CENTER + RADIUS} y2={CENTER} />

        {CARDINALS.map((c) => (
          <text
            key={c.label}
            className="pass-sky-dome__cardinal"
            x={c.x}
            y={c.y}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {c.label}
          </text>
        ))}

        {coords.length >= 2 && (
          <polyline className="pass-sky-dome__arc" data-vis={visibility} points={pointsAttr} />
        )}
        {aosPt && <circle className="pass-sky-dome__aos" cx={aosPt.x} cy={aosPt.y} r={2.5} />}
        {peakPt && (
          <circle className="pass-sky-dome__peak" data-vis={visibility} cx={peakPt.x} cy={peakPt.y} r={3} />
        )}
        {livePt && <circle className="pass-sky-dome__live" cx={livePt.x} cy={livePt.y} r={4} />}
      </svg>

      <p className="pass-sky-dome__caption">{passLabel}</p>
      {liveVisible && liveLook && (
        <p className="pass-sky-dome__live-readout">
          Live: {liveLook.elevationDeg.toFixed(0)}° el · {compassPoint8(liveLook.azimuthDeg)} (
          {liveLook.azimuthDeg.toFixed(0)}°)
        </p>
      )}
    </div>
  );
}
