import { describe, expect, it } from 'vitest';
import { deriveOrbitClass, validateRecord } from './catalog-validate.js';
import { ObjType, OrbitClass } from './catalog-types.js';
import { HISTORICAL_2009_RECORDS, HISTORICAL_2009_TCA_MS } from './historical-2009.js';
import type { OmmRecord } from '@orcas/physics';

const NOW_MS = Date.parse('2026-08-22T00:00:00.000Z');

/** A real-shaped, healthy OMM record — ISS-like LEO orbit, epoch just
 * before NOW_MS so it propagates cleanly. Synthetic fixture, not a claim
 * about a real catalogued object (same convention as
 * packages/orcas-physics/test/propagate.test.ts). */
const VALID: OmmRecord = {
  OBJECT_NAME: 'ORCAS-TEST-SAT',
  OBJECT_ID: '1998-999Z',
  EPOCH: '2026-08-21T00:00:00.000000',
  MEAN_MOTION: 15.5,
  ECCENTRICITY: 0.0001,
  INCLINATION: 51.6,
  RA_OF_ASC_NODE: 0,
  ARG_OF_PERICENTER: 0,
  MEAN_ANOMALY: 0,
  EPHEMERIS_TYPE: 0,
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: '90001',
  ELEMENT_SET_NO: 999,
  REV_AT_EPOCH: 1,
  BSTAR: 0,
  MEAN_MOTION_DOT: 0,
  MEAN_MOTION_DDOT: 0,
};

describe('deriveOrbitClass', () => {
  it('classifies a ~417 km LEO orbit', () => {
    expect(deriveOrbitClass(15.5, 0.0001)).toBe(OrbitClass.LEO);
  });

  it('classifies a GPS-like MEO orbit', () => {
    expect(deriveOrbitClass(2.0, 0.01)).toBe(OrbitClass.MEO);
  });

  it('classifies a geostationary orbit', () => {
    expect(deriveOrbitClass(1.0027, 0.0002)).toBe(OrbitClass.GEO);
  });

  it('classifies a highly eccentric (Molniya-like) orbit as HEO regardless of altitude', () => {
    expect(deriveOrbitClass(2.0, 0.74)).toBe(OrbitClass.HEO);
  });
});

