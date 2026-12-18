import type { HorizonsEphemeris, HorizonsSegment } from '../data/horizons-ephemeris.js';
import { segmentStateInto } from '../data/horizons-index.js';
import { flownBoundary, sheetDateEndUtcMs, tdbLabelEtS, type HorizonsManifest, type HorizonsObjectFacts } from '../data/horizons-manifest.js';
import { utcMsFromEtSeconds } from '../data/planet-ephemeris.js';
import { CENTRE_BODY } from '../renderer/solar/spacecraft.js';
import { closestApproach } from './closest-approach.js';

export type EventKind = 'data-begins' | 'closest-approach' | 'flown-ends' | 'last-contact';

export interface SpacecraftEvent {
  readonly kind: EventKind;
  readonly utcMs: number;
  readonly title: string;
  readonly valueKm?: number;
  readonly source: string;
  readonly roughAccuracy?: string;
}

const SUN = 0;
const FLOATS_PER_KEYFRAME = 6;
/** Adjacent segments share a keyframe to JDTDB float64 rounding (<= 60 us measured, horizons-index.ts). */
const TOUCH_S = 1e-3;
const STATE_OUT = new Float64Array(6);
const MONTHS: Readonly<Record<string, number>> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const PATCHED_CONIC_RE =
  /#1\)\s*(\d{4})-([A-Za-z]{3})-(\d{1,2})\s+to\s+(\d{4})-([A-Za-z]{3})-(\d{1,2}):.*patched conic.*rough accuracy/i;

function parseMonthDate(year: string, mon: string, day: string, endOfDay: boolean): number | null {
  const m = MONTHS[mon.toLowerCase()];
  if (m === undefined) return null;
  return Date.UTC(Number(year), m, Number(day) + (endOfDay ? 1 : 0));
}

function roughAccuracyFor(facts: HorizonsObjectFacts | undefined, utcMs: number): string | undefined {
  if (!facts) return undefined;
  for (const note of facts.notes) {
    const m = PATCHED_CONIC_RE.exec(note);
    if (!m) continue;
    const startMs = parseMonthDate(m[1]!, m[2]!, m[3]!, false);
    const endMs = parseMonthDate(m[4]!, m[5]!, m[6]!, true);
    if (startMs !== null && endMs !== null && utcMs >= startMs && utcMs <= endMs) {
      return note;
    }
  }
  return undefined;
}

function centrePhrase(centre: number): string {
  const label = CENTRE_BODY[centre]?.label ?? `NAIF ${centre}`;
  if (label.endsWith(' (barycentre)')) return `the ${label.replace(' (barycentre)', '')} system barycentre`;
  if (label === 'Earth' || label === 'Moon') return `the ${label}`;
  return label;
}

function exportSource(m: HorizonsManifest): string {
  return `Computed from JPL Horizons, exported ${m.exportedDate}`;
}

/** Events that need only the manifest, in time order. */
export function manifestEvents(m: HorizonsManifest, naifId: number): SpacecraftEvent[] {
  const series = m.series.filter((s) => s.target === naifId).sort((a, b) => a.start.localeCompare(b.start));
  const out: SpacecraftEvent[] = [];
  const src = exportSource(m);
  if (series[0]) out.push({ kind: 'data-begins', utcMs: utcMsFromEtSeconds(tdbLabelEtS(series[0].start)), title: 'Data begins', source: src });
  const boundary = flownBoundary(m, naifId);
  if (boundary.kind === 'fit') {
    out.push({ kind: 'flown-ends', utcMs: boundary.utcMs, title: 'Flown data ends, prediction begins', source: boundary.quote ?? src });
  }
  const facts = m.objects.get(naifId);
  if (facts?.lastContact) {
    out.push({ kind: 'last-contact', utcMs: sheetDateEndUtcMs(facts.lastContact), title: 'Last contact', source: facts.lastContactQuote ?? src });
  }
  return out.sort((a, b) => a.utcMs - b.utcMs);
}

function segmentEndEtS(s: HorizonsSegment): number {
  return s.firstEtS + (s.states.length / FLOATS_PER_KEYFRAME - 1) * s.stepS;
}

interface StretchIndex {
  readonly segments: readonly HorizonsSegment[];
  readonly starts: Float64Array;
  readonly ends: Float64Array;
  readonly maxEnds: Float64Array;
  readonly priority: Int32Array;
}

/**
 * Index matching segments by start time while keeping the file's finest-step-first
 * priority and `maxEnds` early-out (mirroring `horizons-index.ts`), plus `TOUCH_S`
 * tolerance so microsecond JDTDB rounding gaps between adjacent segments never drop a sample.
 */
function buildStretchIndex(matching: readonly HorizonsSegment[]): StretchIndex {
  const order = matching.map((_, i) => i).sort((a, b) => matching[a]!.firstEtS - matching[b]!.firstEtS);
  const segments = order.map((i) => matching[i]!);
  const starts = new Float64Array(segments.length);
  const ends = new Float64Array(segments.length);
  const maxEnds = new Float64Array(segments.length);
  let latest = -Infinity;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const end = segmentEndEtS(seg);
    starts[i] = seg.firstEtS;
    ends[i] = end;
    latest = Math.max(latest, end);
    maxEnds[i] = latest;
  }
  return { segments, starts, ends, maxEnds, priority: Int32Array.from(order) };
}

