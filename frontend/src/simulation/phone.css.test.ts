import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => readFileSync(resolve(process.cwd(), 'src', f), 'utf8');
const phone = (css: string) => css.slice(css.indexOf('@media (max-width: 47.99rem)'));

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
  it('keeps the phone column full width, folded legend or not', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/\.simulation\[data-legend-folded\] \.simulation__bottom\s*\{[^}]*--reserve-r:\s*var\(--edge-inset\)/);
  });
  it('gaps the trail, and clips it with an ellipsis on phones', () => {
    const css = read('simulation/SimulationView.css');
    expect(css).toMatch(/\.simulation__trail\s*\{[^}]*gap:\s*var\(--space-3\)/);
    expect(phone(css)).toMatch(/\.breadcrumb__list\s*\{[^}]*overflow:\s*hidden/);
    expect(phone(css)).toMatch(/\.breadcrumb__current\s*\{[^}]*text-overflow:\s*ellipsis/);
  });
  it('sizes the brand to the measured mark', () => {
    expect(phone(read('simulation/SimulationView.css'))).toMatch(/--breadcrumb-left:[^;]*21px/);
  });
});
