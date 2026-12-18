import { useEffect, useState } from 'react';
import { validateManifest, type ModelManifest } from './model-manifest.js';

let cached: ModelManifest | null = null;
let settled = false;
let inflight: Promise<ModelManifest | null> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const fn of listeners) fn();
}

export function getModelManifest(): ModelManifest | null {
  return cached;
}

export function isModelManifestSettled(): boolean {
  return settled;
}

export function loadModelManifest(): Promise<ModelManifest | null> {
  if (settled) return Promise.resolve(cached);
  if (inflight) return inflight;
  if (typeof fetch !== 'function') {
    settled = true;
    return Promise.resolve(null);
  }
  inflight = fetch('/models/manifest.json')
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ModelManifest;
      if (validateManifest(data).length > 0) return null;
      cached = data;
      return cached;
    })
    .catch(() => null)
    .finally(() => {
      settled = true;
      notify();
    });
  return inflight;
}

export function useModelManifest(): ModelManifest | null {
  const [manifest, setManifest] = useState<ModelManifest | null>(cached);
  useEffect(() => {
    const update = () => setManifest(cached);
    listeners.add(update);
    if (settled) update();
    else void loadModelManifest();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return manifest;
}

export function resetModelManifestForTest(next: ModelManifest | null = null, isSettled = true): void {
  cached = next;
  settled = isSettled;
  inflight = null;
  notify();
}
