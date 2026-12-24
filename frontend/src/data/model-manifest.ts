export type ModelKey =
  | { readonly kind: 'norad'; readonly norad: string }
  | { readonly kind: 'spacecraft'; readonly id: string };

export type PoseAxis = readonly [number, number, number];
export type PoseTarget = 'earth' | 'sun';

export interface ModelRow {
  readonly key: ModelKey;
  readonly file: string;
  readonly sourceUrl: string;
  readonly licence: string;
  readonly credit: string;
  readonly sisterNote?: string;
  readonly logo: 'none found' | 'removed';
  readonly realSizeM: number;
  readonly realSizeCitation: string;
  readonly nativeLongestM: number;
  readonly poseAxis: PoseAxis;
  /** What `poseAxis` points at for spacecraft (default: `'earth'`; `'sun'` for Sun-shielded probes like Parker Solar Probe). */
  readonly poseTarget?: PoseTarget;
  readonly trianglesBefore: number;
  readonly trianglesAfter: number;
  readonly drawCalls: number;
  readonly bytesBefore: number;
  readonly bytesAfter: number;
}

export interface ModelManifest {
  readonly version: 1;
  readonly models: readonly ModelRow[];
}

export const MODEL_BUDGET = {
  triangles: 200_000,
  drawCalls: 40,
  bytesEach: 3_000_000,
  bytesTotal: 20_000_000,
} as const;

export function modelKeyId(key: ModelKey): string {
  return key.kind === 'norad' ? `norad ${key.norad}` : `spacecraft ${key.id}`;
}

/** Every problem found, as text; empty means valid. */
export function validateManifest(m: ModelManifest): string[] {
  const issues: string[] = [];
  if (m.version !== 1) issues.push(`version ${String(m.version)} !== 1`);
  const seen = new Set<string>();
  const seenFiles = new Set<string>();
  let totalBytes = 0;

  for (const r of m.models) {
    const label = modelKeyId(r.key);
    if (seen.has(label)) issues.push(`${label}: duplicate key`);
    seen.add(label);

    for (const field of ['file', 'sourceUrl', 'licence', 'credit', 'realSizeCitation'] as const) {
      if (!r[field] || !r[field].trim()) issues.push(`${label}: empty ${field}`);
    }
    if (r.logo !== 'none found' && r.logo !== 'removed') {
      issues.push(`${label}: invalid logo "${String(r.logo)}"`);
    }
    if (!(r.realSizeM > 0) || !Number.isFinite(r.realSizeM)) {
      issues.push(`${label}: realSizeM ${r.realSizeM} must be positive`);
    }
    if (!(r.nativeLongestM > 0) || !Number.isFinite(r.nativeLongestM)) {
      issues.push(`${label}: nativeLongestM ${r.nativeLongestM} must be positive`);
    }
    const [ax, ay, az] = r.poseAxis;
    const mag = Math.hypot(ax, ay, az);
    if (!Number.isFinite(mag) || Math.abs(mag - 1) > 1e-6) {
      issues.push(`${label}: poseAxis length ${mag} is not unit`);
    }
    if (r.poseTarget !== undefined && r.poseTarget !== 'earth' && r.poseTarget !== 'sun') {
      issues.push(`${label}: invalid poseTarget "${String(r.poseTarget)}"`);
    }
    if (!Number.isFinite(r.trianglesAfter) || r.trianglesAfter < 0 || r.trianglesAfter > MODEL_BUDGET.triangles) {
      issues.push(`${label}: trianglesAfter ${r.trianglesAfter} out of range 0..${MODEL_BUDGET.triangles}`);
    }
    if (!Number.isFinite(r.drawCalls) || r.drawCalls < 0 || r.drawCalls > MODEL_BUDGET.drawCalls) {
      issues.push(`${label}: drawCalls ${r.drawCalls} out of range 0..${MODEL_BUDGET.drawCalls}`);
    }
    if (!Number.isFinite(r.bytesAfter) || r.bytesAfter < 0 || r.bytesAfter > MODEL_BUDGET.bytesEach) {
      issues.push(`${label}: bytesAfter ${r.bytesAfter} out of range 0..${MODEL_BUDGET.bytesEach}`);
    }
    if (!seenFiles.has(r.file)) {
      seenFiles.add(r.file);
      totalBytes += r.bytesAfter;
    }
  }

  if (totalBytes > MODEL_BUDGET.bytesTotal) {
    issues.push(`total bytesAfter ${totalBytes} > ${MODEL_BUDGET.bytesTotal}`);
  }
  return issues;
}
