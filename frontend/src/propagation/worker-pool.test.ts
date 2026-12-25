import { describe, expect, it, afterEach } from 'vitest';
import { satrecFromOmm } from '@orcas/physics';
import type { OmmRecord } from '@orcas/physics';
import { createPropagationPool, createInProcessRunner, createBrowserPropagationPool } from './worker-pool.js';
import { buildPackedSegments, type IndexedSatrecItem } from './segment-builder.js';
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

describe('createBrowserPropagationPool packed protocol', () => {
  const originalWorker = globalThis.Worker;

  afterEach(() => {
    globalThis.Worker = originalWorker;
  });

  function installFakeWorker(
    options: {
      failFirstInit?: boolean;
      delayInitAckWorkerIndex?: number;
      throwOnPostMessageCall?: number;
      messageErrorOnBuildCall?: number;
    } = {},
  ) {
    const messagesByWorker: unknown[][] = [];
    const activeListenerCounts: number[] = [];
    const maxListenerCounts: number[] = [];
    const workerCount = { value: 0 };
    let failedOnce = false;
    let postCall = 0;
    let buildCall = 0;

    class FakeWorker {
      private cached: IndexedSatrecItem[] = [];
      private listeners = new Map<string, Set<(event: unknown) => void>>();
      private readonly log: unknown[] = [];
      private readonly workerIndex: number;

      constructor() {
        this.workerIndex = workerCount.value++;
        messagesByWorker.push(this.log);
        activeListenerCounts.push(0);
        maxListenerCounts.push(0);
      }

      private updateListenerCount() {
        let total = 0;
        for (const set of this.listeners.values()) total += set.size;
        activeListenerCounts[this.workerIndex] = total;
        if (total > maxListenerCounts[this.workerIndex]) {
          maxListenerCounts[this.workerIndex] = total;
        }
      }

      addEventListener(type: string, handler: (event: unknown) => void) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type)!.add(handler);
        this.updateListenerCount();
      }

      removeEventListener(type: string, handler: (event: unknown) => void) {
        this.listeners.get(type)?.delete(handler);
        this.updateListenerCount();
      }

      postMessage(msg: { type?: string; items?: { index: number; norad: string; record: OmmRecord }[]; t0Ms?: number; t1Ms?: number }) {
        postCall++;
        if (options.throwOnPostMessageCall === postCall) {
          throw new Error('sync postMessage failure');
        }
        this.log.push(msg);
        if (msg.type === 'init') {
          const respond = () => {
            if (options.failFirstInit && !failedOnce) {
              failedOnce = true;
              this.emit('error', { message: 'boom' });
              return;
            }
            this.cached = (msg.items ?? []).map((item) => ({
              index: item.index,
              noradId: item.norad,
              satrec: satrecFromOmm(item.record),
            }));
            this.emit('message', { data: { type: 'init-ack' } });
          };
          if (options.delayInitAckWorkerIndex === this.workerIndex) {
            setTimeout(respond, 15);
          } else {
            queueMicrotask(respond);
          }
        } else if (msg.type === 'build') {
          buildCall++;
          const currentBuild = buildCall;
          queueMicrotask(() => {
            if (options.messageErrorOnBuildCall === currentBuild) {
              this.emit('messageerror', {});
              return;
            }
            const batch = buildPackedSegments(this.cached, new Date(msg.t0Ms!), new Date(msg.t1Ms!));
            this.emit('message', { data: { type: 'packed', indices: batch.indices, values: batch.values } });
          });
        }
      }

      terminate() {}

      private emit(type: string, event: unknown) {
        for (const handler of [...(this.listeners.get(type) ?? [])]) handler(event);
      }
    }

    globalThis.Worker = FakeWorker as unknown as typeof Worker;
    return { messagesByWorker, activeListenerCounts, maxListenerCounts };
  }

  it('initializes workers once per catalogue reference and sends only build messages afterwards', async () => {
    const { messagesByWorker } = installFakeWorker();
    const pool = createBrowserPropagationPool(2);

    const batches1 = await pool.buildPacked!(OBJECTS, T0_MS, T1_MS);
    const batches2 = await pool.buildPacked!(OBJECTS, T1_MS, T1_MS + 30_000);

    expect(batches1).toHaveLength(2);
    expect(batches2).toHaveLength(2);
    expect(messagesByWorker[0].map((m) => (m as { type: string }).type)).toEqual(['init', 'build', 'build']);
    expect(messagesByWorker[1].map((m) => (m as { type: string }).type)).toEqual(['init', 'build', 'build']);

    const init0 = messagesByWorker[0][0] as { items: { index: number }[] };
    const init1 = messagesByWorker[1][0] as { items: { index: number }[] };
    expect(init0.items.map((x) => x.index)).toEqual([0, 2, 4, 6, 8]);
    expect(init1.items.map((x) => x.index)).toEqual([1, 3, 5, 7, 9]);

    const newObjects = [...OBJECTS];
    await pool.buildPacked!(newObjects, T0_MS, T1_MS);
    expect(messagesByWorker[0].map((m) => (m as { type: string }).type)).toEqual(['init', 'build', 'build', 'init', 'build']);
    pool.terminate();
  });

  it('unpacks buildSegments in original object order via buildPacked', async () => {
    installFakeWorker();
    const browserPool = createBrowserPropagationPool(2);
    const refPool = createPropagationPool([createInProcessRunner(SATRECS)]);

    const unpacked = await browserPool.buildSegments(OBJECTS, T0_MS, T1_MS);
    const expected = await refPool.buildSegments(OBJECTS, T0_MS, T1_MS);
    expect(unpacked).toEqual(expected);
    browserPool.terminate();
  });

  it('retries init after a failed initialization', async () => {
    const { messagesByWorker } = installFakeWorker({ failFirstInit: true });
    const pool = createBrowserPropagationPool(2);

    await expect(pool.buildPacked!(OBJECTS, T0_MS, T1_MS)).rejects.toThrow(/boom/);
    const batches = await pool.buildPacked!(OBJECTS, T0_MS, T1_MS);
    expect(batches).toHaveLength(2);
    expect((messagesByWorker[0][1] as { type: string }).type).toBe('init');
    pool.terminate();
  });

  it('serializes overlapping buildPacked calls without interleaving init and build', async () => {
    const { messagesByWorker, maxListenerCounts, activeListenerCounts } = installFakeWorker();
    const pool = createBrowserPropagationPool(2);
    const newObjects = [...OBJECTS];

    const [first, second] = await Promise.all([
      pool.buildPacked!(OBJECTS, T0_MS, T1_MS),
      pool.buildPacked!(newObjects, T0_MS + 1_000, T1_MS + 1_000),
    ]);

    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    expect(messagesByWorker[0].map((m) => (m as { type: string }).type)).toEqual(['init', 'build', 'init', 'build']);
    expect(messagesByWorker[1].map((m) => (m as { type: string }).type)).toEqual(['init', 'build', 'init', 'build']);
    expect(maxListenerCounts).toEqual([3, 3]);
    expect(activeListenerCounts).toEqual([0, 0]);
    pool.terminate();
  });

  it('waits for sibling workers to settle and cleans listeners on partial init failure', async () => {
    const { activeListenerCounts } = installFakeWorker({ failFirstInit: true, delayInitAckWorkerIndex: 1 });
    const pool = createBrowserPropagationPool(2);

    await expect(pool.buildPacked!(OBJECTS, T0_MS, T1_MS)).rejects.toThrow(/boom/);
    expect(activeListenerCounts).toEqual([0, 0]);

    const batches = await pool.buildPacked!(OBJECTS, T0_MS, T1_MS);
    expect(batches).toHaveLength(2);
    expect(activeListenerCounts).toEqual([0, 0]);
    pool.terminate();
  });

  it('cleans up listeners when postMessage throws synchronously and keeps the pool usable', async () => {
    const { activeListenerCounts } = installFakeWorker({ throwOnPostMessageCall: 1 });
    const pool = createBrowserPropagationPool(2);

    await expect(pool.buildPacked!(OBJECTS, T0_MS, T1_MS)).rejects.toThrow(/sync postMessage failure/);
    expect(activeListenerCounts).toEqual([0, 0]);

    const batches = await pool.buildPacked!(OBJECTS, T0_MS, T1_MS);
    expect(batches).toHaveLength(2);
    expect(activeListenerCounts).toEqual([0, 0]);
    pool.terminate();
  });

  it('rejects and cleans up listeners on worker messageerror and keeps the pool usable', async () => {
    const { activeListenerCounts } = installFakeWorker({ messageErrorOnBuildCall: 1 });
    const pool = createBrowserPropagationPool(2);

    await expect(pool.buildPacked!(OBJECTS, T0_MS, T1_MS)).rejects.toThrow(/deserialization failed/);
    expect(activeListenerCounts).toEqual([0, 0]);

    const batches = await pool.buildPacked!(OBJECTS, T0_MS, T1_MS);
    expect(batches).toHaveLength(2);
    expect(activeListenerCounts).toEqual([0, 0]);
    pool.terminate();
  });
});
