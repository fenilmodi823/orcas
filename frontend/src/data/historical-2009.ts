import type { OmmRecord } from '@orcas/physics';
import type { NoradId } from './catalog-types.js';
import type { PendingView } from '../simulation/use-pending-view.js';

/**
 * Real pre-event Space-Track element sets for the 10 February 2009 Iridium 33 /
 * Cosmos 2251 collision, converted verbatim from
 * `data/sample/iridium33_cosmos2251_2009_spacetrack.tle` (the latest sets with
 * epochs before T0 = 2009-02-10 16:56:00 UTC — what a 2009 screener could have
 * had, never the post-collision hindsight sets).
 *
 * Cross-checked against `backend/tests/golden/test_2009_reconstruction.py`:
 *   - TCA: 2009-02-10 16:55:59.796 UTC (inside SOCRATES's 16:55:59.670–59.990 window)
 *   - Pre-event miss: 698.0 m (SOCRATES published pre-event miss: 584 m)
 *   - Relative speed: 11.647 km/s (published 11.7 km/s)
 *   - Altitude / location: 788.6 km over 72.51° N, 97.90° E (northern Siberia)
 *   - Maximum P_c (20 m HBR, aspect ratio 3): 9.0 × 10⁻⁴ (above NASA's 10⁻⁴ threshold)
 */
export const HISTORICAL_2009_IRIDIUM_NORAD = '24946' as NoradId;
export const HISTORICAL_2009_COSMOS_NORAD = '22675' as NoradId;

export const HISTORICAL_2009_TCA_MS = Date.parse('2009-02-10T16:55:59.796Z');
export const HISTORICAL_2009_LEAD_MS = 30_000;
export const HISTORICAL_2009_START_MS = HISTORICAL_2009_TCA_MS - HISTORICAL_2009_LEAD_MS;
export const HISTORICAL_2009_WINDOW_START_MS = HISTORICAL_2009_TCA_MS - 15 * 60_000;
export const HISTORICAL_2009_WINDOW_END_MS = HISTORICAL_2009_TCA_MS + 15 * 60_000;

export const HISTORICAL_2009_FACTS = Object.freeze({
  title: '10 Feb 2009 · Iridium 33 / Cosmos 2251',
  tcaLabel: '2009-02-10 22:25:59 IST (16:55:59 UTC)',
  preEventMissLabel: '698.0 m (584 m published SOCRATES)',
  relativeSpeedLabel: '11.647 km/s',
  altitudeLabel: '788.6 km · 72.51° N, 97.90° E',
  maxPcLabel: '9.0 × 10⁻⁴ (20 m HBR, AR 3)',
  sourceLabel: 'Pre-event Space-Track element sets (9 Feb 2009)',
});

interface HistoricalOmmRecord extends OmmRecord {
  readonly OBJECT_TYPE: string;
  readonly IS_ACTIVE: boolean;
  readonly SOURCE_TYPE: string;
  readonly SOURCE: string;
  readonly OWNER: string;
  readonly LAUNCH_DATE: string;
  readonly LAUNCH_SITE: string;
  readonly OPS_STATUS_CODE: string;
}

export const HISTORICAL_2009_RECORDS: readonly HistoricalOmmRecord[] = Object.freeze([
  Object.freeze({
    OBJECT_NAME: 'IRIDIUM 33',
    OBJECT_ID: '1997-051C',
    EPOCH: '2009-02-09T18:49:39.281952Z',
    MEAN_MOTION: 14.34219863,
    ECCENTRICITY: 0.0002288,
    INCLINATION: 86.3994,
    RA_OF_ASC_NODE: 121.7028,
    ARG_OF_PERICENTER: 85.1644,
    MEAN_ANOMALY: 274.9812,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: '24946',
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 59733,
    BSTAR: 0.000047668,
    MEAN_MOTION_DOT: 0.00000153,
    MEAN_MOTION_DDOT: 0,
    OBJECT_TYPE: 'PAYLOAD',
    IS_ACTIVE: true,
    SOURCE_TYPE: 'historical',
    SOURCE: 'spacetrack-gp',
    OWNER: 'US',
    LAUNCH_DATE: '1997-09-14',
    LAUNCH_SITE: 'TYMSC',
    OPS_STATUS_CODE: '+',
  }),
  Object.freeze({
    OBJECT_NAME: 'COSMOS 2251',
    OBJECT_ID: '1993-036A',
    EPOCH: '2009-02-09T11:57:36.890496Z',
    MEAN_MOTION: 14.31135643,
    ECCENTRICITY: 0.0016027,
    INCLINATION: 74.0355,
    RA_OF_ASC_NODE: 19.4646,
    ARG_OF_PERICENTER: 98.7014,
    MEAN_ANOMALY: 261.5952,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: '22675',
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 81741,
    BSTAR: 0.0000095251,
    MEAN_MOTION_DOT: -1e-8,
    MEAN_MOTION_DDOT: 0,
    OBJECT_TYPE: 'PAYLOAD',
    IS_ACTIVE: false,
    SOURCE_TYPE: 'historical',
    SOURCE: 'spacetrack-gp',
    OWNER: 'CIS',
    LAUNCH_DATE: '1993-06-16',
    LAUNCH_SITE: 'PLMSC',
    OPS_STATUS_CODE: '-',
  }),
]);

/** True when `atMs` targets the bundled 2009 Iridium–Cosmos historical replay window. */
export function isHistorical2009Ms(atMs: number | null | undefined): boolean {
  return typeof atMs === 'number' && atMs >= HISTORICAL_2009_WINDOW_START_MS && atMs <= HISTORICAL_2009_WINDOW_END_MS;
}

/** Pending view that positions the camera on Iridium 33 with Cosmos 2251 approaching. */
export function historical2009View(offsetMs: number = -HISTORICAL_2009_LEAD_MS, paused = false): PendingView {
  return {
    selected: HISTORICAL_2009_IRIDIUM_NORAD,
    epochMs: HISTORICAL_2009_TCA_MS + offsetMs,
    rate: 1,
    paused,
  };
}
