import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseHorizonsEphemeris } from '../data/horizons-ephemeris.js';
import { createHorizonsIndex } from '../data/horizons-index.js';
import { parseHorizonsManifest } from '../data/horizons-manifest.js';
import { requestMoonSystem, resetMoonSystems } from '../data/moon-systems.js';
import { bodyById } from '../renderer/solar/bodies.js';
import { formatTelemetryValue } from '../ui/telemetry-format.js';
import { moonDetailGroups, moonPendingNote } from './moon-detail.js';

const manifest = parseHorizonsManifest(JSON.parse(readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/manifest.json'), 'utf8')) as unknown);
const AT_MS = Date.UTC(2026, 9, 6, 12);
afterEach(() => resetMoonSystems());

describe("a moon's panel (S6b)", () => {
  it('marks its words as text and leaves its data mono (Design.md §4, UI audit B.30)', () => {
    const labels = moonDetailGroups(bodyById('io')!, manifest).flatMap((g) => g.fields.filter((f) => f.text).map((f) => f.label));
    expect(labels).toEqual(['Type', 'Moon of', 'Rotation', 'Source', 'Source']);
  });

  it('names its planet, its IAU radii, physical constants, and the ellipsoid it is drawn as', () => {
    const body = moonDetailGroups(bodyById('phobos')!, manifest).find((g) => g.id === 'identity');
    expect(body?.title).toBe('Physical');
    expect(body?.fields).toEqual(
      expect.arrayContaining([
        { label: 'Moon of', value: 'Mars', text: true },
        { label: 'Radii', value: '13 × 11.4 × 9.1', unit: 'km', wide: true },
        { label: 'Mean radius', value: 11.08, unit: 'km', precision: 2 },
        { label: 'Mass', value: 1.0659e16, unit: 'kg', precision: 3 },
        { label: 'Surface gravity', value: 0.0057, unit: 'm/s²', precision: 3 },
        { label: 'Mean density', value: 1.872, unit: 'g/cm³', precision: 3 },
      ]),
    );
    expect(body?.note).toContain('irregular');
    expect(body?.note).toContain('turned by its IAU pole and prime meridian');
    expect(body?.note).not.toContain('sphere');
  });

  it('includes Orbit group with JPL SSD parameters and notes Triton’s retrograde orbit', () => {
    const tritonOrbit = moonDetailGroups(bodyById('triton')!, manifest).find((g) => g.id === 'orbit');
    expect(tritonOrbit?.title).toBe('Orbit');
    expect(tritonOrbit?.fields.find((f) => f.label === 'Semi-major axis')?.value).toBe(354_759);
    expect(tritonOrbit?.fields.find((f) => f.label === 'Orbital period')?.value).toBe(5.877);
    expect(tritonOrbit?.fields.find((f) => f.label === 'Inclination')?.value).toBe(156.865);
    expect(tritonOrbit?.note).toContain('Retrograde');
    expect(tritonOrbit?.note).toContain('Neptune’s equator');
    expect(tritonOrbit?.note).toContain('JPL SSD');
  });

  it('includes live Kinematics group when moon system data is loaded at epochMs', () => {
    const f = readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/moons-jupiter.bin'));
    resetMoonSystems({ jupiter: createHorizonsIndex(parseHorizonsEphemeris(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength))) });
    const groups = moonDetailGroups(bodyById('io')!, manifest, AT_MS);
    expect(groups.map((g) => g.id)).toEqual(['identity', 'kinematics', 'orbit', 'provenance', 'map']);
    const speed = groups.find((g) => g.id === 'kinematics')?.fields.find((x) => x.label === 'Orbital speed')?.value as number;
    expect(speed).toBeGreaterThan(17.0);
    expect(speed).toBeLessThan(17.7);
  });

  it('names its map, says it is greyscale and where the data stops (S6b2)', () => {
    const map = (id: string) => moonDetailGroups(bodyById(id)!, manifest).find((g) => g.id === 'map');
    expect(map('io')?.fields[0]?.value).toBe('Galileo SSI, Voyager');
    expect(map('io')?.note).toContain('greyscale');
    expect(map('io')?.note).toContain('colour version is enhanced');
    expect(map('umbriel')?.note).toContain('southern hemisphere only');
    expect(map('iapetus')?.note).toContain('far darker than it looks here'); // mapping mosaics flatten the dichotomy
  });

  it('says why Deimos and Titan have no map, rather than leaving it out (S6b2)', () => {
    const map = (id: string) => moonDetailGroups(bodyById(id)!, manifest).find((g) => g.id === 'map');
    expect(map('deimos')?.fields[0]?.value).toBe('None');
    expect(map('deimos')?.note).toContain('airbrushed');
    expect(map('titan')?.fields[0]?.value).toBe('None');
    expect(map('titan')?.note).toContain('PIA06230');
  });

  it('cites the export: source, date, trajectory, spans and accuracy, in its own words', () => {
    const position = moonDetailGroups(bodyById('io')!, manifest).find((g) => g.id === 'provenance');
    expect(position?.fields).toEqual(
      expect.arrayContaining([
        { label: 'Source', value: 'JPL Horizons', text: true },
        { label: 'Exported', value: '2026-10-06 UTC' },
        { label: 'Trajectory', value: 'jup365_merged' },
      ]),
    );
    expect(position?.note).toContain('Jupiter system’s barycentre');
    expect(position?.fields.find((f) => f.label === 'Requested (TDB)')?.wide).toBe(true);
  });

  it('shows the measured worst error as measured, never rounded up to the 1 × 10⁻⁴ target', () => {
    const fields = moonDetailGroups(bodyById('io')!, manifest).find((g) => g.id === 'provenance')?.fields ?? [];
    const worst = fields.find((f) => f.label === 'Worst error, measured');
    expect(typeof worst?.value).toBe('number');
    expect(formatTelemetryValue(worst!.value as number, worst!.precision)).toBe('9.997 × 10⁻⁵');
  });

  it('says the export details are missing, rather than invent them, if the manifest did not load', () => {
    const position = moonDetailGroups(bodyById('io')!, null).find((g) => g.id === 'provenance');
    expect(position?.note).toContain('could not be loaded');
  });

  it('says the export details are loading while the manifest loads, not that they failed', () => {
    const position = moonDetailGroups(bodyById('io')!, undefined).find((g) => g.id === 'provenance');
    expect(position?.note).toBe('Loading the export’s details…');
  });

  it('states the time scales as they are: TT − UTC exact, TDB within 2 ms of TT', () => {
    const note = moonDetailGroups(bodyById('io')!, manifest).find((g) => g.id === 'provenance')?.note ?? '';
    expect(note).toContain('TT = UTC + 69.184 s exactly since 2017; TDB stays within 2 ms of TT.');
    expect(note).not.toContain('TDB = UTC');
  });

  it('says why there is no position yet', async () => {
    expect(moonPendingNote(bodyById('io')!, false)).toBe('Computing position…');
    expect(moonPendingNote(bodyById('io')!, true)).toBe('Loading this moon’s trajectory…');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    requestMoonSystem('jupiter', () => Promise.resolve({ ok: false, status: 500, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }));
    await vi.waitFor(() => expect(moonPendingNote(bodyById('io')!, true)).toBe('Position unavailable: this moon’s data did not load.'));
    warn.mockRestore();
  });
});
