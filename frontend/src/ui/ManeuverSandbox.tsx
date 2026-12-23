import { useEffect, useMemo, useState } from 'react';
import {
  NASA_PC_THRESHOLD,
  satrecFromOmm,
  simulateAvoidanceManeuver,
  type OmmRecord,
} from '@orcas/physics';
import { useManeuverStore } from '../state/maneuver-store.js';
import './ManeuverSandbox.css';

interface Props {
  readonly primaryName: string;
  readonly secondaryName: string;
  readonly primaryOmm: OmmRecord;
  readonly secondaryOmm: OmmRecord;
  readonly nominalTcaMs: number;
}

const LEAD_PRESETS: readonly { readonly id: string; readonly label: string; readonly orbits?: number; readonly seconds?: number }[] = [
  { id: '0.5rev', label: '0.5 rev', orbits: 0.5 },
  { id: '1rev', label: '1 rev', orbits: 1 },
  { id: '2rev', label: '2 rev', orbits: 2 },
  { id: '3rev', label: '3 rev', orbits: 3 },
  { id: '6h', label: '6 h', seconds: 21_600 },
];

function formatMiss(km: number): string {
  if (!Number.isFinite(km)) return '—';
  return km < 2 ? `${(km * 1000).toFixed(0)} m` : `${km.toFixed(2)} km`;
}

function formatPc(pc: number, isContact: boolean): string {
  if (isContact) return 'Contact';
  if (!Number.isFinite(pc) || pc <= 0) return '—';
  const exp = Math.floor(Math.log10(pc));
  const mant = pc / 10 ** exp;
  return `${mant.toFixed(1)} × 10^${exp}`;
}

function formatDv(ms: number): string {
  const sign = ms > 0 ? '+' : '';
  return `${sign}${ms.toFixed(2)} m/s`;
}

function clampDv(v: number): number {
  return Math.max(-0.5, Math.min(0.5, Math.round(v * 100) / 100));
}

function DvControl({
  label,
  sub,
  ariaName,
  value,
  onChange,
}: {
  readonly label: string;
  readonly sub: string;
  readonly ariaName: string;
  readonly value: number;
  readonly onChange: (next: number) => void;
}) {
  return (
    <div className="maneuver-sandbox__slider">
      <div className="maneuver-sandbox__slider-head">
        <span>{label}<sub>{sub}</sub></span>
        <span className="maneuver-sandbox__mono">{formatDv(value)}</span>
      </div>
      <div className="maneuver-sandbox__track-row">
        <button
          type="button"
          className="maneuver-sandbox__step"
          aria-label={`Decrease ${ariaName} by 0.01 m/s`}
          onClick={() => onChange(clampDv(value - 0.01))}
        >
          −
        </button>
        <input
          type="range"
          min={-0.5}
          max={0.5}
          step={0.01}
          value={value}
          aria-label={`${ariaName} in metres per second`}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <button
          type="button"
          className="maneuver-sandbox__step"
          aria-label={`Increase ${ariaName} by 0.01 m/s`}
          onClick={() => onChange(clampDv(value + 0.01))}
        >
          +
        </button>
      </div>
    </div>
  );
}

/**
 * Interactive What-If Δv collision avoidance sandbox (Stage 6).
 * Runs a J2-perturbed RK4 differential offset anchored to SGP4 in the browser
 * and syncs the deflected post-burn orbit arc to the 3D scene via `useManeuverStore`.
 */
