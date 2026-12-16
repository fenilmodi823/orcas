import { useEffect, useState } from 'react';
import { validateManifest, type ModelManifest } from './model-manifest.js';

let cached: ModelManifest | null = null;
let inflight: Promise<ModelManifest | null> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const fn of listeners) fn();
}

export function getModelManifest(): ModelManifest | null {
  return cached;
}

export function loadModelManifest(): Promise<ModelManifest | null> {
  if (cached) return Promise.resolve(cached);
  if (inflight) return inflight;
  if (typeof fetch !== 'function') return Promise.resolve(null);
  inflight = fetch('/models/manifest.json')
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as ModelManifest;
      if (validateManifest(data).length > 0) return null;
      cached = data;
      notify();
      return cached;
    })
    .catch(() => null);
  return inflight;
}

export function useModelManifest(): ModelManifest | null {
  const [manifest, setManifest] = useState<ModelManifest | null>(cached);
  useEffect(() => {
    const update = () => setManifest(cached);
    listeners.add(update);
    if (cached) update();
    else void loadModelManifest();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return manifest;
}

export function resetModelManifestForTest(next: ModelManifest | null = null): void {
  cached = next;
  inflight = null;
  notify();
}