describe('validateRecord', () => {
  it('accepts a well-formed, propagatable record', () => {
    const result = validateRecord(VALID, NOW_MS);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.meta.norad).toBe('90001');
      expect(result.meta.orbitClass).toBe(OrbitClass.LEO);
      expect(result.meta.type).toBe(ObjType.Unknown);
      expect(Object.isFrozen(result.meta)).toBe(true);
      expect(Object.isFrozen(result.meta.record)).toBe(true);
    }
  });

  it('maps a recognised OBJECT_TYPE', () => {
    const result = validateRecord({ ...VALID, OBJECT_TYPE: 'ROCKET BODY' }, NOW_MS);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.meta.type).toBe(ObjType.RocketBody);
  });

  it('rejects a non-object', () => {
    const result = validateRecord('not a record', NOW_MS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.reason).toBe('missing-required-field');
  });

  it('rejects a record missing a required field', () => {
    const rest: Record<string, unknown> = { ...VALID };
    delete rest.NORAD_CAT_ID;
    const result = validateRecord(rest, NOW_MS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.reason).toBe('missing-required-field');
  });

  it('rejects a record with the wrong field type', () => {
    const result = validateRecord({ ...VALID, MEAN_MOTION: '15.5' }, NOW_MS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.reason).toBe('invalid-field-type');
  });

  it('rejects an unparseable EPOCH', () => {
    const result = validateRecord({ ...VALID, EPOCH: 'not-a-date' }, NOW_MS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.reason).toBe('invalid-field-type');
  });

  it('rejects an epoch implausibly far ahead of now', () => {
    // 10 days ahead — past the 7-day look-ahead window, so almost certainly a
    // wrong-year parse rather than real upstream data.
    const result = validateRecord({ ...VALID, EPOCH: '2026-09-01T00:00:00.000000' }, NOW_MS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.reason).toBe('epoch-implausibly-far-ahead');
  });

  it('accepts an epoch a day ahead of now, as Space-Track really publishes', () => {
    // Space-Track's gp class publishes epochs ahead for some deep-space
    // objects; TESS and both VELA satellites were ~23 h ahead on 2026-09-20.
    // Rejecting these silently dropped four real objects from the scene.
    const result = validateRecord({ ...VALID, EPOCH: '2026-08-23T00:00:00.000000' }, NOW_MS);
    expect(result.ok).toBe(true);
  });

  it('rejects a record whose elements cannot be propagated to now (decayed/bad)', () => {
    // Epoch far in the past relative to NOW_MS with a high drag term —
    // by the time NOW_MS arrives, SGP4 reports the object has decayed.
    const decayed: OmmRecord = {
      ...VALID,
      NORAD_CAT_ID: '90002',
      EPOCH: '2020-01-01T00:00:00.000000',
      BSTAR: 0.5,
      MEAN_MOTION: 16.5,
    };
    const result = validateRecord(decayed, NOW_MS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.reason).toBe('propagation-failed');
  });

  it('parses optional SATCAT metadata when present and defaults to null when omitted', () => {
    const withSatcat = validateRecord(
      {
        ...VALID,
        OWNER: ' US ',
        LAUNCH_DATE: '1998-11-20',
        LAUNCH_SITE: 'TYMSC',
        OPS_STATUS_CODE: '+',
        RCS: 402.15,
      },
      NOW_MS,
    );
    expect(withSatcat.ok).toBe(true);
    if (withSatcat.ok) {
      expect(withSatcat.meta.owner).toBe('US');
      expect(withSatcat.meta.launchDate).toBe('1998-11-20');
      expect(withSatcat.meta.launchSite).toBe('TYMSC');
      expect(withSatcat.meta.opsStatusCode).toBe('+');
      expect(withSatcat.meta.rcsM2).toBe(402.15);
    }

    const withoutSatcat = validateRecord(VALID, NOW_MS);
    expect(withoutSatcat.ok).toBe(true);
    if (withoutSatcat.ok) {
      expect(withoutSatcat.meta.owner).toBeNull();
      expect(withoutSatcat.meta.launchDate).toBeNull();
      expect(withoutSatcat.meta.launchSite).toBeNull();
      expect(withoutSatcat.meta.opsStatusCode).toBeNull();
      expect(withoutSatcat.meta.rcsM2).toBeNull();
    }
  });

  it('ignores empty SATCAT strings and non-finite or negative RCS values', () => {
    const emptyStrings = validateRecord(
      {
        ...VALID,
        OWNER: '   ',
        LAUNCH_DATE: '',
        LAUNCH_SITE: '  ',
        OPS_STATUS_CODE: '',
        RCS: 0,
      },
      NOW_MS,
    );
    expect(emptyStrings.ok).toBe(true);
    if (emptyStrings.ok) {
      expect(emptyStrings.meta.owner).toBeNull();
      expect(emptyStrings.meta.launchDate).toBeNull();
      expect(emptyStrings.meta.launchSite).toBeNull();
      expect(emptyStrings.meta.opsStatusCode).toBeNull();
      expect(emptyStrings.meta.rcsM2).toBe(0);
    }

    for (const badRcs of [-0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '12.3']) {
      const res = validateRecord({ ...VALID, RCS: badRcs }, NOW_MS);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.meta.rcsM2).toBeNull();
      }
    }
  });

  it('validates HISTORICAL_2009_RECORDS with their Space-Track SATCAT metadata', () => {
    const iridium = validateRecord(HISTORICAL_2009_RECORDS[0], HISTORICAL_2009_TCA_MS);
    expect(iridium.ok).toBe(true);
    if (iridium.ok) {
      expect(iridium.meta.owner).toBe('US');
      expect(iridium.meta.launchDate).toBe('1997-09-14');
      expect(iridium.meta.launchSite).toBe('TYMSC');
      expect(iridium.meta.opsStatusCode).toBe('+');
      expect(iridium.meta.rcsM2).toBeNull();
    }

    const cosmos = validateRecord(HISTORICAL_2009_RECORDS[1], HISTORICAL_2009_TCA_MS);
    expect(cosmos.ok).toBe(true);
    if (cosmos.ok) {
      expect(cosmos.meta.owner).toBe('CIS');
      expect(cosmos.meta.launchDate).toBe('1993-06-16');
      expect(cosmos.meta.launchSite).toBe('PLMSC');
      expect(cosmos.meta.opsStatusCode).toBe('-');
      expect(cosmos.meta.rcsM2).toBeNull();
    }
  });
});
