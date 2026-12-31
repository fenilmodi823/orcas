import { useMemo, type ReactElement } from 'react';
import {
  applyMat3,
  computeBPlaneEncounter,
  propagate,
  satrecFromOmm,
  temeToJ2000Matrix,
  type BPlaneEncounter,
  type OmmRecord,
} from '@orcas/physics';
import './BPlaneCard.css';

export interface BPlaneCardProps {
  readonly primaryOmm: OmmRecord;
  readonly secondaryOmm: OmmRecord;
  readonly primaryNorad: string;
  readonly secondaryNorad: string;
  readonly tcaMs: number;
  readonly hbrKm?: number;
  readonly aspectRatio?: number;
}

const CENTER = 76;
const HALF = 62;

function formatDistance(km: number): string {
  if (!Number.isFinite(km)) return '—';
  return km < 2 ? `${(km * 1000).toFixed(0)} m` : `${km.toFixed(2)} km`;
}

/**
 * Compact 2D B-plane encounter cross-section showing planar miss vector,
 * combined HBR disk at the secondary origin, and Alfano worst-case 3:1
 * aspect-ratio 1-sigma covariance ellipse with explicit provenance caption.
 */
export function BPlaneCard({
  primaryOmm,
  secondaryOmm,
  primaryNorad,
  secondaryNorad,
  tcaMs,
  hbrKm,
  aspectRatio,
}: BPlaneCardProps): ReactElement | null {
  const enc = useMemo<BPlaneEncounter | null>(() => {
    if (!Number.isFinite(tcaMs)) return null;
    try {
      const at = new Date(tcaMs);
      const s1 = propagate(satrecFromOmm(primaryOmm), at, primaryNorad);
      const s2 = propagate(satrecFromOmm(secondaryOmm), at, secondaryNorad);
      const rot = temeToJ2000Matrix(at);
      const r1 = applyMat3(rot, s1.positionEciKm);
      const v1 = applyMat3(rot, s1.velocityEciKmS);
      const r2 = applyMat3(rot, s2.positionEciKm);
      const v2 = applyMat3(rot, s2.velocityEciKmS);
      return computeBPlaneEncounter(r1, v1, r2, v2, hbrKm, aspectRatio);
    } catch {
      return null;
    }
  }, [primaryOmm, secondaryOmm, primaryNorad, secondaryNorad, tcaMs, hbrKm, aspectRatio]);

  if (!enc) return null;

  const maxRadiusKm = Math.max(enc.sigmaMajorKm * 1.45, enc.missPlanarKm * 1.35, enc.hbrKm * 4, 0.05);
  const scale = HALF / maxRadiusKm;
  const px = CENTER + enc.xiKm * scale;
  const py = CENTER - enc.zetaKm * scale;
  const hbrR = Math.max(2.5, enc.hbrKm * scale);
  const rx = enc.sigmaMajorKm * scale;
  const ry = enc.sigmaMinorKm * scale;
  const ellipseTransform = `rotate(${(-enc.ellipseAngleDeg).toFixed(2)} ${px.toFixed(2)} ${py.toFixed(2)})`;

  return (
    <section className="bplane-card" aria-label="B-plane encounter">
      <div className="bplane-card__head">
        <p className="bplane-card__title">B-plane encounter</p>
        <span className="bplane-card__miss-readout">{formatDistance(enc.missPlanarKm)}</span>
      </div>

      <div className="bplane-card__body">
        <svg
          className="bplane-card__svg"
          role="img"
          aria-label="B-plane encounter cross-section"
          viewBox="0 0 152 152"
        >
          <line className="bplane-card__axis" x1={CENTER - HALF} y1={CENTER} x2={CENTER + HALF} y2={CENTER} />
          <line className="bplane-card__axis" x1={CENTER} y1={CENTER - HALF} x2={CENTER} y2={CENTER + HALF} />
          <text className="bplane-card__axis-label" x={CENTER + HALF - 6} y={CENTER - 4}>ξ</text>
          <text className="bplane-card__axis-label" x={CENTER + 4} y={CENTER - HALF + 9}>ζ</text>

          <circle className="bplane-card__hbr" cx={CENTER} cy={CENTER} r={hbrR} />
          <ellipse
            className="bplane-card__ellipse"
            cx={px}
            cy={py}
            rx={rx}
            ry={ry}
            transform={ellipseTransform}
          />
          <line className="bplane-card__miss" x1={CENTER} y1={CENTER} x2={px} y2={py} />
          <circle className="bplane-card__primary" cx={px} cy={py} r={3} />

          <line className="bplane-card__scale-bar" x1={CENTER} y1={144} x2={CENTER + HALF} y2={144} />
          <line className="bplane-card__scale-bar" x1={CENTER} y1={141} x2={CENTER} y2={147} />
          <line className="bplane-card__scale-bar" x1={CENTER + HALF} y1={141} x2={CENTER + HALF} y2={147} />
          <text className="bplane-card__scale-label" x={CENTER + HALF / 2} y={139} textAnchor="middle">
            {formatDistance(maxRadiusKm)}
          </text>
        </svg>

        <dl className="bplane-card__stats">
          <div className="bplane-card__stat">
            <dt>B-plane miss</dt>
            <dd>{formatDistance(enc.missPlanarKm)}</dd>
          </div>
          <div className="bplane-card__stat">
            <dt>Closing angle</dt>
            <dd>{enc.closingAngleDeg.toFixed(1)}°</dd>
          </div>
          <div className="bplane-card__stat">
            <dt>Rel. speed</dt>
            <dd>{enc.relativeSpeedKmS.toFixed(2)} km/s</dd>
          </div>
          <div className="bplane-card__stat">
            <dt>HBR</dt>
            <dd>{(enc.hbrKm * 1000).toFixed(0)} m</dd>
          </div>
        </dl>
      </div>

      <p className="bplane-card__caption">
        Worst-case 3:1 aspect-ratio upper-bound ellipse (public GP carries no covariance)
      </p>
    </section>
  );
}
