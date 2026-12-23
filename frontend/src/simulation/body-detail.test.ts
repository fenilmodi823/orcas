import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseHorizonsEphemeris } from '../data/horizons-ephemeris.js';
import { createHorizonsIndex } from '../data/horizons-index.js';
import { resetMoonSystems } from '../data/moon-systems.js';
import { parsePlanetEphemeris } from '../data/planet-ephemeris.js';
import { formatTelemetryValue } from '../ui/telemetry-format.js';
import { bodyById } from '../renderer/solar/bodies.js';
import { bodyDetailGroups, bodyReadouts, cameraViewOptions } from './body-detail.js';

const file = readFileSync(resolve(process.cwd(), 'public/ephemeris/planets-de421.bin'));
const ephemeris = parsePlanetEphemeris(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const AT_MS = Date.UTC(2026, 9, 6, 12);
const body = (id: string) => {
  const b = bodyById(id);
  if (!b) throw new Error(id);
  return b;
};

describe('bodyReadouts (S5a)', () => {
  afterEach(() => resetMoonSystems());

  it('gives a planet its distance from the Earth and the Sun in AU, and its light time in minutes', () => {
    const rows = bodyReadouts(body('jupiter'), AT_MS, ephemeris);
    expect(rows?.map((r) => [r.label, r.unit])).toEqual([
      ['Earth', 'AU'],
      ['Sun', 'AU'],
      ['Light', 'min'],
    ]);
    const earthAu = Number(rows?.[0]?.value);
    const lightMin = Number(rows?.[2]?.value);
    expect(earthAu).toBeGreaterThan(3.9); // Jupiter is 3.9–6.5 AU from the Earth
    expect(earthAu).toBeLessThan(6.5);
    expect(lightMin).toBeCloseTo((earthAu * 149_597_870.7) / 299_792.458 / 60, 6);
  });

  it('gives the Moon kilometres and seconds', () => {
    const rows = bodyReadouts(body('moon'), AT_MS, ephemeris);
    expect(rows?.[0]?.unit).toBe('km');
    expect(Number(rows?.[0]?.value)).toBeGreaterThan(356_000);
    expect(Number(rows?.[0]?.value)).toBeLessThan(407_000);
    expect(rows?.[2]?.unit).toBe('s');
  });

  it('never measures a body from itself', () => {
    expect(bodyReadouts(body('earth'), AT_MS, ephemeris)?.map((r) => r.label)).toEqual(['Sun', 'Light']);
    expect(bodyReadouts(body('sun'), AT_MS, ephemeris)?.map((r) => r.label)).toEqual(['Earth', 'Light']);
  });

  it('keeps five figures for a moon over 10⁶ km from its planet, never 1 × 10⁶', () => {
    const f = readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/moons-saturn.bin'));
    resetMoonSystems({ saturn: createHorizonsIndex(parseHorizonsEphemeris(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength))) });
    const row = bodyReadouts(body('titan'), AT_MS, ephemeris)?.[0];
    expect(row?.label).toBe('Saturn');
    expect(row?.value).toBeGreaterThan(1e6); // Titan is 1.19–1.26 × 10⁶ km from Saturn
    expect(formatTelemetryValue(row!.value, row!.precision)).toMatch(/^1\.2\d{3} × 10⁶$/);
  });

  it('says nothing about a planet before its data has loaded', () => {
    expect(bodyReadouts(body('mars'), AT_MS, null)).toBeNull();
  });
});

const textLabels = (groups: readonly { fields: readonly { label: string; text?: boolean }[] }[]) =>
  groups.flatMap((g) => g.fields.filter((f) => f.text).map((f) => f.label));

