import type { SatRec } from 'satellite.js';
import {
  buildSegmentsSkippingFailures,
  SEGMENT_STRIDE,
  type PackedSegmentBatch,
  type PropagationSegment,
} from './segment-builder.js';
import type { ObjectMeta } from '../data/catalog-types.js';

export interface SegmentRequest {
  readonly objects: readonly ObjectMeta[];
  readonly t0Ms: number;
  readonly t1Ms: number;
}

export interface WorkerInitItem {
  readonly index: number;
  readonly norad: string;
  readonly record: ObjectMeta['record'];
}

export type WorkerRequest =
  | { readonly type: 'init'; readonly items: readonly WorkerInitItem[] }
  | { readonly type: 'build'; readonly t0Ms: number; readonly t1Ms: number }
  | SegmentRequest;

export type WorkerResponse =
  | { readonly type: 'init-ack' }
  | { readonly type: 'packed'; readonly indices: Int32Array; readonly values: Float64Array };

/**
 * Executes one shard of a segment-build request. The real runner
 * (createBrowserPropagationPool) posts to a Web Worker; the in-process
 * runner (createInProcessRunner) runs synchronously in the calling
 * thread and is used both by tests and as the real implementation until
 * a browser Worker is available. jsdom has no Worker implementation, so
 * the Worker-backed runner is verified live in a real browser (M1.1
 * plan, Task 8) rather than in this test suite — the same gap M1.0 hit
 * with IndexedDB.
 */
export type SegmentRunner = (shard: SegmentRequest) => Promise<PropagationSegment[]>;

export interface PropagationPool {
  buildSegments(objects: readonly ObjectMeta[], t0Ms: number, t1Ms: number): Promise<PropagationSegment[]>;
  buildPacked?(objects: readonly ObjectMeta[], t0Ms: number, t1Ms: number): Promise<PackedSegmentBatch[]>;
  terminate(): void;
}

/**
 * Splits `objects` into `runners.length` shards (round-robin — object i
 * goes to runner i % N) and runs them in parallel, reassembling results
 * in the original object order. Splitting differently across pool sizes
 * cannot change any individual object's result, since each shard's
 * computation is a pure function of that object alone — this is what
 * makes different pool sizes produce bit-identical output.
 */
export function createPropagationPool(runners: readonly SegmentRunner[]): PropagationPool {
  if (runners.length === 0) {
    throw new Error('createPropagationPool requires at least one runner');
  }

  return {
    async buildSegments(objects, t0Ms, t1Ms) {
      const shards: ObjectMeta[][] = runners.map(() => []);
      objects.forEach((object, i) => {
        shards[i % runners.length].push(object);
      });

      const shardResults = await Promise.all(
        runners.map((runner, i) => runner({ objects: shards[i], t0Ms, t1Ms })),
      );

      const byNorad = new Map<string, PropagationSegment>();
      for (const shardResult of shardResults) {
        for (const segment of shardResult) byNorad.set(segment.noradId, segment);
      }
      // An object a runner skipped (SGP4 could not propagate it) is absent:
      // the rest of the catalogue still gets its segments.
      return objects.flatMap((object) => byNorad.get(object.norad) ?? []);
    },
    terminate() {
      // No-op here: closing real Workers happens in
      // createBrowserPropagationPool, which wraps this pool.
    },
  };
}

/** Runs shards synchronously in the calling thread via segment-builder.ts. */
export function createInProcessRunner(satrecs: ReadonlyMap<string, SatRec>): SegmentRunner {
  return async (shard) => {
    const items = shard.objects.map((object) => {
      const satrec = satrecs.get(object.norad);
      if (!satrec) throw new Error(`No SatRec provided for ${object.norad}`);
      return { satrec, noradId: object.norad };
    });
    return buildSegmentsSkippingFailures(items, new Date(shard.t0Ms), new Date(shard.t1Ms));
  };
}

