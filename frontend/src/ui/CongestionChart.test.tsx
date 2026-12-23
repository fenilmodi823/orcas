import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from '../data/catalog-types.js';
import { EMPTY_FILTERS } from '../data/object-filters.js';
import { CongestionChart } from './CongestionChart.js';

const SAMPLE: ObjectMeta[] = [
  {
    norad: '1' as ObjectMeta['norad'],
    name: 'STARLINK-TEST',
    objectId: '2026-001A',
    type: ObjType.Payload,
    orbitClass: OrbitClass.LEO,
    isActive: true,
    sourceType: 'real',
    source: 'spacetrack-gp',
    epochMs: Date.UTC(2026, 11, 21),
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record: { MEAN_MOTION: 15.06, ECCENTRICITY: 0.0001, INCLINATION: 53 } as ObjectMeta['record'],
  },
];

describe('CongestionChart', () => {
  it('renders peak shell readout and toggles perigee band filter on bar click', () => {
    const onSelectBand = vi.fn();
    const { getByLabelText, getByText } = render(
      <CongestionChart objects={SAMPLE} filters={EMPTY_FILTERS} onSelectBand={onSelectBand} />,
    );
    expect(getByText(/Peak 500–550 km/)).toBeTruthy();

    const bar = getByLabelText(/500 to 550 km/i);
    fireEvent.click(bar);
    expect(onSelectBand).toHaveBeenCalledWith(500, 550);

    // Touch-friendly shell stepper advances focus to 550-600 km and applies via the 44px shell button.
    fireEvent.click(getByLabelText(/Inspect higher 50 km altitude shell/i));
    fireEvent.click(getByText(/Filter 550–600 km shell/i));
    expect(onSelectBand).toHaveBeenCalledWith(550, 600);
  });
});
