import type { ReactNode } from 'react';
import { formatTelemetryParts } from './telemetry-format.js';
import './TelemetryReadout.css';

const SUPER_TO_ASCII: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '−',
};

function renderSuperscripts(text: string): ReactNode {
  const parts = text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <sup key={i} className="telemetry-readout__exp">
        {part.split('').map((c) => SUPER_TO_ASCII[c] ?? c).join('')}
      </sup>
    ) : (
      part
    ),
  );
}

export interface TelemetryReadoutProps {
  label: string;
  value: number | string;
  unit?: string;
  precision?: number;
  wide?: boolean;
  /** A word, not a measurement: set in the UI face (Design.md §4, "Prose is sans. Data is mono"). */
  text?: boolean;
}

/**
 * The atomic data component (Design.md §6): sentence-case label, mono
 * tabular value, unit in --text-mid. Every measurement in ORCAS renders
 * through this.
 */
export function TelemetryReadout({ label, value, unit, precision = 2, wide = false, text = false }: TelemetryReadoutProps) {
  let content: ReactNode;
  if (typeof value === 'number') {
    const { mantissa, exponent } = formatTelemetryParts(value, precision);
    content = (
      <>
        {mantissa}
        {exponent && <sup className="telemetry-readout__exp">{exponent.replace('-', '−')}</sup>}
      </>
    );
  } else {
    content = text ? value : renderSuperscripts(value);
  }

  return (
    <div className={wide ? 'telemetry-readout telemetry-readout--wide' : 'telemetry-readout'}>
      <span className="telemetry-readout__label">{label}</span>
      <span className={text ? 'telemetry-readout__value telemetry-readout__value--text' : 'telemetry-readout__value'}>
        <span className="telemetry-readout__num">{content}</span>
        {unit && <>{' '}<span className="telemetry-readout__unit">{unit}</span></>}
      </span>
    </div>
  );
}
