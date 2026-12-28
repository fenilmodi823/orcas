// Runs inside a dedicated Web Worker (see createBrowserPropagationPool
// in worker-pool.ts). The frontend tsconfig targets DOM rather than WebWorker,
// so postMessage is invoked through a narrow Worker cast.
import { satrecFromOmm } from '@orcas/physics';
import {
  buildPackedSegments,
  buildSegmentsSkippingFailures,
  type IndexedSatrecItem,
} from './segment-builder.js';
import type { SegmentRequest, WorkerRequest } from './worker-pool.js';

interface TransferWorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

const workerScope = self as unknown as TransferWorkerScope;
let cachedItems: IndexedSatrecItem[] = [];

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if ('type' in data) {
    if (data.type === 'init') {
      const next: IndexedSatrecItem[] = [];
      const skipped: string[] = [];
      for (let i = 0; i < data.items.length; i++) {
        const item = data.items[i];
        try {
          next.push({ index: item.index, noradId: item.norad, satrec: satrecFromOmm(item.record) });
        } catch {
          skipped.push(item.norad);
        }
      }
      if (skipped.length > 0) {
        console.warn(`Propagation worker init skipped ${skipped.length} malformed record(s): ${skipped.join(', ')}`);
      }
      cachedItems = next;
      workerScope.postMessage({ type: 'init-ack' });
      return;
    }

    if (data.type === 'build') {
      const batch = buildPackedSegments(cachedItems, new Date(data.t0Ms), new Date(data.t1Ms));
      workerScope.postMessage(
        { type: 'packed', indices: batch.indices, values: batch.values },
        [batch.indices.buffer, batch.values.buffer],
      );
      return;
    }
  }

  const { objects, t0Ms, t1Ms } = data as SegmentRequest;
  const items = objects.map((object) => ({ satrec: satrecFromOmm(object.record), noradId: object.norad }));
  const segments = buildSegmentsSkippingFailures(items, new Date(t0Ms), new Date(t1Ms));
  workerScope.postMessage(segments);
};
