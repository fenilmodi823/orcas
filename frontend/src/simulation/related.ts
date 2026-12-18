import type { HorizonsManifest } from '../data/horizons-manifest.js';
import { CENTRE_BODY, SPACECRAFT } from '../renderer/solar/spacecraft.js';

const SUN = 0;
const byNaif = new Map(SPACECRAFT.map((s) => [s.naifId, s]));
const nameOf = new Map(SPACECRAFT.map((s) => [s.id, s.name]));

/** Spacecraft ids with at least one stretch centred on this body (not the Sun), sorted by name. */
export function relatedSpacecraft(m: HorizonsManifest, bodyId: string): string[] {
  const ids = new Set<string>();
  for (const s of m.series) {
    if (s.centre === SUN || CENTRE_BODY[s.centre]?.bodyId !== bodyId) continue;
    const craft = byNaif.get(s.target);
    if (craft) ids.add(craft.id);
  }
  return [...ids].sort((a, b) => (nameOf.get(a) ?? a).localeCompare(nameOf.get(b) ?? b, 'en'));
}

/** Body ids this spacecraft has stretches around, in time order, the Sun excluded, each once. */
export function relatedBodies(m: HorizonsManifest, naifId: number): string[] {
  const out: string[] = [];
  for (const s of m.series.filter((x) => x.target === naifId).sort((a, b) => a.start.localeCompare(b.start))) {
    const body = s.centre === SUN ? undefined : CENTRE_BODY[s.centre]?.bodyId;
    if (body && !out.includes(body)) out.push(body);
  }
  return out;
}
