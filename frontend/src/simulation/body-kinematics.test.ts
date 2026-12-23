import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseHorizonsEphemeris } from '../data/horizons-ephemeris.js';
import { createHorizonsIndex } from '../data/horizons-index.js';
import { resetMoonSystems } from '../data/moon-systems.js';
import { parsePlanetEphemeris } from '../data/planet-ephemeris.js';
import { bodyById } from '../renderer/solar/bodies.js';
import {
  earthMoonKinematicsFields,
  majorMoonKinematicsFields,
  planetKinematicsFields,
  spacecraftKinematicsFields,
} from './body-kinematics.js';

const read = (p: string) => readFileSync(resolve(process.cwd(), p));
const loadBuffer = (p: string) => {
  const buf = read(p);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};

const ephemeris = parsePlanetEphemeris(loadBuffer('public/ephemeris/planets-de421.bin'));
const jupiterMoons = createHorizonsIndex(parseHorizonsEphemeris(loadBuffer('public/ephemeris/horizons/moons-jupiter.bin')));
const spacecraftIndex = createHorizonsIndex(parseHorizonsEphemeris(loadBuffer('public/ephemeris/horizons/spacecraft.bin')));

const body = (id: string) => {
  const b = bodyById(id);
  if (!b) throw new Error(`Unknown body: ${id}`);
  return b;
};

const EPOCH_MS = Date.UTC(2026, 9, 6, 12);
const DAY_MS = 86_400_000;
const VALID_PHASES = new Set([
  'New Moon',
  'Full Moon',
  'First quarter',
  'Last quarter',
  'Waxing crescent',
  'Waxing gibbous',
  'Waning gibbous',
  'Waning crescent',
]);

afterEach(() => resetMoonSystems());

describe('planetKinematicsFields', () => {
  it('computes heliocentric orbital speeds within physical bounds', () => {
    const earth = planetKinematicsFields(body('earth'), EPOCH_MS, ephemeris);
    expect(earth).toHaveLength(1);
    expect(earth[0]).toMatchObject({ label: 'Orbital speed', unit: 'km/s', precision: 2 });
    expect(earth[0]?.text).toBeFalsy();
    expect(Number(earth[0]?.value)).toBeGreaterThanOrEqual(29.2);
    expect(Number(earth[0]?.value)).toBeLessThanOrEqual(30.3);

    const mars = planetKinematicsFields(body('mars'), EPOCH_MS, ephemeris);
    expect(Number(mars[0]?.value)).toBeGreaterThanOrEqual(21.9);
    expect(Number(mars[0]?.value)).toBeLessThanOrEqual(26.5);

    const jupiter = planetKinematicsFields(body('jupiter'), EPOCH_MS, ephemeris);
    expect(Number(jupiter[0]?.value)).toBeGreaterThanOrEqual(12.4);
    expect(Number(jupiter[0]?.value)).toBeLessThanOrEqual(13.8);
  });

  it('returns empty for the Sun, non-planets, null ephemeris, or out-of-span epochs', () => {
    expect(planetKinematicsFields(body('sun'), EPOCH_MS, ephemeris)).toEqual([]);
    expect(planetKinematicsFields(body('moon'), EPOCH_MS, ephemeris)).toEqual([]);
    expect(planetKinematicsFields(body('earth'), EPOCH_MS, null)).toEqual([]);
    expect(planetKinematicsFields(body('earth'), Date.UTC(1800, 0, 1), ephemeris)).toEqual([]);
  });
});

describe('earthMoonKinematicsFields', () => {
  it('computes lunar orbital speed, illumination percentage, and phase name', () => {
    const fields = earthMoonKinematicsFields(EPOCH_MS);
    expect(fields).toHaveLength(3);

    const speed = fields.find((f) => f.label === 'Orbital speed');
    expect(speed).toMatchObject({ unit: 'km/s', precision: 3 });
    expect(Number(speed?.value)).toBeGreaterThanOrEqual(0.95);
    expect(Number(speed?.value)).toBeLessThanOrEqual(1.1);

    const illum = fields.find((f) => f.label === 'Illumination');
    expect(illum).toMatchObject({ unit: '%', precision: 1 });
    expect(Number(illum?.value)).toBeGreaterThanOrEqual(0);
    expect(Number(illum?.value)).toBeLessThanOrEqual(100);

    const phase = fields.find((f) => f.label === 'Phase');
    expect(phase?.text).toBe(true);
    expect(VALID_PHASES.has(String(phase?.value))).toBe(true);
  });

  it('transitions between waxing and waning across a synodic month', () => {
    const phases = [0, 7, 14, 21].map((d) => {
      const fields = earthMoonKinematicsFields(EPOCH_MS + d * DAY_MS);
      const illum = Number(fields.find((f) => f.label === 'Illumination')?.value);
      const phase = String(fields.find((f) => f.label === 'Phase')?.value);
      expect(VALID_PHASES.has(phase)).toBe(true);
      expect(illum).toBeGreaterThanOrEqual(0);
      expect(illum).toBeLessThanOrEqual(100);
      return phase;
    });
    expect(phases.some((p) => p.startsWith('Waxing') || p === 'First quarter')).toBe(true);
    expect(phases.some((p) => p.startsWith('Waning') || p === 'Last quarter')).toBe(true);

    // 2026-10-10 is New Moon, 2026-10-26 is Full Moon: Oct 15 must be waxing, Oct 30 must be waning.
    const oct15 = earthMoonKinematicsFields(Date.UTC(2026, 9, 15, 12));
    expect(oct15.find((f) => f.label === 'Phase')?.value).toBe('Waxing crescent');
    const oct30 = earthMoonKinematicsFields(Date.UTC(2026, 9, 30, 12));
    expect(oct30.find((f) => f.label === 'Phase')?.value).toBe('Waning gibbous');
  });
});

