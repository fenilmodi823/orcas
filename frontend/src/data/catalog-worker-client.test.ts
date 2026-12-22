import { describe, expect, it } from 'vitest';
import { buildSnapshotAsync, canUseCatalogWorker } from './catalog-worker-client.js';

describe('catalog-worker-client', () => {
  it('falls back cleanly to main-thread buildSnapshot when Worker is unavailable (jsdom)', async () => {
    expect(canUseCatalogWorker()).toBe(false);
    const snapshot = await buildSnapshotAsync(
      [
        {
          OBJECT_NAME: 'WORKER-TEST-SAT',
          OBJECT_ID: '2026-001A',
          EPOCH: new Date().toISOString(),
          MEAN_MOTION: 15.5,
          ECCENTRICITY: 0.0001,
          INCLINATION: 51.6,
          RA_OF_ASC_NODE: 0,
          ARG_OF_PERICENTER: 0,
          MEAN_ANOMALY: 0,
          EPHEMERIS_TYPE: 0,
          CLASSIFICATION_TYPE: 'U',
          NORAD_CAT_ID: '91001',
          ELEMENT_SET_NO: 999,
          REV_AT_EPOCH: 1,
          BSTAR: 0,
          MEAN_MOTION_DOT: 0,
          MEAN_MOTION_DDOT: 0,
        },
      ],
      Date.now(),
    );
    expect(snapshot.objects).toHaveLength(1);
    expect(snapshot.objects[0]?.norad).toBe('91001');
  });
});
