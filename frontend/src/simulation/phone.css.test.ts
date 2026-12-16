import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(resolve(process.cwd(), 'src', f), 'utf8').replace(/\r\n/g, '\n');
/** Extract only the `@media (max-width: 47.99rem) { ... }` block, never later media blocks. */
function phone(css: string): string {
  const start = css.indexOf('@media (max-width: 47.99rem)');
  if (start < 0) return '';
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  return css.slice(start);
}

describe('the phone layout (Stage B.2)', () => {
  it('keeps framer’s inline transform off the panel, so the fixed sheet is fixed to the viewport', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/\.simulation__panel\s*\{[^}]*transform:\s*none !important/);
  });
  it('lifts the dock and the legend above the sheet at peek', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/\.simulation\[data-object-panel\] \.simulation__bottom[^{]*\{[^}]*translateY\(calc\(-1 \* var\(--sheet-peek-h\)\)\)/);
  });
  it('shows the status chip on phones and short screens', () => {
    expect(read('simulation/StatusWindow.css')).toMatch(/@media \(max-width: 47\.99rem\), \(max-height: 30rem\)\s*\{[^@]*\.status-window__chip\s*\{[^}]*display:\s*(flex|grid)/);
  });
  it('puts the time on its own row whenever the dock is narrow', () => {
    expect(read('ui/TimeDock.css')).toMatch(/container-type:\s*inline-size/);
    expect(read('ui/TimeTransport.css')).toMatch(/@container \(max-width: 36rem\)\s*\{[^@]*\.time-clock\s*\{[^}]*flex-basis:\s*100%/);
  });
  it('hides the wordmark once the intro settles, keeping the mark', () => {
    expect(phone(read('landing/LandingSequence.phone.css'))).toMatch(/\[data-phase='done'\] \.landing-sequence__word\s*\{[^}]*display:\s*none/);
  });
  it('hides the dock, credit and legend behind a full-height sheet, so nothing bleeds through the frosted glass (Fenil, 2026-11-17)', () => {
    const p = phone(read('simulation/SimulationView.css'));
    expect(p).toMatch(/\.simulation:has\(\.sheet\[data-snap='full'\]\) \.simulation__bottom/);
    expect(p).toMatch(/\.simulation:has\(\.status-window\[data-open\]\) \.simulation__legend/);
    expect(p).toMatch(/visibility:\s*hidden;\s*pointer-events:\s*none/);
  });
  it('hides the object panel, and the sheet inside it, while the status sheet is open (F1)', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/\.simulation:has\(\.status-window\[data-open\]\) \.simulation__panel[^{]*\{[^}]*visibility:\s*hidden;\s*pointer-events:\s*none/);
  });
  it('keeps the phone column full width, folded legend or not', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/\.simulation\[data-legend-folded\] \.simulation__bottom\s*\{[^}]*--reserve-r:\s*var\(--edge-inset\)/);
  });
  it('gaps the trail, and clips it with an ellipsis on phones', () => {
    const css = read('simulation/SimulationView.css');
    expect(css).toMatch(/\.simulation__trail\s*\{[^}]*gap:\s*var\(--space-3\)/);
    // The clip box itself is a base rule now (tiers.css.test.ts): phones only move the ellipsis to the crumb before the hidden current one.
    expect(phone(css)).toMatch(/nth-last-child\(2\) \.breadcrumb__link\s*\{[^}]*text-overflow:\s*ellipsis/);
    // The ring is a box-shadow: an overflow on the li itself would clip it.
    expect(phone(css)).not.toMatch(/breadcrumb__item:nth-last-child\(2\)\s*(,[^{]*)?\{[^}]*overflow/);
    expect(phone(css)).not.toMatch(/nth-last-child\(2\) \.breadcrumb__link[^{]*\{[^}]*min-width/);
    expect(phone(css)).toMatch(/\.simulation__header-slot\s*\{[^}]*display:\s*flex/);
    const searchCss = read('simulation/HeaderSearch.css');
    expect(phone(searchCss)).toMatch(/\.header-search__desktop\s*\{[^}]*display:\s*none/);
    expect(phone(searchCss)).toMatch(/\.header-search__mobile-btn\s*\{[^}]*display:\s*grid/);
  });
  it('keeps the current crumb for screen readers only on phones, never display: none', () => {
    const rule = phone(read('simulation/SimulationView.css')).match(/\.breadcrumb__item:last-child:not\(:only-child\)\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/clip:\s*rect\(0 0 0 0\)/);
    expect(rule).not.toMatch(/display:\s*none/);
  });
  it('gives the brand a 45 px wide hit area', () => {
    expect(read('landing/LandingSequence.phone.css')).toMatch(/inset:\s*-8px -12px/);
  });
  it('sizes the brand to the measured mark', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/--breadcrumb-left:[^;]*21px/);
  });
});
