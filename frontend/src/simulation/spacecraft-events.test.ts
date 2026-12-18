import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseHorizonsEphemeris, type HorizonsEphemeris } from '../data/horizons-ephemeris.js';
import { parseHorizonsManifest } from '../data/horizons-manifest.js';
import { approachEvents, manifestEvents } from './spacecraft-events.js';

const m = parseHorizonsManifest(
  JSON.parse(readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/manifest.json'), 'utf8')),
);

describe('spacecraft-events (Q39 / Q40a)', () => {
  let eph: HorizonsEphemeris;

  beforeAll(() => {
    const buf = readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/spacecraft.bin'));
    eph = parseHorizonsEphemeris(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  });

  it('Voyager 1, manifest events', () => {
    const ev = manifestEvents(m, -31);
    expect(ev.map((e) => e.kind)).toEqual(['data-begins', 'flown-ends']);
    expect(new Date(ev[0]!.utcMs).toISOString().slice(0, 10)).toBe('1977-09-05');
    expect(ev[1]!.source).toBe('1992-Apr-24 Final two-way tracking measurements');
  });

  it('Pioneer 10 has last contact, quoted', () => {
    const ev = manifestEvents(m, -23);
    const lc = ev.find((e) => e.kind === 'last-contact');
    expect(lc).toBeDefined();
    expect(lc?.source).toContain('March 3, 2002');
  });

  it('Artemis II: no fit date and no contact in its sheet, so only "data begins", sourced to the export', () => {
    const ev = manifestEvents(m, -1024);
    expect(ev.map((e) => e.kind)).toEqual(['data-begins']);
    expect(ev[0]!.source).toBe(`Computed from JPL Horizons, exported ${m.exportedDate}`);
  });

  it('Voyager 1 at Saturn (pilot through the real ephemeris)', () => {
    // NASA published figure (https://science.nasa.gov/mission/voyager/voyager-1/):
    // "Voyager 1’s closest approach to Saturn was at 23:46 UT on Nov. 12, 1980, at a range of about 78,000 miles (126,000 km)."
    // That 126,000 km (~124,000 km in mission logs) is above Saturn's 60,268 km cloud tops (~184,268–186,268 km from planet centre).
    // Horizons patched-conic barycentre export computes 184,030.206 km at 1980-11-12T23:45:03.6Z (difference ~238–2,238 km:
    // barycentre offset + patched-conic rough accuracy, Q39 decision 5).
    const sat = approachEvents(m, eph, -31).find((e) => e.title.includes('Saturn'));
    expect(sat).toBeDefined();
    expect(sat!.title).toBe('Closest approach to the Saturn system barycentre');
    expect(new Date(sat!.utcMs).toISOString().slice(0, 10)).toBe('1980-11-12');
    expect(sat!.valueKm).toBeGreaterThan(184_029.2);
    expect(sat!.valueKm).toBeLessThan(184_031.2);
    expect(sat!.roughAccuracy).toMatch(/rough accuracy/);
  });

  it('Juno at Jupiter: full-resolution sampling finds the deepest perijove (2025-06-08, ~71,388 km)', () => {
    const jup = approachEvents(m, eph, -61).find((e) => e.title.includes('Jupiter'));
    expect(jup).toBeDefined();
    expect(jup!.title).toBe('Closest approach to the Jupiter system barycentre');
    expect(new Date(jup!.utcMs).toISOString().slice(0, 10)).toBe('2025-06-08');
    expect(jup!.valueKm).toBeGreaterThan(71_386);
    expect(jup!.valueKm).toBeLessThan(71_390);
  });

  it('Cassini at Saturn: full-resolution sampling finds the Grand Finale pass (2017-08-20, ~61,631 km)', () => {
    const sat = approachEvents(m, eph, -82).find((e) => e.title.includes('Saturn'));
    expect(sat).toBeDefined();
    expect(sat!.title).toBe('Closest approach to the Saturn system barycentre');
    expect(new Date(sat!.utcMs).toISOString().slice(0, 10)).toBe('2017-08-20');
    expect(sat!.valueKm).toBeGreaterThan(61_629);
    expect(sat!.valueKm).toBeLessThan(61_633);
  });

  it('BepiColombo at Earth: microsecond inter-segment rounding gaps do not drop the 2020-04-10 flyby', () => {
    const earthFlyby = approachEvents(m, eph, -121).find(
      (e) => e.title === 'Closest approach to the Earth' && new Date(e.utcMs).toISOString().startsWith('2020-04-10'),
    );
    expect(earthFlyby).toBeDefined();
    expect(earthFlyby!.valueKm).toBeGreaterThan(19_062);
    expect(earthFlyby!.valueKm).toBeLessThan(19_066);
  });

  it('MRO at Mars (2006): coarse-to-fine segment handoff does not skip the deepest 2006-04-13 periapsis (~3,486 km)', () => {
    const mro2006 = approachEvents(m, eph, -74).find(
      (e) => e.title === 'Closest approach to Mars' && new Date(e.utcMs).toISOString().startsWith('2006-'),
    );
    expect(mro2006).toBeDefined();
    expect(new Date(mro2006!.utcMs).toISOString().slice(0, 10)).toBe('2006-04-13');
    expect(mro2006!.valueKm).toBeGreaterThan(3_484);
    expect(mro2006!.valueKm).toBeLessThan(3_488);
  });

  it('caches per (ephemeris, manifest, target) so a changed manifest is not served stale', () => {
    const altManifest = { ...m, exportedDate: '2099-01-01' };
    const ev = approachEvents(altManifest, eph, -31);
    expect(ev.length).toBeGreaterThan(0);
    expect(ev[0]!.source).toBe('Computed from JPL Horizons, exported 2099-01-01');
  });
});
