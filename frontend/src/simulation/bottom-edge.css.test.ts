import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// CRLF checkouts on Windows: normalise so the patterns stay single-line.
const css = readFileSync(resolve(process.cwd(), 'src/simulation/SimulationView.css'), 'utf8').replace(/\r\n/g, '\n');
const rule = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
};

describe('the bottom edge (Fix 2)', () => {
  it('centres the column with the clamp centre-placement.ts mirrors', () => {
    const centre = rule('.simulation__centre');
    expect(centre).toMatch(/--centre-w:\s*min\(880px,\s*calc\(100% - var\(--reserve-l\) - var\(--reserve-r\)\)\)/);
    expect(centre).toMatch(/margin-left:\s*max\(var\(--reserve-l\),\s*min\(calc\(50% - var\(--centre-w\) \/ 2\),\s*calc\(100% - var\(--reserve-r\) - var\(--centre-w\)\)\)\)/);
  });
  it('puts the legend the same distance from the right and the bottom edge', () => {
    const legend = rule('.simulation__legend');
    expect(legend).toMatch(/right:\s*var\(--edge-inset\)/);
    expect(legend).toMatch(/bottom:\s*calc\(var\(--edge-inset\) \+ var\(--safe-b\)\)/);
  });
  it('reserves the open panel, the open legend and the folded legend', () => {
    expect(rule('.simulation[data-object-panel] .simulation__bottom')).toMatch(/--reserve-l:\s*calc\(var\(--panel-w\) \+ 2 \* var\(--edge-inset\)\)/);
    expect(rule('.simulation__bottom')).toMatch(/--reserve-r:\s*calc\(var\(--legend-w\) \+ 2 \* var\(--edge-inset\)\)/);
    expect(rule('.simulation[data-legend-folded] .simulation__bottom')).toMatch(/--reserve-r:\s*calc\(var\(--space-8\) \+ 2 \* var\(--edge-inset\)\)/);
  });
});
