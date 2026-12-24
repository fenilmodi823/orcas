import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ObjectPanel } from './ObjectPanel.js';
import { EMPTY_FILTERS } from '../data/object-filters.js';
import { resetModelManifestForTest } from '../data/use-model-manifest.js';
import type { ModelManifest } from '../data/model-manifest.js';
import { useSelectionStore, type SelectableObject } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import type { DetailGroup } from './object-detail-model.js';

const ISS: SelectableObject = {
  id: '25544',
  name: 'ISS (ZARYA)',
  noradId: '25544',
  orbitClass: 'leo',
  altitudeKm: 419,
  velocityKmS: 7.66,
  inclinationDeg: 51.6,
};

const GROUPS: DetailGroup[] = [
  { id: 'identity', title: 'Identity', fields: [{ label: 'NORAD', value: '25544' }] },
  { id: 'provenance', title: 'Provenance', fields: [{ label: 'Element-set epoch', value: '2026-09-17 04:12:15 UTC' }] },
];

describe('ObjectPanel', () => {
  it('shows the object, its live readouts and every detail group at once', () => {
    render(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'ISS (ZARYA)' })).toBeTruthy();
    expect(screen.getByText('Altitude')).toBeTruthy();
    // No "More information" disclosure: a full-height panel shows everything.
    expect(screen.getByRole('region', { name: 'Identity' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Provenance' })).toBeTruthy();
    expect(screen.queryByText(/More information/)).toBeNull();
  });

  it('closes from its button and from Escape', () => {
    const onClose = vi.fn();
    render(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('says the position is still being computed instead of inventing readouts', () => {
    render(<ObjectPanel object={ISS} readouts={null} groups={GROUPS} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'ISS (ZARYA)' })).toBeTruthy();
    expect(screen.getByText(/Computing position/)).toBeTruthy();
    expect(screen.queryByText('Altitude')).toBeNull();
  });

  it('renders extra actions under the groups', () => {
    render(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} onClose={vi.fn()} actions={<button type="button">Export</button>} />);
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
  });

  function renderPanel(overrides: Partial<Pick<SelectableObject, 'altitudeKm' | 'velocityKmS' | 'inclinationDeg'>>) {
    return render(<ObjectPanel object={ISS} readouts={{ ...ISS, ...overrides }} groups={[]} onClose={vi.fn()} />);
  }

  it('sizes the summary row to its widest value (Fix 1)', () => {
    const { container } = renderPanel({ altitudeKm: 1_608_856, velocityKmS: -12.34, inclinationDeg: 179.99 });
    const row = container.querySelector<HTMLElement>('.object-panel__summary');
    expect(row?.classList.contains('readout-fit')).toBe(true);
    expect(row?.style.getPropertyValue('--readout-chars')).toBe('9');
  });

  it('keeps a GEO row at the floor', () => {
    const { container } = renderPanel({ altitudeKm: 35_785.4, velocityKmS: 3.07, inclinationDeg: 0.72 });
    expect(container.querySelector<HTMLElement>('.object-panel__summary')?.style.getPropertyValue('--readout-chars')).toBe('7');
  });

  it('puts the unit in its own element, so it can wrap under the number', () => {
    const { container } = renderPanel({ altitudeKm: 35_785.4, velocityKmS: 3.07, inclinationDeg: 0.72 });
    const value = container.querySelector('.telemetry-readout__value');
    expect(value?.querySelector('.telemetry-readout__num')?.textContent).toBe('35785.4');
    expect(value?.querySelector('.telemetry-readout__unit')?.textContent).toBe('km');
  });

  afterEach(() => {
    useSelectionStore.setState({ filters: EMPTY_FILTERS });
    useViewStore.setState({ panelCollapsed: false });
    resetModelManifestForTest(null);
  });

  it('shows "Hidden by filters" when active filters exclude the selected object, and clears when filters clear (Review Focus 1)', () => {
    useSelectionStore.setState({ filters: { ...EMPTY_FILTERS, classes: new Set(['geo']) } });
    render(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} onClose={vi.fn()} />);
    expect(screen.getByText('Hidden by filters')).toBeTruthy();

    act(() => {
      useSelectionStore.getState().setFilters(EMPTY_FILTERS);
    });
    expect(screen.queryByText('Hidden by filters')).toBeNull();
  });

  it('collapses to header + summary row and persists across selection changes (Stage C Task 6)', () => {
    const { rerender } = render(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: 'Collapse panel' });
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(btn);
    expect(screen.getByRole('button', { name: 'Expand panel' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('heading', { name: 'ISS (ZARYA)' })).toBeTruthy();
    expect(screen.getByText('Altitude')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Identity' })).toBeNull();

    // Changing selection preserves collapsed state (session preference).
    const hst: SelectableObject = { ...ISS, id: '20580', name: 'HST', noradId: '20580' };
    rerender(<ObjectPanel object={hst} readouts={hst} groups={GROUPS} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Expand panel' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Identity' })).toBeNull();
  });

  it('hides the collapse button under 48rem (phone sheet peek handles collapsing)', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/ui/ObjectPanel.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width:\s*47\.99rem\)[\s\S]*?\.object-panel__collapse\s*\{\s*display:\s*none;/);
  });

  it('credits a modelled object and states that orientation is approximate', () => {
    const manifest: ModelManifest = {
      version: 1,
      models: [
        {
          key: { kind: 'norad', norad: '25544' },
          file: '/models/iss.glb',
          sourceUrl: 'https://science.nasa.gov/3d-resources/international-space-station-iss-b/',
          licence: 'NASA-3D-Resources README: "These assets are free and without copyright."',
          credit: 'NASA/Michael D. Carbajal',
          logo: 'none found',
          realSizeM: 109,
          realSizeCitation: 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/',
          nativeLongestM: 45.54,
          poseAxis: [1, 0, 0],
          trianglesBefore: 174440,
          trianglesAfter: 130314,
          drawCalls: 36,
          bytesBefore: 476992,
          bytesAfter: 583288,
        },
      ],
    };
    resetModelManifestForTest(manifest);
    render(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} onClose={vi.fn()} />);
    expect(screen.getByText('3D model: NASA/Michael D. Carbajal. Orientation is approximate.')).toBeTruthy();
  });

  it('says "Schematic 3D class shape — actual appearance not available" for an unmodelled object', () => {
    const hst: SelectableObject = { ...ISS, id: '20580', name: 'HST', noradId: '20580' };
    render(<ObjectPanel object={hst} readouts={hst} groups={GROUPS} onClose={vi.fn()} />);
    expect(screen.getByText('Schematic 3D class shape — actual appearance not available')).toBeTruthy();
  });

  it('renders ObjectAbout between summary and detail groups, and hides it when collapsed or null', () => {
    const about = { text: 'Crewed orbital laboratory in LEO.', source: 'NASA' };
    const { container, rerender } = render(
      <ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} about={about} onClose={vi.fn()} />,
    );
    const aboutEl = screen.getByRole('region', { name: 'About' });
    const summaryEl = container.querySelector('.object-panel__summary')!;
    const detailEl = container.querySelector('.object-detail')!;
    expect(summaryEl.compareDocumentPosition(aboutEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(aboutEl.compareDocumentPosition(detailEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Source: NASA')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse panel' }));
    expect(screen.queryByRole('region', { name: 'About' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Expand panel' }));
    rerender(<ObjectPanel object={ISS} readouts={ISS} groups={GROUPS} about={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('region', { name: 'About' })).toBeNull();
  });
});
