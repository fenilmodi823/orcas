import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = resolve(process.cwd(), 'src');
const cssFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith('.css') ? [p] : [];
  });
// Debug routes keep their own pages; the product's CSS lives in these folders.
const product = cssFiles(src).filter((p) => /[/\\](simulation|ui|landing|styles)[/\\]/.test(p));
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

describe('responsive foundation (Stage B.2)', () => {
  it('rem breakpoints: no media condition names width or height in px, so zoom and font size move the tiers', () => {
    // At 200 % zoom a 1280 px laptop is 640 CSS px = 40rem: only a rem query puts it in the phone tier (< 48rem).
    for (const p of product) expect(read(p), p).not.toMatch(/@media[^{]*(width|height)[^{]*\d+px/);
  });
  it('fills the dynamic viewport, never 100vh', () => {
    expect(read(join(src, 'simulation/SimulationView.css'))).toMatch(/\.simulation\s*\{[^}]*height:\s*100dvh/);
  });
  it('lets the page reach the safe areas', () => {
    expect(read(resolve(process.cwd(), 'index.html'))).toMatch(/viewport-fit=cover/);
  });
  // The first rule inside each file's coarse block: [selector fragment, file]. [^{}] cannot cross a brace.
  const coarse: [string, string, string][] = [
    ['ui/TimeTransport.css', 'time-transport__now', '44px'],
    ['simulation/CreditLine.css', 'credit-line__toggle', '44px'],
    ['ui/OrbitClassLegend.css', 'orbit-class-legend__dismiss::after', 'inset: -10px'],
    ['ui/ConjunctionWarning.css', 'conjunction-warning__button', '44px'],
    ['ui/SceneToggle.css', 'scene-toggle', 'min-width: 44px'],
    ['ui/CameraViews.css', 'camera-views__option', '44px'],
    ['ui/Breadcrumb.css', 'breadcrumb__link', '44px'],
    ['ui/FilterChip.css', 'filter-chip', '44px'],
    ['ui/RelatedBlock.css', 'related-block__chip', '44px'],
    ['simulation/StatusWindow.css', 'status-window__chip', '44px'],
    ['ui/ExportEphemerisButton.css', 'export-ephemeris', '44px'],
    ['ui/TimeClock.css', 'time-clock', '44px'],
    ['landing/LandingSequence.phone.css', 'landing-sequence__brand', 'inset: -8px -12px'],
  ];
  const esc = (t: string) => t.replace(/[.:]/g, '\\$&');
  it.each(coarse)('gives touch screens a 44 px target in %s (%s)', (f, sel, want) => {
    const re = new RegExp('@media \\(pointer: coarse\\)\\s*\\{[^{}]*' + esc(sel) + '[^{}]*\\{[^}]*' + esc(want));
    expect(read(join(src, f)), f).toMatch(re);
  });
  it('gives the time scrubber a 28 px coarse touch target with zero overlap margin (WCAG 2.5.8)', () => {
    expect(read(join(src, 'ui/TimeScrubber.css'))).toMatch(
      /@media \(pointer: coarse\)\s*\{[^{}]*time-scrubber__track[^{}]*\{[^}]*height:\s*28px;\s*margin:\s*0/,
    );
  });
  it('gives the ephemeris download and sheet close 24 px with a fine pointer (WCAG 2.5.8)', () => {
    expect(read(join(src, 'ui/ExportEphemerisButton.css'))).toMatch(/^\.export-ephemeris\s*\{[^}]*min-height:\s*var\(--space-6\)/m);
    expect(read(join(src, 'simulation/StatusWindow.css'))).toMatch(/^\.status-window__close\s*\{[^}]*min-width:\s*var\(--space-6\);\s*min-height:\s*var\(--space-6\)/m);
    expect(read(join(src, 'landing/LandingSequence.phone.css'))).toMatch(/@media \(max-width: 47\.99rem\)\s*\{[\s\S]*?\.landing-sequence__brand\[data-settled\]::before\s*\{[^}]*inset:\s*0 -2px/);
  });
  it('wraps the quiet conjunction warning line so Go there never overflows the status window', () => {
    const css = read(join(src, 'ui/ConjunctionWarning.css'));
    expect(css).toMatch(/\.conjunction-warning__quiet\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.conjunction-warning__button,\s*\.conjunction-warning__icon\s*\{[^}]*flex-shrink:\s*0/);
  });
  it('keeps the 32 px close buttons at 44 px with a hit area that is always on', () => {
    for (const [f, sel] of [['ui/ObjectPanel.css', 'object-panel__close'], ['ui/TimeTransport.css', 'time-transport__icon']] as const) {
      const css = read(join(src, f));
      expect(css, f).toMatch(new RegExp('\\.' + sel + '\\s*\\{[^}]*width: 32px'));
      expect(css, f).toMatch(new RegExp('\\.' + sel + '::before\\s*\\{[^}]*inset: -6px'));
    }
  });
});
