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

  it('hides the object panel behind an open status sheet on short screens, and starts the sheet below the header (F1)', () => {
    expect(css).toMatch(/@media \(max-height: 30rem\)\s*\{[^@]*\.simulation:has\(\.status-window\[data-open\]\) \.simulation__panel[^{]*\{[^}]*visibility:\s*hidden;\s*pointer-events:\s*none/);
    expect(status).toMatch(/@media \(max-height: 30rem\)\s*\{[^@]*\.status-window\[data-open\] \.status-window__surface\s*\{[^}]*top:\s*var\(--space-16\);\s*bottom:\s*var\(--safe-b\);\s*height:\s*auto/);
    // It must come after the phone-or-short rule it overrides (same specificity).
    expect(status.lastIndexOf('@media (max-height: 30rem)')).toBeGreaterThan(status.indexOf('@media (max-width: 47.99rem), (max-height: 30rem)'));
  });

  // F2: at 768 x 1024 the tablet trail drew past its box into the status window.
  it('clips the trail with an ellipsis on every tier, not only on phones (F2)', () => {
    const base = css.slice(0, css.indexOf('@media'));
    expect(base).toMatch(/\.simulation__trail \.breadcrumb\s*\{[^}]*min-width:\s*0;\s*overflow:\s*hidden;\s*padding:\s*var\(--space-1\);\s*margin:\s*calc\(-1 \* var\(--space-1\)\)/);
    expect(base).toMatch(/\.simulation__trail \.breadcrumb__list[^{]*\{[^}]*min-width:\s*0/);
    expect(base).toMatch(/\.simulation__trail \.breadcrumb__item:last-child\s*\{[^}]*min-width:\s*0/);
    expect(base).toMatch(/\.breadcrumb__item:last-child \.breadcrumb__link,\s*\.simulation__trail \.breadcrumb__item:last-child \.breadcrumb__current\s*\{[^}]*display:\s*block;\s*max-width:\s*100%;\s*overflow:\s*hidden;\s*text-overflow:\s*ellipsis;\s*white-space:\s*nowrap/);
    // The ring is a box-shadow: overflow on any li clips it, and a min-width on the link beats the coarse 44 px floor.
    expect(base).not.toMatch(/\.breadcrumb__item[^{\s]*\s*(,[^{]*)?\{[^}]*overflow/);
    expect(css).not.toMatch(/\.breadcrumb__link\s*(,[^{]*)?\{[^}]*min-width/);
    // Hiding the current crumb stays phone-only.
    expect(base).not.toMatch(/:last-child:not\(:only-child\)/);
  });

  it('keeps every width and height media condition in rem', () => {
    for (const src of [css, status]) {
      expect(src).not.toMatch(/@media[^{]*\((?:min|max)-(?:width|height):\s*[\d.]+px/);
    }
  });
});