/** Post one worker request and resolve with the first matching response. */
function postAndWait<T extends WorkerResponse>(
  worker: Worker,
  message: WorkerRequest,
  match: (response: WorkerResponse) => response is T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<WorkerResponse>) => {
      if (!match(event.data)) return;
      cleanup();
      resolve(event.data);
    };
    const onError = (event: ErrorEvent) => {
      cleanup();
      reject(new Error(`Propagation worker failed: ${event.message}`));
    };
    const onMessageError = () => {
      cleanup();
      reject(new Error('Propagation worker message deserialization failed'));
    };
    function cleanup() {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      worker.removeEventListener('messageerror', onMessageError);
    }
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.addEventListener('messageerror', onMessageError);
    try {
      worker.postMessage(message);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

async function allOrFirstError<T>(promises: readonly Promise<T>[]): Promise<T[]> {
  const settled = await Promise.allSettled(promises);
  const values: T[] = [];
  for (const result of settled) {
    if (result.status === 'rejected') throw result.reason;
    values.push(result.value);
  }
  return values;
}

function unpackBatches(
  batches: readonly PackedSegmentBatch[],
  objects: readonly ObjectMeta[],
  t0Ms: number,
  t1Ms: number,
): PropagationSegment[] {
  const byIndex = new Array<PropagationSegment | undefined>(objects.length);
  for (const { indices, values } of batches) {
    for (let j = 0; j < indices.length; j++) {
      const idx = indices[j];
      if (idx < 0 || idx >= objects.length) continue;
      const o = j * SEGMENT_STRIDE;
      byIndex[idx] = {
        noradId: objects[idx].norad,
        t0Ms,
        t1Ms,
        p0: { x: values[o], y: values[o + 1], z: values[o + 2] },
        v0: { x: values[o + 3], y: values[o + 4], z: values[o + 5] },
        p1: { x: values[o + 6], y: values[o + 7], z: values[o + 8] },
        v1: { x: values[o + 9], y: values[o + 10], z: values[o + 11] },
      };
    }
  }
  const out: PropagationSegment[] = [];
  for (let i = 0; i < byIndex.length; i++) {
    const segment = byIndex[i];
    if (segment) out.push(segment);
  }
  return out;
}

const isInitAck = (r: WorkerResponse): r is { readonly type: 'init-ack' } => r.type === 'init-ack';
const isPacked = (r: WorkerResponse): r is { readonly type: 'packed'; readonly indices: Int32Array; readonly values: Float64Array } =>
  r.type === 'packed';

/** The real pool: `poolSize` Web Workers caching SatRecs and returning packed Float64 batches. */
export function createBrowserPropagationPool(poolSize: number): PropagationPool {
  if (poolSize <= 0) {
    throw new Error('createBrowserPropagationPool requires poolSize >= 1');
  }
  const workers = Array.from(
    { length: poolSize },
    () => new Worker(new URL('./propagation.worker.js', import.meta.url), { type: 'module' }),
  );
  let initializedFor: readonly ObjectMeta[] | null = null;
  let queue: Promise<void> = Promise.resolve();

  function enqueue<T>(run: () => Promise<T>): Promise<T> {
    const next = queue.then(run, run);
    queue = next.then(() => undefined, () => undefined);
    return next;
  }

  async function ensureInitialized(objects: readonly ObjectMeta[]): Promise<void> {
    if (initializedFor === objects) return;
    const shards: WorkerInitItem[][] = workers.map(() => []);
    for (let i = 0; i < objects.length; i++) {
      const object = objects[i];
      shards[i % workers.length].push({ index: i, norad: object.norad, record: object.record });
    }
    await allOrFirstError(
      workers.map((worker, i) => postAndWait(worker, { type: 'init', items: shards[i] }, isInitAck)),
    );
    initializedFor = objects;
  }

  function buildPacked(objects: readonly ObjectMeta[], t0Ms: number, t1Ms: number): Promise<PackedSegmentBatch[]> {
    return enqueue(async () => {
      await ensureInitialized(objects);
      const replies = await allOrFirstError(
        workers.map((worker) => postAndWait(worker, { type: 'build', t0Ms, t1Ms }, isPacked)),
      );
      return replies.map((reply) => ({ indices: reply.indices, values: reply.values }));
    });
  }

  return {
    buildPacked,
    async buildSegments(objects, t0Ms, t1Ms) {
      const batches = await buildPacked(objects, t0Ms, t1Ms);
      return unpackBatches(batches, objects, t0Ms, t1Ms);
    },
    terminate() {
      workers.forEach((w) => w.terminate());
    },
  };
}
