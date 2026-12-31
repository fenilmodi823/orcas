import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from '../data/catalog-types.js';
import { EMPTY_FILTERS } from '../data/object-filters.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useOverlayStore } from '../state/overlay-store.js';
import { FilterPanel } from './FilterPanel.js';

const ISS: ObjectMeta = {
  norad: '25544' as ObjectMeta['norad'],
  name: 'ISS (ZARYA)',
  objectId: '1998-067A',
  type: ObjType.Payload,
  orbitClass: OrbitClass.LEO,
  isActive: true,
  sourceType: 'live',
  source: 'celestrak',
  epochMs: 0,
  owner: null,
  launchDate: null,
  launchSite: null,
  opsStatusCode: null,
  rcsM2: null,
  record: { MEAN_MOTION: 15.5, ECCENTRICITY: 0.0007, INCLINATION: 51.63 } as ObjectMeta['record'],
};

const GOES: ObjectMeta = {
  ...ISS,
  norad: '41866' as ObjectMeta['norad'],
  name: 'GOES 16',
  objectId: '2016-071A',
  orbitClass: OrbitClass.GEO,
  isActive: false,
  record: { MEAN_MOTION: 1.0027, ECCENTRICITY: 0.0001, INCLINATION: 0.05 } as ObjectMeta['record'],
};

describe('FilterPanel (Stage C, Q45)', () => {
  afterEach(() => {
    useSelectionStore.setState({ filters: EMPTY_FILTERS });
    useOverlayStore.setState({ equatorialGrid: false, eclipticGrid: false, altitudeShells: false });
  });

  it('shows loading state before objects arrive and empty state when nothing is filtered', () => {
    const { rerender } = render(<FilterPanel objects={[]} />);
    expect(screen.getByText(/Loading the catalogue/)).toBeTruthy();

    rerender(<FilterPanel objects={[ISS, GOES]} />);
    expect(screen.getByText(/Everything is shown/)).toBeTruthy();
    expect(screen.getByText(/objects/).textContent).toContain('2 of 2 objects');
  });

  it('filters by orbit class and clears all', () => {
    render(<FilterPanel objects={[ISS, GOES]} />);
    fireEvent.click(screen.getByLabelText('GEO'));
    expect(screen.getByText(/objects/).textContent).toContain('1 of 2 objects');
    expect([...useSelectionStore.getState().filters.classes]).toEqual(['geo']);

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(useSelectionStore.getState().filters).toEqual(EMPTY_FILTERS);
    expect(screen.getByText(/objects/).textContent).toContain('2 of 2 objects');
  });

  it('shows "Minimum is above maximum" and does not apply an invalid range', () => {
    render(<FilterPanel objects={[ISS, GOES]} />);
    fireEvent.change(screen.getByLabelText('Perigee minimum (km)'), { target: { value: '800' } });
    fireEvent.change(screen.getByLabelText('Perigee maximum (km)'), { target: { value: '300' } });
    expect(screen.getByRole('alert').textContent).toBe('Minimum is above maximum');
    expect(useSelectionStore.getState().filters.perigeeKm).toEqual({ min: 800, max: null });
  });

  it('toggles 3D reference grid overlays via SceneOverlaysGroup', () => {
    render(<FilterPanel objects={[ISS, GOES]} />);
    fireEvent.click(screen.getByLabelText('Equatorial grid (J2000)'));
    fireEvent.click(screen.getByLabelText('Ecliptic plane (AU rings)'));
    fireEvent.click(screen.getByLabelText('LEO / MEO / GEO shells'));
    expect(useOverlayStore.getState()).toMatchObject({
      equatorialGrid: true,
      eclipticGrid: true,
      altitudeShells: true,
    });
  });

  it('toggles operational constellation chips mutually exclusively with breakup debris clouds', () => {
    const starlink: ObjectMeta = {
      ...ISS,
      norad: '55555' as ObjectMeta['norad'],
      name: 'STARLINK-31042',
      objectId: '2024-001A',
    };
    const fengyun: ObjectMeta = {
      ...ISS,
      norad: '30167' as ObjectMeta['norad'],
      name: 'FENGYUN 1C DEB',
      objectId: '1999-025DQ',
      type: ObjType.Debris,
    };
    render(<FilterPanel objects={[ISS, starlink, fengyun]} />);

    fireEvent.click(screen.getByRole('button', { name: /Starlink/ }));
    expect(useSelectionStore.getState().filters.constellation).toBe('starlink');
    expect(useSelectionStore.getState().filters.family).toBeNull();
    expect(screen.getByText(/objects/).textContent).toContain('1 of 3 objects');

    fireEvent.click(screen.getByRole('button', { name: /2007 Fengyun-1C ASAT/ }));
    expect(useSelectionStore.getState().filters.family).toBe('fengyun-1c');
    expect(useSelectionStore.getState().filters.constellation).toBeNull();
    expect(screen.getByText(/objects/).textContent).toContain('1 of 3 objects');
  });
});
