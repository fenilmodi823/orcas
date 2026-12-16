import type { ObjectMeta } from './catalog-types.js';
import { ALIASES } from './aliases.js';
import { fuzzyMatch } from '../ui/fuzzy-match.js';

export interface SearchEntry {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  /** Lower-cased exact keys: NORAD ID, designator, aliases. */
  readonly keys: readonly string[];
}

export function buildSearchIndex(
  objects: readonly Pick<ObjectMeta, 'norad' | 'name' | 'objectId'>[],
  bodies: readonly { id: string; name: string; detail: string }[],
): SearchEntry[] {
  const entry = (id: string, name: string, detail: string, extra: readonly string[]): SearchEntry => ({
    id,
    name,
    detail,
    keys: [id, ...extra, ...(ALIASES.get(id) ?? [])].map((k) => k.toLowerCase()),
  });
  return [
    ...bodies.map((b) => entry(b.id, b.name, b.detail, [])),
    ...objects.map((o) => entry(o.norad, o.name, `NORAD ${o.norad}, ${o.objectId}`, [o.objectId])),
  ];
}

/** Ranks: an exact key 0, a key prefix 1, then the fuzzy name score. Returns the first `limit` and the total. */
export function searchIndex(
  index: readonly SearchEntry[],
  query: string,
  limit = 50,
): { results: SearchEntry[]; total: number } {
  const q = query.trim().toLowerCase();
  if (!q) return { results: [], total: 0 };
  const scored: { e: SearchEntry; rank: number; score: number; key: string }[] = [];
  for (const e of index) {
    if (e.keys.includes(q)) {
      scored.push({ e, rank: 0, score: 0, key: q });
      continue;
    }
    let bestPrefix: string | null = null;
    for (const k of e.keys) {
      if (!k.startsWith(q)) continue;
      if (bestPrefix === null || k.length < bestPrefix.length || (k.length === bestPrefix.length && k < bestPrefix)) {
        bestPrefix = k;
      }
    }
    if (bestPrefix !== null) {
      scored.push({ e, rank: 1, score: bestPrefix.length, key: bestPrefix });
      continue;
    }
    const m = fuzzyMatch(q, e.name);
    if (m.matched) scored.push({ e, rank: 2, score: -m.score, key: '' });
  }
  scored.sort(
    (a, b) => a.rank - b.rank || a.score - b.score || a.key.localeCompare(b.key) || a.e.name.localeCompare(b.e.name),
  );
  return { results: scored.slice(0, limit).map((s) => s.e), total: scored.length };
}
