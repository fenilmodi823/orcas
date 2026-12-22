import { buildSnapshot } from './catalog-snapshot.js';
import type { CatalogSnapshot } from './catalog-types.js';
import type { CatalogWorkerRequest, CatalogWorkerResponse } from './catalog-ingest.worker.js';

let nextRequestId = 1;

/**
 * True when running in a browser environment that supports module Web Workers.
 * Returns false in jsdom / Vitest unless explicitly mocked, so tests stay deterministic.
 */
export function canUseCatalogWorker(): boolean {
  return typeof Worker !== 'undefined';
}

function runWorkerOnce(req: CatalogWorkerRequest): Promise<{ snapshot: CatalogSnapshot; dataAsOfMs: number | null }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./catalog-ingest.worker.ts', import.meta.url), { type: 'module' });
    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };
    worker.onmessage = (event: MessageEvent<CatalogWorkerResponse>) => {
      const res = event.data;
      if (res.id !== req.id) return;
      cleanup();
      if (res.ok) resolve({ snapshot: res.snapshot, dataAsOfMs: res.dataAsOfMs });
      else reject(new Error(res.error));
    };
    worker.onerror = (event: ErrorEvent) => {
      cleanup();
      reject(new Error(event.message || 'catalog ingest worker failed'));
    };
    worker.postMessage(req);
  });
}

/**
 * Fetch, gunzip, JSON-parse, and SGP4-validate `/data/catalog.json.gz` off the
 * main thread. Terminates the one-shot worker afterward so its temporary parsed
 * JSON heap (~18 MB) is immediately released back to the OS.
 */
export async function loadPublishedSnapshotInWorker(
  fetchedAtMs: number = Date.now(),
  url = '/data/catalog.json.gz',
): Promise<{ snapshot: CatalogSnapshot; dataAsOfMs: number }> {
  const { snapshot, dataAsOfMs } = await runWorkerOnce({
    id: nextRequestId++,
    kind: 'static-load',
    url,
    fetchedAtMs,
  });
  if (dataAsOfMs === null || !Number.isFinite(dataAsOfMs)) {
    throw new Error('published catalogue worker did not return a valid data_as_of timestamp');
  }
  return { snapshot, dataAsOfMs };
}

/**
 * Validate raw OMM records into a CatalogSnapshot, using a one-shot Web Worker
 * when available and falling back seamlessly to main-thread `buildSnapshot`.
 */
export async function buildSnapshotAsync(
  records: readonly unknown[],
  nowMs: number = Date.now(),
  fetchedAtMs: number = nowMs,
): Promise<CatalogSnapshot> {
  if (!canUseCatalogWorker() || records.length < 250) {
    return buildSnapshot(records, nowMs, fetchedAtMs);
  }
  try {
    const { snapshot } = await runWorkerOnce({
      id: nextRequestId++,
      kind: 'validate',
      records,
      nowMs,
      fetchedAtMs,
    });
    return snapshot;
  } catch {
    return buildSnapshot(records, nowMs, fetchedAtMs);
  }
}
