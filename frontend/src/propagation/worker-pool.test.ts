import { describe, expect, it } from 'vitest';
import { satrecFromOmm } from '@orcas/physics';
import type { OmmRecord } from '@orcas/physics';
import { createPropagationPool, createInProcessRunner } from './worker-pool.js';
import type { ObjectMeta } from '../data/catalog-types.js';
import { OrbitClass, ObjType } from '../data/catalog-types.js';

function objectMeta(norad: string, record: OmmRecord): ObjectMeta {
  return {
    norad: norad as ObjectMeta['norad'],
    name: record.OBJECT_NAME,
    objectId: record.OBJECT_ID,
    type: ObjType.Payload,
    orbitClass: OrbitClass.LEO,
    isActive: true,
    sourceType: 'real',
    source: 'celestrak',
    epochMs: Date.parse('2026-01-01T00:00:00.000Z'),
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record,
  };
}

function omm(norad: string): OmmRecord {
  return {
    OBJECT_NAME: `SAT-${norad}`,
    OBJECT_ID: '2026-999A',
    EPOCH: '2026-01-01T00:00:00.000000',
    MEAN_MOTION: 15.5,
    ECCENTRICITY: 0.001,
    INCLINATION: 51.6,
    RA_OF_ASC_NODE: 0,
    ARG_OF_PERICENTER: 0,
    MEAN_ANOMALY: 0,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: norad,
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 1,
    BSTAR: 0,
    MEAN_MOTION_DOT: 0,
    MEAN_MOTION_DDOT: 0,
  };
}

const NORADS = Array.from({ length: 10 }, (_, i) => `90${String(i).padStart(4, '0')}`);
const RECORDS = new Map(NORADS.map((n) => [n, omm(n)]));
const OBJECTS = NORADS.map((n) => objectMeta(n, RECORDS.get(n)!));
const SATRECS = new Map(NORADS.map((n) => [n, satrecFromOmm(RECORDS.get(n)!)]));

const T0_MS = Date.parse('2026-01-01T00:00:00.000Z');
const T1_MS = T0_MS + 30_000;

describe('createPropagationPool', () => {
  it('reassembles results in the original object order regardless of shard count', async () => {
    const pool1 = createPropagationPool([createInProcessRunner(SATRECS)]);
    const pool4 = createPropagationPool([
      createInProcessRunner(SATRECS),
      createInProcessRunner(SATRECS),
      createInProcessRunner(SATRECS),
      createInProcessRunner(SATRECS),
    ]);

    const result1 = await pool1.buildSegments(OBJECTS, T0_MS, T1_MS);
    const result4 = await pool4.buildSegments(OBJECTS, T0_MS, T1_MS);

    expect(result1.map((s) => s.noradId)).toEqual(NORADS);
    expect(result4.map((s) => s.noradId)).toEqual(NORADS);
  });

  it('is deterministic across different pool sizes — bit-identical segments', async () => {
    const pool1 = createPropagationPool([createInProcessRunner(SATRECS)]);
    const pool4 = createPropagationPool(Array.from({ length: 4 }, () => createInProcessRunner(SATRECS)));

    const result1 = await pool1.buildSegments(OBJECTS, T0_MS, T1_MS);
    const result4 = await pool4.buildSegments(OBJECTS, T0_MS, T1_MS);

    expect(result4).toEqual(result1);
  });

  it('builds every other object when one cannot be propagated — one failure must not freeze the catalogue', async () => {
    // Seen live 2026-10-03: one object SGP4 could not propagate at a jumped-to
    // time failed the whole rebuild, and all 32,407 objects kept stale positions.
    const broken = { ...omm('909999'), ECCENTRICITY: 0.999999 }; // deliberately invalid
    const objects = [...OBJECTS, objectMeta('909999', broken)];
    const satrecs = new Map([...SATRECS, ['909999', satrecFromOmm(broken)]]);
    const pool = createPropagationPool([createInProcessRunner(satrecs), createInProcessRunner(satrecs)]);

    const result = await pool.buildSegments(objects, T0_MS, T1_MS);

    expect(result.map((s) => s.noradId)).toEqual(NORADS); // the broken one is simply absent
  });

  it('throws if constructed with zero runners', () => {
    expect(() => createPropagationPool([])).toThrow();
  });
});