function findBestSegment(
  idx: StretchIndex,
  etS: number,
  forwardOnly = false,
): { seg: HorizonsSegment; end: number; at: number } | null {
  let lo = 0;
  let hi = idx.starts.length - 1;
  let at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (idx.starts[mid]! <= etS + TOUCH_S) { at = mid; lo = mid + 1; } else { hi = mid - 1; }
  }
  const minEnd = forwardOnly ? etS + TOUCH_S : etS - TOUCH_S;
  let best: HorizonsSegment | null = null;
  let bestEnd = 0;
  let bestPriority = Infinity;
  for (let i = at; i >= 0 && idx.maxEnds[i]! >= minEnd; i--) {
    const p = idx.priority[i]!;
    if (p >= bestPriority) continue;
    const end = idx.ends[i]!;
    const reaches = forwardOnly ? end > etS + TOUCH_S : end >= etS - TOUCH_S;
    if (etS >= idx.starts[i]! - TOUCH_S && reaches) {
      best = idx.segments[i]!;
      bestEnd = end;
      bestPriority = p;
    }
  }
  return best ? { seg: best, end: bestEnd, at } : null;
}

function distanceFromIndex(idx: StretchIndex, etS: number): number | null {
  const hit = findBestSegment(idx, etS);
  if (!hit) return null;
  const clampedEt = Math.min(Math.max(etS, hit.seg.firstEtS), hit.end);
  segmentStateInto(hit.seg, clampedEt, STATE_OUT);
  return Math.hypot(STATE_OUT[0]!, STATE_OUT[1]!, STATE_OUT[2]!);
}

/** Step by the active segment's own `stepS`, stopping at any finer segment starting ahead so no periapsis is skipped. */
function stepFromIndex(idx: StretchIndex, etS: number, endEtS: number): number {
  const hit = findBestSegment(idx, etS, true);
  const len = idx.starts.length;
  let nextIdx = hit ? hit.at + 1 : 0;
  while (nextIdx < len && idx.starts[nextIdx]! <= etS + TOUCH_S) nextIdx++;
  if (!hit) {
    return nextIdx < len ? Math.min(idx.starts[nextIdx]!, endEtS) - etS : endEtS - etS;
  }
  const nextKf = Math.floor((etS - hit.seg.firstEtS + TOUCH_S) / hit.seg.stepS) + 1;
  let nextEt = hit.seg.firstEtS + nextKf * hit.seg.stepS;
  for (let k = nextIdx; k < len && idx.starts[k]! < nextEt; k++) {
    if (idx.segments[k]!.stepS < hit.seg.stepS) {
      nextEt = idx.starts[k]!;
      break;
    }
  }
  return Math.max(nextEt - etS, TOUCH_S);
}

const approachCache = new WeakMap<HorizonsEphemeris, WeakMap<HorizonsManifest, Map<number, SpacecraftEvent[]>>>();

/** Closest approaches for every non-Sun stretch, in time order. Cached per (ephemeris, manifest, NAIF id). */
export function approachEvents(m: HorizonsManifest, eph: HorizonsEphemeris, naifId: number): SpacecraftEvent[] {
  let byManifest = approachCache.get(eph);
  if (!byManifest) { byManifest = new WeakMap(); approachCache.set(eph, byManifest); }
  let byTarget = byManifest.get(m);
  if (!byTarget) { byTarget = new Map(); byManifest.set(m, byTarget); }
  const cached = byTarget.get(naifId);
  if (cached) return cached;

  const allSegs = eph.segments.get(naifId) ?? [];
  const facts = m.objects.get(naifId);
  const src = exportSource(m);
  const out: SpacecraftEvent[] = [];

  for (const s of m.series) {
    if (s.target !== naifId || s.centre === SUN) continue;
    const startEtS = tdbLabelEtS(s.start);
    const endEtS = tdbLabelEtS(s.stop);
    // Require interior overlap (> TOUCH_S) so a touching launch stretch's finer step never leaks into the next series.
    const matching = allSegs.filter(
      (seg) => seg.centre === s.centre && seg.firstEtS <= endEtS - TOUCH_S && segmentEndEtS(seg) >= startEtS + TOUCH_S,
    );
    if (matching.length === 0) continue;

    const index = buildStretchIndex(matching);
    const jumps = s.jumps.map(([a, b]): readonly [number, number] => [tdbLabelEtS(a), tdbLabelEtS(b)]);
    const hit = closestApproach(
      (et) => distanceFromIndex(index, et),
      startEtS,
      endEtS,
      (et) => stepFromIndex(index, et, endEtS),
      jumps,
    );
    if (!hit) continue;

    const utcMs = utcMsFromEtSeconds(hit.etS);
    const roughAccuracy = roughAccuracyFor(facts, utcMs);
    out.push({
      kind: 'closest-approach',
      utcMs,
      title: `Closest approach to ${centrePhrase(s.centre)}`,
      valueKm: hit.distanceKm,
      source: src,
      ...(roughAccuracy ? { roughAccuracy } : {}),
    });
  }

  out.sort((a, b) => a.utcMs - b.utcMs);
  byTarget.set(naifId, out);
  return out;
}
