import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppShellFallback } from './ui/AppShellFallback.js';

const SRC_DIR = resolve(process.cwd(), 'src');

function readSrc(relPath: string): string {
  return readFileSync(resolve(SRC_DIR, relPath), 'utf8').replace(/\r\n/g, '\n');
}

describe('P1-5 font diet and Liquid Glass Suspense shell', () => {
  it('renders AppShellFallback with role="status" and accessible label', () => {
    render(<AppShellFallback />);

    const status = screen.getByRole('status', { name: 'Loading simulation workspace' });
    expect(status).toBeTruthy();
  });

  it('imports ./styles/fonts.css in main.tsx without legacy fontsource CSS imports', () => {
    const main = readSrc('main.tsx');

    expect(main).toContain('./styles/fonts.css');
    expect(main).not.toContain('@fontsource-variable/archivo/wdth.css');
    expect(main).not.toContain('@fontsource/jetbrains-mono/400.css');
    expect(main).not.toContain('@fontsource/jetbrains-mono/700.css');
  });

  it('ships woff2-only font faces in styles/fonts.css with zero legacy .woff references', () => {
    const fontsCss = readSrc('styles/fonts.css');

    expect(fontsCss).toContain('.woff2');
    expect(fontsCss).not.toContain(".woff')");
    expect(fontsCss).not.toContain('cyrillic');
    expect(fontsCss).not.toContain('vietnamese');
  });

  it('replaces every <Suspense fallback={null}> in App.tsx with AppShellFallback', () => {
    const app = readSrc('App.tsx');

    expect(app).not.toContain('<Suspense fallback={null}>');
    expect(app).toContain('<Suspense fallback={<AppShellFallback />}>');
  });
});
