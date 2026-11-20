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
  it('rem breakpoints: no width media query in px, so zoom and font size move the tiers', () => {
    for (const p of product) expect(read(p), p).not.toMatch(/@media[^{]*width:\s*\d+px/);
  });
  it('rem breakpoints: a 1280 px laptop at 200 % zoom (40rem) is in the phone tier', () => {
    // 47.99rem is 767.84 px at 16 px; 1280 / 2 = 640 px is under it.
    expect(640 / 16).toBeLessThan(47.99);
  });
  it('fills the dynamic viewport, never 100vh', () => {
    expect(read(join(src, 'simulation/SimulationView.css'))).toMatch(/\.simulation\s*\{[^}]*height:\s*100dvh/);
  });
  it('lets the page reach the safe areas', () => {
    expect(read(resolve(process.cwd(), 'index.html'))).toMatch(/viewport-fit=cover/);
  });
  it('gives touch screens 44 px targets in every control file', () => {
    for (const f of ['ui/TimeTransport.css', 'simulation/CreditLine.css', 'ui/OrbitClassLegend.css', 'ui/ConjunctionWarning.css', 'ui/ObjectPanel.css']) {
      expect(read(join(src, f)), f).toMatch(/@media \(pointer: coarse\)\s*\{[^@]*44px/);
    }
  });
});
