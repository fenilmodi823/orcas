import { segmentStateKm, type HorizonsEphemeris, type HorizonsSegment } from '../data/horizons-ephemeris.js';
import {
  flownBoundary,
  sheetDateEndUtcMs,
  tdbLabelEtS,
  type HorizonsManifest,
  type HorizonsObjectFacts,
} from '../data/horizons-manifest.js';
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
const MAX_SAMPLES_PER_STRETCH = 20_000;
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
  const first = series[0];
  if (first) {
    out.push({
      kind: 'data-begins',
      utcMs: utcMsFromEtSeconds(tdbLabelEtS(first.start)),
      title: 'Data begins',
      source: exportSource(m),
    });
  }

  const boundary = flownBoundary(m, naifId);
  if (boundary.kind === 'fit') {
    out.push({
      kind: 'flown-ends',
      utcMs: boundary.utcMs,
      title: 'Flown data ends, prediction begins',
      source: boundary.quote ?? exportSource(m),
    });
  }

  const facts = m.objects.get(naifId);
  if (facts?.lastContact) {
    out.push({
      kind: 'last-contact',
      utcMs: sheetDateEndUtcMs(facts.lastContact),
      title: 'Last contact',
      source: facts.lastContactQuote ?? exportSource(m),
    });
  }

  return out.sort((a, b) => a.utcMs - b.utcMs);
}

function segmentEndEtS(s: HorizonsSegment): number {
  return s.firstEtS + (s.states.length / FLOATS_PER_KEYFRAME - 1) * s.stepS;
}

function distanceFromSegments(segments: readonly HorizonsSegment[], etS: number): number | null {
  // Binary search by firstEtS (sorted ascending), then scan back over any overlapping segments.
  let lo = 0;
  let hi = segments.length - 1;
  let at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid]!.firstEtS <= etS) {
      at = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  for (let i = at; i >= 0; i--) {
    const seg = segments[i]!;
    if (segmentEndEtS(seg) < etS - 1e-3) continue;
    const state = segmentStateKm(seg, etS);
    if (state) return Math.hypot(state.position.x, state.position.y, state.position.z);
  }
  return null;
}

const approachCache = new WeakMap<HorizonsEphemeris, Map<number, SpacecraftEvent[]>>();

/** Closest approaches for every non-Sun stretch, in time order. Cached per ephemeris + NAIF id. */
export function approachEvents(m: HorizonsManifest, eph: HorizonsEphemeris, naifId: number): SpacecraftEvent[] {
  let byTarget = approachCache.get(eph);
  if (!byTarget) {
    byTarget = new Map();
    approachCache.set(eph, byTarget);
  }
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
    const matching = allSegs
      .filter((seg) => seg.centre === s.centre && seg.firstEtS <= endEtS && segmentEndEtS(seg) >= startEtS)
      .sort((a, b) => a.firstEtS - b.firstEtS);
    if (matching.length === 0) continue;

    let minStepS = Infinity;
    for (const seg of matching) {
      if (seg.stepS > 0 && seg.stepS < minStepS) minStepS = seg.stepS;
    }
    const stepS = Math.max(minStepS, (endEtS - startEtS) / MAX_SAMPLES_PER_STRETCH);
    const jumps = s.jumps.map(([a, b]): readonly [number, number] => [tdbLabelEtS(a), tdbLabelEtS(b)]);
    const hit = closestApproach((et) => distanceFromSegments(matching, et), startEtS, endEtS, stepS, jumps);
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
