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

  // F3: a flex <caption> becomes an anonymous cell, squeezed into the Pair column.
  it('keeps the caption a table caption: the flex row is an element inside it', () => {
    const { container } = render(<PassesTable run={RUN} passes={[C]} wallNowMs={T0} onWatch={vi.fn()} onHide={vi.fn()} />);
    const row = container.querySelector('caption > .passes-table__caption');
    expect(row?.querySelector('button')?.textContent).toBe('Hide');
    const css = readFileSync(resolve(process.cwd(), 'src/ui/PassesTable.css'), 'utf8').replace(/\r\n/g, '\n');
    expect(css).not.toMatch(/\.passes-table caption\s*\{[^}]*display/);
    expect(css).toMatch(/\.passes-table__caption\s*\{[^}]*display:\s*flex/);
  });

  it('scrolls a table wider than the window inside it, instead of cutting the Watch column', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/ui/PassesTable.css'), 'utf8').replace(/\r\n/g, '\n');
    expect(css).toMatch(/^\.passes-table\s*\{[^}]*overflow-x:\s*auto/m);
    expect(css).toMatch(/\.passes-table td:first-child\s*\{[^}]*min-width:/);
  });
});
