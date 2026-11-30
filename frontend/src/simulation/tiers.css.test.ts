import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/simulation/SimulationView.css'), 'utf8');
const status = readFileSync(resolve(process.cwd(), 'src/simulation/StatusWindow.css'), 'utf8');

describe('tablet and laptop tiers (Stage B.2)', () => {
  // 44vw fits: at 768 the two columns take 2 * 0.44 * 768 = 675.8 px, and the
  // three insets take 3 * 16 = 48, so 723.8 < 768. Task 8's live overlap probe is the real check.
  it('narrows the panel and the status window on tablets so both fit', () => {
    expect(css).toMatch(/@media \(min-width: 48rem\) and \(max-width: 63\.99rem\)\s*\{[^@]*--panel-w:\s*min\(340px,\s*44vw\)/);
    expect(css).toMatch(/@media \(min-width: 48rem\) and \(max-width: 63\.99rem\)\s*\{[^@]*--status-w:\s*min\(26rem,\s*44vw\)/);
    expect(status).toMatch(/@media \(min-width: 48rem\) and \(max-width: 63\.99rem\)\s*\{[^@]*--status-w:\s*min\(26rem,\s*44vw\)/);
  });

  it('hides the dock and legend behind an open status sheet on short screens', () => {
    expect(css).toMatch(
      /@media \(max-height: 30rem\)\s*\{[^@]*\.simulation:has\(\.status-window\[data-open\]\) \.simulation__bottom,\s*\.simulation:has\(\.status-window\[data-open\]\) \.simulation__legend\s*\{[^}]*visibility:\s*hidden/,
    );
  });

  it('keeps every width and height media condition in rem', () => {
    for (const src of [css, status]) {
      expect(src).not.toMatch(/@media[^{]*\((?:min|max)-(?:width|height):\s*[\d.]+px/);
    }
  });
});
