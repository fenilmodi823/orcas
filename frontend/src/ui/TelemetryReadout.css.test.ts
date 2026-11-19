import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/ui/TelemetryReadout.css'), 'utf8');

describe('a fitted readout row never runs into its neighbour (Fix 1)', () => {
  it('makes each cell a size container', () => {
    expect(css).toMatch(/\.readout-fit > \.telemetry-readout\s*\{[^}]*container-type:\s*inline-size/);
  });
  it('fits the number to the cell: min(lead, 100cqi / (chars × advance)), never under 12 px', () => {
    expect(css).toMatch(/font-size:\s*max\(12px,\s*min\(var\(--num-lead-px\),\s*calc\(100cqi \/ \(var\(--readout-chars, 7\) \* 0\.6\)\)\)\)/);
  });
  it('lets the unit wrap below the number, and anything wider wrap rather than overflow', () => {
    expect(css).toMatch(/\.telemetry-readout__value\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.telemetry-readout__value\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.telemetry-readout\s*\{[^}]*min-width:\s*0/);
  });
});
