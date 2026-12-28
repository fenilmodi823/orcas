function formatDv(ms: number): string {
  const sign = ms > 0 ? '+' : '';
  return `${sign}${ms.toFixed(2)} m/s`;
}

function clampDv(v: number): number {
  return Math.max(-0.5, Math.min(0.5, Math.round(v * 100) / 100));
}

export interface DvControlProps {
  readonly label: string;
  readonly sub: string;
  readonly ariaName: string;
  readonly value: number;
  readonly onChange: (next: number) => void;
}

export function DvControl({ label, sub, ariaName, value, onChange }: DvControlProps) {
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
