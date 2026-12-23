import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from '../data/catalog-types.js';
import { EMPTY_FILTERS } from '../data/object-filters.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useViewStore } from '../state/view-store.js';
import { HeaderSearch } from './HeaderSearch.js';

function makeObj(norad: string, name: string, objectId: string): ObjectMeta {
  return {
    norad: norad as ObjectMeta['norad'],
    name,
    objectId,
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
}

const OBJECTS = [
  makeObj('25544', 'ISS (ZARYA)', '1998-067A'),
  makeObj('20580', 'HST', '1990-037B'),
];

describe('HeaderSearch (Stage C, Q45)', () => {
  afterEach(() => {
    useSelectionStore.setState({ selectedNorad: null, selectedBody: null, searchQuery: '', filters: EMPTY_FILTERS });
    useViewStore.setState({ searchOpen: false });
  });

  it('finds HST first when typing "Hubble", selects on Enter, clears on Escape', () => {
    render(<HeaderSearch objects={OBJECTS} />);
    const input = screen.getByRole('combobox', { name: 'Search objects' });
    fireEvent.change(input, { target: { value: 'Hubble' } });

    const options = screen.getAllByRole('option');
    expect(options[0].textContent).toContain('HST');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(useSelectionStore.getState().selectedNorad).toBe('20580');

    fireEvent.keyDown(input, { key: 'Escape' });
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('focuses on "/" anywhere except while typing in another input', () => {
    render(
      <div>
        <input aria-label="Other field" />
        <HeaderSearch objects={OBJECTS} />
      </div>,
    );
    const other = screen.getByLabelText('Other field');
    const search = screen.getByRole('combobox', { name: 'Search objects' });

    other.focus();
    fireEvent.keyDown(other, { key: '/' });
    expect(document.activeElement).toBe(other);

    other.blur();
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(search);
  });

  it('shows "Showing 50 of 120" when capped and "No match for \'xyz\'" when empty', () => {
    const many = Array.from({ length: 120 }, (_, i) => makeObj(`5${i}`, `OBJ ${i}`, '2000-001A'));
    render(<HeaderSearch objects={many} />);
    const input = screen.getByRole('combobox', { name: 'Search objects' });

    fireEvent.change(input, { target: { value: '5' } });
    expect(screen.getByText('Showing 50 of 120')).toBeTruthy();

    fireEvent.change(input, { target: { value: 'xyz' } });
    expect(screen.getByText("No match for 'xyz'")).toBeTruthy();
  });

  it('shows the active filter count on the Filters button', () => {
    useSelectionStore.setState({
      filters: { ...EMPTY_FILTERS, classes: new Set(['geo']), active: 'active' },
    });
    render(<HeaderSearch objects={OBJECTS} />);
    expect(screen.getByRole('button', { name: 'Filters, 2 on' })).toBeTruthy();
  });

  it('closes the Filters popover when focusing search, and handles Escape from a result row without leaking', () => {
    render(<HeaderSearch objects={OBJECTS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByRole('region', { name: 'Catalogue filters' })).toBeTruthy();

    const input = screen.getByRole('combobox', { name: 'Search objects' });
    fireEvent.focus(input);
    expect(screen.queryByRole('region', { name: 'Catalogue filters' })).toBeNull();

    fireEvent.change(input, { target: { value: 'Hubble' } });
    const row = screen.getAllByRole('option')[0].querySelector('button')!;
    row.focus();
    let leaked = false;
    const onWin = (e: KeyboardEvent) => { if (e.key === 'Escape') leaked = true; };
    window.addEventListener('keydown', onWin);
    fireEvent.keyDown(row, { key: 'Escape' });
    window.removeEventListener('keydown', onWin);
    expect(leaked).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it('restores focus to the mobile trigger when closing the search sheet', () => {
    render(<HeaderSearch objects={OBJECTS} />);
    const trigger = screen.getByRole('button', { name: 'Search and filters' });
    fireEvent.click(trigger);
    expect(screen.getByRole('button', { name: 'Close search and filters' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close search and filters' }));
    expect(document.activeElement).toBe(trigger);
  });
});
