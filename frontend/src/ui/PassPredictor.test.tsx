import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from '../data/catalog-types.js';
import { useObserverStore } from '../state/observer-store.js';
import { PassPredictor } from './PassPredictor.js';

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

describe('PassPredictor', () => {
  afterEach(() => {
    useObserverStore.setState({ observer: null, showFootprint: false });
  });

  it('computes upcoming passes for a selected city and jumps clock on pass click', () => {
    const onJump = vi.fn();
    const { getByLabelText, getAllByTitle } = render(
      <PassPredictor object={ISS} startMs={Date.UTC(2026, 11, 21, 0, 0, 0)} onJumpToTime={onJump} />,
    );

    fireEvent.change(getByLabelText('Observer city'), { target: { value: 'ahmedabad' } });
    const passBtns = getAllByTitle('Jump simulation clock to max elevation');
    expect(passBtns.length).toBeGreaterThan(0);

    fireEvent.click(passBtns[0]!);
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(typeof onJump.mock.calls[0]?.[0]).toBe('number');
  });
});
