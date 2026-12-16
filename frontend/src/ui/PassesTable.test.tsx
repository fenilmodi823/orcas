import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Conjunction } from '../data/conjunction-client.js';
import { PassesTable } from './PassesTable.js';

const T0 = Date.parse('2026-09-30T02:51:56Z');
const RUN = { completedAtMs: T0, windowStartMs: T0 - 3_600_000, windowEndMs: T0 + 3_600_000, reportingDistanceKm: 5 };
const C: Conjunction = {
  tcaMs: T0, missDistanceKm: 0.028, relativeSpeedKmS: 13.07, maximumPc: 0.313, aspectRatio: 3, hardBodyRadiusKm: 0.02,
  dilutionSigmaKm: 0.0114, valid2d: true, validityReason: null, method: 'm',
  primary: { noradId: '53252', name: 'STARLINK-4158', elementSetEpochMs: T0 },
  secondary: { noradId: '58000', name: 'PELICAN-6', elementSetEpochMs: T0 },
};

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PassesTable', () => {
  it('is a plain table, no surface of its own: the status window scrolls (Fix 3)', () => {
    const { container } = render(<PassesTable run={RUN} passes={[C]} wallNowMs={T0} onWatch={vi.fn()} onHide={vi.fn()} />);
    const root = container.querySelector('.passes-table');
    expect(root?.classList.contains('glass-surface')).toBe(false);
    expect(root?.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  // I-1: Hide stays outside the horizontal scroll wrapper so it never scrolls off-screen,
  // while a visually hidden <caption> keeps the table accessibly named.
  it('keeps the caption bar and Hide outside the horizontal scroller, with an accessible table caption', () => {
    const { container } = render(<PassesTable run={RUN} passes={[C]} wallNowMs={T0} onWatch={vi.fn()} onHide={vi.fn()} />);
    const scroll = container.querySelector('.passes-table__scroll');
    const bar = container.querySelector('.passes-table > .passes-table__caption');
    expect(bar?.querySelector('button')?.textContent).toBe('Hide');
    expect(scroll?.contains(bar)).toBe(false);
    expect(scroll?.querySelector('table > caption.passes-table__sr')?.textContent).toContain('Screened');
  });

  it('scrolls a table wider than the window inside .passes-table__scroll with a readable Pair column', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/ui/PassesTable.css'), 'utf8').replace(/\r\n/g, '\n');
    expect(css).toMatch(/^\.passes-table__scroll\s*\{[^}]*overflow-x:\s*auto/m);
    expect(css).toMatch(/\.passes-table td:first-child\s*\{[^}]*min-width:/);
  });
});