describe('majorMoonKinematicsFields', () => {
  it('returns empty when moon system is unloaded or outside spans', () => {
    expect(majorMoonKinematicsFields(body('io'), EPOCH_MS)).toEqual([]);
    resetMoonSystems({ jupiter: jupiterMoons });
    expect(majorMoonKinematicsFields(body('io'), Date.UTC(1800, 0, 1))).toEqual([]);
    expect(majorMoonKinematicsFields(body('moon'), EPOCH_MS)).toEqual([]);
    expect(majorMoonKinematicsFields(body('jupiter'), EPOCH_MS)).toEqual([]);
  });

  it('computes Io orbital speed around Jupiter within physical bounds', () => {
    resetMoonSystems({ jupiter: jupiterMoons });
    const fields = majorMoonKinematicsFields(body('io'), EPOCH_MS);
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ label: 'Orbital speed', unit: 'km/s', precision: 2 });
    expect(Number(fields[0]?.value)).toBeGreaterThanOrEqual(17.0);
    expect(Number(fields[0]?.value)).toBeLessThanOrEqual(17.7);
  });
});

describe('spacecraftKinematicsFields', () => {
  it('returns empty when spacecraft ephemeris is unloaded or outside spans', () => {
    expect(spacecraftKinematicsFields(body('voyager-1'), EPOCH_MS, ephemeris)).toEqual([]);
    resetMoonSystems({ spacecraft: spacecraftIndex });
    expect(spacecraftKinematicsFields(body('artemis-1'), EPOCH_MS, ephemeris)).toEqual([]);
  });

  it('computes Voyager 1 heliocentric speed without duplicating heliocentric row', () => {
    resetMoonSystems({ spacecraft: spacecraftIndex });
    const fields = spacecraftKinematicsFields(body('voyager-1'), EPOCH_MS, ephemeris);
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ label: 'Speed (rel. Sun (barycentre))', unit: 'km/s', precision: 2 });
    expect(Number(fields[0]?.value)).toBeGreaterThanOrEqual(16.0);
    expect(Number(fields[0]?.value)).toBeLessThanOrEqual(17.5);
  });

  it('computes both Earth-relative and heliocentric speed for JWST when DE421 is loaded', () => {
    resetMoonSystems({ spacecraft: spacecraftIndex });
    const withEph = spacecraftKinematicsFields(body('jwst'), EPOCH_MS, ephemeris);
    expect(withEph).toHaveLength(2);
    expect(withEph[0]).toMatchObject({ label: 'Speed (rel. Earth)', unit: 'km/s', precision: 2 });
    expect(Number(withEph[0]?.value)).toBeGreaterThan(0);
    expect(Number(withEph[0]?.value)).toBeLessThan(5);
    expect(withEph[1]).toMatchObject({ label: 'Heliocentric speed', unit: 'km/s', precision: 2 });
    expect(Number(withEph[1]?.value)).toBeGreaterThanOrEqual(29.0);
    expect(Number(withEph[1]?.value)).toBeLessThanOrEqual(31.0);

    const withoutEph = spacecraftKinematicsFields(body('jwst'), EPOCH_MS, null);
    expect(withoutEph).toHaveLength(1);
    expect(withoutEph[0]?.label).toBe('Speed (rel. Earth)');
  });

  it('computes Moon-relative and heliocentric speed for LRO', () => {
    resetMoonSystems({ spacecraft: spacecraftIndex });
    const fields = spacecraftKinematicsFields(body('lro'), EPOCH_MS, ephemeris);
    expect(fields).toHaveLength(2);
    expect(fields[0]).toMatchObject({ label: 'Speed (rel. Moon)', unit: 'km/s', precision: 2 });
    expect(Number(fields[0]?.value)).toBeGreaterThan(0.5);
    expect(Number(fields[0]?.value)).toBeLessThan(2.5);
    expect(fields[1]).toMatchObject({ label: 'Heliocentric speed', unit: 'km/s', precision: 2 });
    expect(Number(fields[1]?.value)).toBeGreaterThanOrEqual(26.0);
    expect(Number(fields[1]?.value)).toBeLessThanOrEqual(34.0);
  });
});