describe('bodyDetailGroups', () => {
  it('marks its words as text and leaves its data mono (Design.md §4, UI audit B.30)', () => {
    const groups = bodyDetailGroups(body('jupiter'), {
      ephemerisLoaded: true,
      centreFromHorizons: false,
      manifest: null,
      epochMs: AT_MS,
      ephemeris,
    });
    expect(textLabels(groups)).toEqual(['Type', 'Rotation period', 'Source', 'Source']);
  });

  it('provides Physical, Kinematics, and Orbit groups for planets, Sun, and Earth’s Moon', () => {
    const earthGroups = bodyDetailGroups(body('earth'), {
      ephemerisLoaded: true,
      centreFromHorizons: false,
      manifest: null,
      epochMs: AT_MS,
      ephemeris,
    });
    expect(earthGroups.map((g) => [g.id, g.title])).toEqual([
      ['identity', 'Physical'],
      ['kinematics', 'Kinematics'],
      ['orbit', 'Orbit'],
      ['provenance', 'Position'],
      ['map', 'Map'],
    ]);
    const earthSpeed = earthGroups.find((g) => g.id === 'kinematics')?.fields.find((f) => f.label === 'Orbital speed')?.value as number;
    expect(earthSpeed).toBeGreaterThan(29);
    expect(earthSpeed).toBeLessThan(31);

    const sunGroups = bodyDetailGroups(body('sun'), {
      ephemerisLoaded: true,
      centreFromHorizons: false,
      manifest: null,
      epochMs: AT_MS,
      ephemeris,
    });
    expect(sunGroups.map((g) => g.id)).toEqual(['identity', 'provenance']);
    expect(sunGroups[0]?.fields.find((f) => f.label === 'Type')?.value).toBe('G2V main-sequence star');
    expect(sunGroups[0]?.fields.find((f) => f.label === 'Photosphere')?.value).toBe(5772);

    const moonGroups = bodyDetailGroups(body('moon'), {
      ephemerisLoaded: true,
      centreFromHorizons: false,
      manifest: null,
      epochMs: AT_MS,
      ephemeris,
    });
    expect(moonGroups.map((g) => g.id)).toEqual(['identity', 'kinematics', 'orbit', 'provenance', 'map']);
    const moonPhysical = moonGroups.find((g) => g.id === 'identity');
    expect(moonPhysical?.fields.find((f) => f.label === 'Moon of')?.value).toBe('Earth');
    expect(moonPhysical?.fields.find((f) => f.label === 'Equatorial radius')?.value).toBe(1738.1);
    expect(moonPhysical?.fields.find((f) => f.label === 'Polar radius')?.value).toBe(1736.0);
    expect(moonPhysical?.fields.find((f) => f.label === 'Mean radius')?.value).toBe(1737.4);
    expect(moonPhysical?.note).toContain('1,737.4 km');
    expect(moonPhysical?.note).toContain('NASA Moon Fact Sheet / JPL SSD');
    expect(moonGroups.find((g) => g.id === 'orbit')?.fields.find((f) => f.label === 'Mean perigee')?.value).toBe('362,600 km');
    expect(moonGroups.find((g) => g.id === 'orbit')?.fields.find((f) => f.label === 'Mean apogee')?.value).toBe('405,400 km');
    expect(moonGroups.find((g) => g.id === 'kinematics')?.fields.map((f) => f.label)).toEqual([
      'Orbital speed',
      'Illumination',
      'Phase',
    ]);
    expect(textLabels(moonGroups)).toEqual(['Type', 'Moon of', 'Rotation period', 'Phase', 'Source', 'Source']);
  });

  it('drops Kinematics for a planet when ephemeris is not loaded', () => {
    const groups = bodyDetailGroups(body('jupiter'), {
      ephemerisLoaded: false,
      centreFromHorizons: false,
      manifest: null,
      epochMs: AT_MS,
      ephemeris: null,
    });
    expect(groups.map((g) => g.id)).not.toContain('kinematics');
  });

  it('notes 1-bar equatorial gravity for giant planets and omits Polar radius when equal to equatorial', () => {
    const jupiter = bodyDetailGroups(body('jupiter'), { ephemerisLoaded: true, centreFromHorizons: false, manifest: null }).find(
      (g) => g.id === 'identity',
    );
    expect(jupiter?.fields.find((f) => f.label === 'Gravity (1-bar eq.)')?.value).toBe(24.79);
    expect(jupiter?.note).toContain('1-bar');

    const venus = bodyDetailGroups(body('venus'), { ephemerisLoaded: true, centreFromHorizons: false, manifest: null }).find(
      (g) => g.id === 'identity',
    );
    expect(venus?.fields.some((f) => f.label === 'Polar radius')).toBe(false);

    const unknownPhysical = bodyDetailGroups(
      { ...body('mars'), id: 'unknown-planet' },
      { ephemerisLoaded: true, centreFromHorizons: false, manifest: null },
    ).find((g) => g.id === 'identity');
    expect(unknownPhysical?.note).not.toContain('NASA Planetary Fact Sheet');
  });

  it('names the barycentre where DE421 gives only that', () => {
    const groups = bodyDetailGroups(body('saturn'), { ephemerisLoaded: true, centreFromHorizons: false, manifest: null });
    expect(groups.find((g) => g.id === 'provenance')?.note).toContain('barycentre');
    expect(bodyDetailGroups(body('mars'), { ephemerisLoaded: true, centreFromHorizons: false, manifest: null }).find((g) => g.id === 'provenance')?.note).not.toContain('barycentre');
  });

  it('states the Moon’s measured error rather than DE421’s', () => {
    const note = bodyDetailGroups(body('moon'), { ephemerisLoaded: true, centreFromHorizons: false, manifest: null }).find((g) => g.id === 'provenance')?.note ?? '';
    expect(note).toContain('0.0127°');
    expect(note).toContain('22.3 km');
  });

  it('says when the Sun is the analytic stand-in', () => {
    const note = bodyDetailGroups(body('sun'), { ephemerisLoaded: false, centreFromHorizons: false, manifest: null }).find((g) => g.id === 'provenance')?.note ?? '';
    expect(note).toMatch(/until it loads/i);
  });
});

