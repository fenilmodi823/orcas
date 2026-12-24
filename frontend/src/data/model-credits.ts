import type { ModelManifest, ModelRow } from './model-manifest.js';

/** Shown on every unmodelled Earth orbiter and spacecraft panel (Rules.md §7 / Lever B). */
export const NO_MODEL_LABEL = 'Schematic 3D class shape — actual appearance not available';

/** One-line model note under the panel identity block. */
export function modelAppearanceNote(row: ModelRow | null): string {
  return row
    ? `3D model: ${row.credit}${row.sisterNote ? ` (${row.sisterNote})` : ''}. Orientation is approximate.`
    : NO_MODEL_LABEL;
}

function modelLabel(row: ModelRow): string {
  if (row.key.kind === 'spacecraft') return row.key.id;
  return row.file.replace(/^\/models\/|\.glb$/g, '');
}

/**
 * Credit strings for `CreditLine`'s Sources list, grouped by unique (credit, licence)
 * so every shipped model's credit and licence appear word for word without duplicate keys.
 */
export function modelCreditSources(manifest: ModelManifest | null): string[] {
  if (!manifest || manifest.models.length === 0) return [];
  const groups = new Map<string, { credit: string; licence: string; labels: string[] }>();
  for (const row of manifest.models) {
    const key = `${row.credit}\0${row.licence}`;
    const existing = groups.get(key);
    const label = modelLabel(row);
    if (existing) {
      if (!existing.labels.includes(label)) existing.labels.push(label);
    } else {
      groups.set(key, { credit: row.credit, licence: row.licence, labels: [label] });
    }
  }
  const out: string[] = [];
  for (const { credit, licence, labels } of groups.values()) {
    const prefix = labels.length === 1 ? `3D model (${labels[0]})` : `3D models (${labels.join(', ')})`;
    out.push(`${prefix}: ${credit}. ${licence}`);
  }
  return out;
}
