import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/de421-planets.json' with { type: 'json' };
import {
  bodyPositionKm,
  bodyStateKm,
  EPHEMERIS_BODIES,
  etSecondsFromUtcMs,
  parsePlanetEphemeris,
  PlanetEphemerisFormatError,
  utcMsFromEtSeconds,
} from './planet-ephemeris.js';

type Vec = { x: number; y: number; z: number };
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const toVec = ([x = NaN, y = NaN, z = NaN]: number[]): Vec => ({ x, y, z });
function angleArcsec(a: Vec, b: Vec): number {
  const cross = Math.hypot(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  return (Math.atan2(cross, dot) * 180 * 3600) / Math.PI;
}

// Vitest runs from frontend/ (see star-sky.test.ts for why not import.meta.url).
const file = readFileSync(resolve(process.cwd(), 'public/ephemeris/planets-de421.bin'));
const ephemeris = parsePlanetEphemeris(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const EARTH = 399;
const positions = fixture.epochs[0]?.positionsKm as Record<string, number[]>;

describe('the baked DE421 planets (S3)', () => {
  it('carries the Sun, the eight planets and nothing else', () => {
    expect([...ephemeris.bodies.keys()].sort((a, b) => a - b)).toEqual(EPHEMERIS_BODIES.map((b) => b.naifId).sort((a, b) => a - b));
    expect(Object.keys(positions).map(Number).sort((a, b) => a - b)).toEqual([...ephemeris.bodies.keys()].sort((a, b) => a - b));
  });

  // S3's done-when asks for 1 arcminute (Cosmic-Scales-Brief §3.4); this holds
  // the bake to 1 arcsecond, as seen from the Earth, between keyframes and
  // near both ends of DE421's span.
  for (const epoch of fixture.epochs) {
    const utcMs = Date.parse(epoch.utc);
    const exact = epoch.positionsKm as Record<string, number[]>;
    const earthExact = toVec(exact[EARTH] ?? []);
    const earthBaked = bodyPositionKm(ephemeris, EARTH, utcMs);

    for (const body of EPHEMERIS_BODIES.filter((b) => b.naifId !== EARTH)) {
      it(`places ${body.name} within 1″ of DE421, seen from the Earth, at ${epoch.utc}`, () => {
        const baked = bodyPositionKm(ephemeris, body.naifId, utcMs);
        expect(baked).not.toBeNull();
        expect(earthBaked).not.toBeNull();
        const want = sub(toVec(exact[body.naifId] ?? []), earthExact);
        expect(angleArcsec(sub(baked!, earthBaked!), want)).toBeLessThan(1);
      });
    }
  }

  it('has no position outside the span it was baked over', () => {
    expect(bodyPositionKm(ephemeris, EARTH, Date.parse('1899-07-01T00:00:00Z'))).toBeNull();
    expect(bodyPositionKm(ephemeris, EARTH, Date.parse('2053-11-01T00:00:00Z'))).toBeNull();
  });

  it("gives each body's velocity as the derivative of its position (S4's orbit lines)", () => {
    const utcMs = Date.parse('2026-10-05T12:34:56Z');
    for (const body of EPHEMERIS_BODIES) {
      const state = bodyStateKm(ephemeris, body.naifId, utcMs);
      const before = bodyPositionKm(ephemeris, body.naifId, utcMs - 60_000);
      const after = bodyPositionKm(ephemeris, body.naifId, utcMs + 60_000);
      expect(state && before && after).toBeTruthy();
      const fd = { x: (after!.x - before!.x) / 120, y: (after!.y - before!.y) / 120, z: (after!.z - before!.z) / 120 };
      const v = state!.velocity;
      // km/s; float32 keyframes limit the finite difference, not the velocity.
      expect(Math.hypot(v.x - fd.x, v.y - fd.y, v.z - fd.z)).toBeLessThan(1e-3);
      expect(state!.position).toEqual(bodyPositionKm(ephemeris, body.naifId, utcMs));
    }
    expect(bodyStateKm(ephemeris, EARTH, Date.parse('2053-11-01T00:00:00Z'))).toBeNull();
  });

  it('has no position for a body it does not carry', () => {
    expect(bodyPositionKm(ephemeris, 301, Date.parse('2026-10-05T00:00:00Z'))).toBeNull();
  });

  it('rejects a file that is not a planet ephemeris', () => {
    expect(() => parsePlanetEphemeris(new TextEncoder().encode('ORCASKY1....').buffer)).toThrow(PlanetEphemerisFormatError);
  });

  it('round-trips UTC ms through ET seconds', () => {
    for (const iso of ['1980-11-12T23:45:03.576Z', '2000-01-01T12:00:00.000Z', '2026-12-03T20:14:11.789Z']) {
      const ms = Date.parse(iso);
      expect(utcMsFromEtSeconds(etSecondsFromUtcMs(ms))).toBeCloseTo(ms, 3);
    }
  });
});