export function ManeuverSandbox({ primaryName, secondaryName, primaryOmm, secondaryOmm, nominalTcaMs }: Props) {
  const [open, setOpen] = useState(false);
  const [leadId, setLeadId] = useState('3rev');
  const [dvT, setDvT] = useState(0);
  const [dvN, setDvN] = useState(0);
  const setDeflectedArc = useManeuverStore((s) => s.setDeflectedArc);

  const satrecs = useMemo(() => {
    try {
      return {
        primary: satrecFromOmm(primaryOmm),
        secondary: satrecFromOmm(secondaryOmm),
        periodS: 86_400 / Math.max(0.1, primaryOmm.MEAN_MOTION),
      };
    } catch {
      return null;
    }
  }, [primaryOmm, secondaryOmm]);

  const leadTimeS = useMemo(() => {
    const preset = LEAD_PRESETS.find((p) => p.id === leadId) ?? LEAD_PRESETS[3]!;
    if (preset.seconds !== undefined) return preset.seconds;
    return (preset.orbits ?? 3) * (satrecs?.periodS ?? 6000);
  }, [leadId, satrecs]);

  const hasBurn = Math.abs(dvT) > 1e-4 || Math.abs(dvN) > 1e-4;

  const result = useMemo(() => {
    if (!open || !satrecs) return null;
    try {
      return simulateAvoidanceManeuver(
        satrecs.primary,
        satrecs.secondary,
        primaryOmm.NORAD_CAT_ID,
        secondaryOmm.NORAD_CAT_ID,
        nominalTcaMs,
        { leadTimeS, dvRadialMS: 0, dvTransverseMS: dvT, dvNormalMS: dvN },
      );
    } catch {
      return null;
    }
  }, [open, satrecs, primaryOmm.NORAD_CAT_ID, secondaryOmm.NORAD_CAT_ID, nominalTcaMs, leadTimeS, dvT, dvN]);

  useEffect(() => {
    setDeflectedArc(open && hasBurn && result ? result.deflectedArcJ2000Km : null);
    return () => setDeflectedArc(null);
  }, [open, hasBurn, result, setDeflectedArc]);

  const status = !result
    ? null
    : result.isContact
      ? { cls: 'alert', label: 'Predicted contact' }
      : result.maxPc < NASA_PC_THRESHOLD
        ? { cls: 'clear', label: 'Below 10⁻⁴ threshold' }
        : { cls: 'warn', label: 'Above 10⁻⁴ threshold' };

  return (
    <details
      className="maneuver-sandbox"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="maneuver-sandbox__summary">
        Avoidance maneuver (What-If Δv)
      </summary>

      <div className="maneuver-sandbox__body">
        <p className="maneuver-sandbox__pair">
          Burn on <strong>{primaryName}</strong> vs {secondaryName}
        </p>

        <div className="maneuver-sandbox__leads" role="group" aria-label="Burn lead time before closest approach">
          {LEAD_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="maneuver-sandbox__lead"
              aria-pressed={leadId === p.id}
              onClick={() => setLeadId(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <DvControl label="Along-track Δv" sub="T" ariaName="Along-track delta-v" value={dvT} onChange={setDvT} />
        <DvControl label="Cross-track Δv" sub="N" ariaName="Cross-track delta-v" value={dvN} onChange={setDvN} />

        {result && status && (
          <div className="maneuver-sandbox__results">
            <div className="maneuver-sandbox__row">
              <span>Miss distance</span>
              <span className="maneuver-sandbox__mono">
                {formatMiss(result.nominalMissKm)} → <strong>{formatMiss(result.missDistanceKm)}</strong>
              </span>
            </div>
            <div className="maneuver-sandbox__row">
              <span>Max P<sub>c</sub> (3:1 AR)</span>
              <span className="maneuver-sandbox__mono">
                {formatPc(result.nominalMaxPc, result.nominalIsContact)} → <strong>{formatPc(result.maxPc, result.isContact)}</strong>
              </span>
            </div>
            <div className="maneuver-sandbox__row">
              <span>TCA shift</span>
              <span className="maneuver-sandbox__mono">
                {result.tcaShiftS >= 0 ? '+' : ''}{result.tcaShiftS.toFixed(2)} s
              </span>
            </div>
            <div className="maneuver-sandbox__footer">
              <span className={`maneuver-sandbox__badge maneuver-sandbox__badge--${status.cls}`}>
                {status.label}
              </span>
              <div className="maneuver-sandbox__footer-btns">
                {!hasBurn && (
                  <button
                    type="button"
                    className="maneuver-sandbox__preset"
                    onClick={() => { setLeadId('3rev'); setDvT(-0.05); setDvN(0); }}
                  >
                    Safe burn (−0.05 m/s)
                  </button>
                )}
                {hasBurn && (
                  <button
                    type="button"
                    className="maneuver-sandbox__reset"
                    onClick={() => { setDvT(0); setDvN(0); }}
                  >
                    Reset Δv
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <p className="maneuver-sandbox__note">
          Impulsive J₂ differential offset anchored to SGP4; Alfano (2005) max P<sub>c</sub> (20 m HBR, 3:1 AR). Educational what-if — not an operational manoeuvre plan.
        </p>
      </div>
    </details>
  );
}
