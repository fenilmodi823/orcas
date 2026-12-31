import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SkyPoint, TopocentricLook } from '@orcas/physics';
import { ObjType, OrbitClass, type ObjectMeta } from '../data/catalog-types.js';
import { useObserverStore } from '../state/observer-store.js';
import { PassPredictor } from './PassPredictor.js';
import { PassSkyDome } from './PassSkyDome.js';
import { skyDomeXY } from './sky-dome-projection.js';

const SAMPLE_ARC: readonly SkyPoint[] = [
  { tMs: 0, azimuthDeg: 315, elevationDeg: 10 },
  { tMs: 120_000, azimuthDeg: 225, elevationDeg: 65 },
  { tMs: 240_000, azimuthDeg: 135, elevationDeg: 10 },
];

const ISS: ObjectMeta = {
  norad: '25544' as ObjectMeta['norad'],
  name: 'ISS (ZARYA)',
  objectId: '1998-067A',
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
  record: {
    OBJECT_NAME: 'ISS (ZARYA)',
    OBJECT_ID: '1998-067A',
    EPOCH: '2026-12-21T00:00:00Z',
    MEAN_MOTION: 15.5,
    ECCENTRICITY: 0.0005,
    INCLINATION: 51.64,
    RA_OF_ASC_NODE: 120,
    ARG_OF_PERICENTER: 45,
    MEAN_ANOMALY: 0,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: '25544',
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 60000,
    BSTAR: 0.00005,
    MEAN_MOTION_DOT: 0,
    MEAN_MOTION_DDOT: 0,
  },
};

describe('skyDomeXY', () => {
  it('maps zenith and cardinal horizon bearings to SVG coordinates', () => {
    const zenith = skyDomeXY(0, 90, 60, 72);
    expect(zenith.x).toBeCloseTo(72, 6);
    expect(zenith.y).toBeCloseTo(72, 6);

    const north = skyDomeXY(0, 0, 60, 72);
    expect(north.x).toBeCloseTo(72, 6);
    expect(north.y).toBeCloseTo(12, 6);

    const east = skyDomeXY(90, 0, 60, 72);
    expect(east.x).toBeCloseTo(132, 6);
    expect(east.y).toBeCloseTo(72, 6);

    const south = skyDomeXY(180, 0, 60, 72);
    expect(south.x).toBeCloseTo(72, 6);
    expect(south.y).toBeCloseTo(132, 6);

    const west = skyDomeXY(270, 0, 60, 72);
    expect(west.x).toBeCloseTo(12, 6);
    expect(west.y).toBeCloseTo(72, 6);
  });
});

describe('PassSkyDome', () => {
  it('renders polar sky chart, cardinal labels, arc polyline, and live readout above horizon', () => {
    const liveLook: TopocentricLook = { azimuthDeg: 210, elevationDeg: 42, slantRangeKm: 610 };
    const { container, getByRole, getByText } = render(
      <PassSkyDome
        arc={SAMPLE_ARC}
        visibility="optical"
        liveLook={liveLook}
        passLabel="NW → 65° SW → SE"
      />,
    );

    const svg = getByRole('img', { name: 'Sky pass chart: NW → 65° SW → SE' });
    expect(svg.tagName.toLowerCase()).toBe('svg');

    for (const dir of ['N', 'E', 'S', 'W']) {
      expect(getByText(dir)).toBeTruthy();
    }

    const polyline = container.querySelector('polyline');
    expect(polyline).not.toBeNull();
    expect(polyline?.getAttribute('data-vis')).toBe('optical');

    expect(getByText(/Live: 42° el · SW \(210°\)/)).toBeTruthy();
    expect(getByText('NW → 65° SW → SE')).toBeTruthy();
  });

  it('hides live readout when liveLook is null or below the horizon', () => {
    const { queryByText, rerender } = render(
      <PassSkyDome
        arc={SAMPLE_ARC}
        visibility="daylight"
        liveLook={null}
        passLabel="NW → 65° SW → SE"
      />,
    );
    expect(queryByText(/Live:/)).toBeNull();

    rerender(
      <PassSkyDome
        arc={SAMPLE_ARC}
        visibility="eclipsed"
        liveLook={{ azimuthDeg: 90, elevationDeg: -4, slantRangeKm: 2800 }}
        passLabel="NW → 65° SW → SE"
      />,
    );
    expect(queryByText(/Live:/)).toBeNull();
  });
});

describe('PassPredictor with PassSkyDome', () => {
  afterEach(() => {
    useObserverStore.setState({ observer: null, showFootprint: false });
  });

  it('renders sky dome, compass bearings, pass selection, and Jump button for an observer', () => {
    const onJump = vi.fn();
    const { getByLabelText, getByRole, getAllByRole } = render(
      <PassPredictor object={ISS} startMs={Date.UTC(2026, 11, 21, 0, 0, 0)} onJumpToTime={onJump} />,
    );

    fireEvent.change(getByLabelText('Observer city'), { target: { value: 'ahmedabad' } });

    const chart = getByRole('img', { name: /^Sky pass chart: / });
    expect(chart).toBeTruthy();
    expect(chart.getAttribute('aria-label')).toMatch(/(N|NE|E|SE|S|SW|W|NW) → \d+° (N|NE|E|SE|S|SW|W|NW) → (N|NE|E|SE|S|SW|W|NW)/);

    const passButtons = getAllByRole('button', { pressed: true });
    expect(passButtons.length).toBe(1);

    const allRowBtns = getAllByRole('button', { pressed: false });
    if (allRowBtns.length > 0) {
      fireEvent.click(allRowBtns[0]!);
      expect(allRowBtns[0]!.getAttribute('aria-pressed')).toBe('true');
      expect(passButtons[0]!.getAttribute('aria-pressed')).toBe('false');
    }

    const jumpButtons = getAllByRole('button', { name: 'Jump simulation clock to max elevation' });
    expect(jumpButtons.length).toBeGreaterThan(0);

    fireEvent.click(jumpButtons[0]!);
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(typeof onJump.mock.calls[0]?.[0]).toBe('number');
  });
});