describe('bodyDetailGroups: maps and rings (S5b)', () => {
  const group = (id: string, groupId: string) => bodyDetailGroups(body(id), { ephemerisLoaded: true, centreFromHorizons: false, manifest: null }).find((g) => g.id === groupId);

  it('names a planet’s map, its date, and that its clouds have moved', () => {
    const map = group('jupiter', 'map');
    expect(map?.fields[0]?.value).toBe('Hubble OPAL, Dec 2025');
    expect(map?.note).toContain('CC BY 4.0');
    expect(map?.note).toContain('clouds have moved');
  });

  it('says why Venus has no map, rather than leaving it out', () => {
    const map = group('venus', 'map');
    expect(map?.fields[0]?.value).toBe('None');
    expect(map?.note).toContain('radar');
  });

  it('gives Saturn its rings’ sources, and no other body a rings group', () => {
    expect(group('saturn', 'rings')?.note).toContain('Cassini UVIS');
    expect(group('jupiter', 'rings')).toBeUndefined();
  });

  it('claims IAU spin only for the planets ORCAS turns by it, and includes Earth and Moon map provenance', () => {
    expect(group('mars', 'identity')?.note).toContain('pole and spin');
    expect(group('earth', 'identity')?.note).not.toContain('spin');
    expect(group('moon', 'identity')?.note).not.toContain('spin');
    expect(group('earth', 'map')?.fields[0]?.value).toBe('NASA Blue Marble / Black Marble');
    expect(group('earth', 'map')?.note).toContain('fixed composite');
    expect(group('moon', 'map')?.fields[0]?.value).toBe('NASA LRO WAC');
    expect(group('sun', 'map')).toBeUndefined();
  });
});

describe('the panel for a planet with moons, and the view options (S6b)', () => {
  it("says where Jupiter's centre comes from", () => {
    const jupiter = bodyById('jupiter')!;
    const note = (centreFromHorizons: boolean) =>
      bodyDetailGroups(jupiter, { ephemerisLoaded: true, centreFromHorizons, manifest: null }).find((g) => g.id === 'provenance')?.note;
    expect(note(false)).toContain('barycentre, not the planet’s centre');
    expect(note(true)).toContain('JPL Horizons’ (its dated export)');
    expect(note(true)).not.toContain('S6a'); // no milestone names on screen
  });

  it("offers NASA's views: Nearby and System, or the Sun's Nearby, Inner and Outer", () => {
    expect(cameraViewOptions(bodyById('io')!).map((o) => o.label)).toEqual(['Nearby', 'System']);
    expect(cameraViewOptions(bodyById('sun')!).map((o) => o.label)).toEqual(['Nearby', 'Inner', 'Outer']);
  });
});
