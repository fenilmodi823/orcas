import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseHorizonsManifest } from '../data/horizons-manifest.js';
import { SPACECRAFT } from '../renderer/solar/spacecraft.js';
import { relatedBodies, relatedSpacecraft } from './related.js';

const m = parseHorizonsManifest(
  JSON.parse(readFileSync(resolve(process.cwd(), 'public/ephemeris/horizons/manifest.json'), 'utf8')),
);
const naif = (id: string) => SPACECRAFT.find((s) => s.id === id)!.naifId;
const byName = (ids: string[]) =>
  [...ids].sort((a, b) =>
    SPACECRAFT.find((s) => s.id === a)!.name.localeCompare(SPACECRAFT.find((s) => s.id === b)!.name),
  );

describe('related (Q39 S6c2 decision 1)', () => {
  it('Jupiter', () =>
    expect(relatedSpacecraft(m, 'jupiter')).toEqual(
      byName(['europa-clipper', 'galileo', 'juice', 'juno', 'new-horizons', 'pioneer-10', 'pioneer-11', 'voyager-1', 'voyager-2']),
    ));
  it('Saturn', () =>
    expect(relatedSpacecraft(m, 'saturn')).toEqual(
      byName(['cassini', 'pioneer-11', 'voyager-1', 'voyager-2']),
    ));
  it('the Moon', () =>
    expect(relatedSpacecraft(m, 'moon')).toEqual(
      byName(['artemis-1', 'artemis-2', 'chandrayaan-2', 'juice', 'lro']),
    ));
  it('Neptune and Uranus', () => {
    expect(relatedSpacecraft(m, 'neptune')).toEqual(['voyager-2']);
    expect(relatedSpacecraft(m, 'uranus')).toEqual(['voyager-2']);
  });
  it('the Earth: every spacecraft but LRO', () => expect(relatedSpacecraft(m, 'earth')).toHaveLength(24));
  it('the Sun lists nothing (every cruise is Sun-centred)', () => expect(relatedSpacecraft(m, 'sun')).toEqual([]));
  it('a body with no stretches lists nothing', () => expect(relatedSpacecraft(m, 'io')).toEqual([]));
  it('Voyager 2 in time order', () =>
    expect(relatedBodies(m, naif('voyager-2'))).toEqual(['earth', 'jupiter', 'saturn', 'uranus', 'neptune']));
  it('JUICE in time order', () =>
    expect(relatedBodies(m, naif('juice'))).toEqual(['earth', 'moon', 'venus', 'jupiter']));
  it('LRO', () => expect(relatedBodies(m, naif('lro'))).toEqual(['moon']));
});
