import { COVERAGE_FORWARD_LEO_MS } from '../simulation/coverage.js';
import { buildSnapshot } from './catalog-snapshot.js';
import type { CatalogSnapshot } from './catalog-types.js';

export type CatalogWorkerRequest =
  | {
      readonly id: number;
      readonly kind: 'static-load';
      readonly url: string;
      readonly fetchedAtMs: number;
    }
  | {
      readonly id: number;
      readonly kind: 'validate';
      readonly records: readonly unknown[];
      readonly nowMs: number;
      readonly fetchedAtMs: number;
    };

export type CatalogWorkerResponse =
  | {
      readonly id: number;
      readonly ok: true;
      readonly snapshot: CatalogSnapshot;
      readonly dataAsOfMs: number | null;
    }
  | {
      readonly id: number;
      readonly ok: false;
      readonly error: string;
    };

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function fetchStaticBody(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let text: string;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Response(bytes).body;
    if (!stream) throw new Error(`${url}: empty body`);
    text = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).text();
  } else {
    text = new TextDecoder().decode(bytes);
  }
  const body: unknown = JSON.parse(text);
  if (!isJsonObject(body)) throw new Error(`${url} is not a JSON object`);
  return body;
}

self.onmessage = async (event: MessageEvent<CatalogWorkerRequest>) => {
  const req = event.data;
  const post = (msg: CatalogWorkerResponse) => (self as unknown as Worker).postMessage(msg);
  try {
    if (req.kind === 'static-load') {
      const body = await fetchStaticBody(req.url);
      const dataAsOfMs = typeof body.data_as_of === 'string' ? Date.parse(body.data_as_of) : Number.NaN;
      if (!Array.isArray(body.records) || !Number.isFinite(dataAsOfMs)) {
        throw new Error('the published catalogue did not match the expected shape');
      }
      const validateMs = Math.min(req.fetchedAtMs, dataAsOfMs + COVERAGE_FORWARD_LEO_MS);
      const snapshot = buildSnapshot(body.records, validateMs, req.fetchedAtMs);
      post({ id: req.id, ok: true, snapshot, dataAsOfMs });
      return;
    }
    const snapshot = buildSnapshot(req.records, req.nowMs, req.fetchedAtMs);
    post({ id: req.id, ok: true, snapshot, dataAsOfMs: null });
  } catch (err) {
    post({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
