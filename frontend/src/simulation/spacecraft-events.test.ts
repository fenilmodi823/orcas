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
});
