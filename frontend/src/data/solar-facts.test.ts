import { describe, expect, it } from 'vitest';
import { BODIES } from '../renderer/solar/bodies.js';
import { MOONS } from '../renderer/solar/moons.js';
import { PLANETS } from '../renderer/solar/planets.js';
import { SPACECRAFT } from '../renderer/solar/spacecraft.js';
import { BODY_FACTS, bodyFactsFor, type AboutInfo } from './body-facts.js';
import { MOON_FACTS, moonFactsFor } from './moon-facts.js';
import { SPACECRAFT_FACTS, spacecraftFactsFor } from './spacecraft-facts.js';

function expectValidAbout(about: AboutInfo, id: string): void {
  expect(about.text.trim().length, `${id} about.text`).toBeGreaterThan(40);
  expect(about.source.trim().length, `${id} about.source`).toBeGreaterThan(2);
  // Descriptions are 2–3 concise sentences ending with terminal punctuation.
  expect(about.text.trim().endsWith('.'), `${id} ends with period`).toBe(true);
}

describe('solar facts coverage across all 54 BODIES', () => {
  it('covers every entry in BODIES across body, moon, and spacecraft facts', () => {
    expect(BODIES.length).toBe(54);
    for (const body of BODIES) {
      if (body.kind === 'spacecraft') {
        expect(spacecraftFactsFor(body.id), `missing spacecraft facts for ${body.id}`).not.toBeNull();
      } else if (body.horizons) {
        expect(moonFactsFor(body.id), `missing moon facts for ${body.id}`).not.toBeNull();
      } else {
        expect(bodyFactsFor(body.id), `missing body facts for ${body.id}`).not.toBeNull();
      }
    }
  });

  it('returns null for unknown IDs in every lookup helper', () => {
    expect(bodyFactsFor('nonexistent')).toBeNull();
    expect(bodyFactsFor('toString')).toBeNull();
    expect(moonFactsFor('nonexistent')).toBeNull();
    expect(moonFactsFor('toString')).toBeNull();
    expect(spacecraftFactsFor('nonexistent')).toBeNull();
    expect(spacecraftFactsFor('toString')).toBeNull();
  });
});

describe('BODY_FACTS (Sun, 8 planets, Earth Moon)', () => {
  it('has exactly 10 entries matching Sun, 8 planets, and Earth Moon', () => {
    const expectedIds = ['sun', ...PLANETS.map((p) => p.name.toLowerCase()), 'moon'];
    expect(Object.keys(BODY_FACTS).sort()).toEqual([...expectedIds].sort());
  });

  it('matches PLANETS meanRadiusKm and polarRadiusKm verbatim', () => {
    for (const planet of PLANETS) {
      const id = planet.name.toLowerCase();
      const facts = bodyFactsFor(id);
      expect(facts, `facts for ${id}`).not.toBeNull();
      expect(facts!.id).toBe(id);
      expect(facts!.meanRadiusKm).toBe(planet.radiusKm);
      expect(facts!.polarRadiusKm).toBe(planet.polarRadiusKm);
      expect(facts!.orbit, `orbit for ${id}`).toBeDefined();
    }
  });

  it('uses authoritative Sun, Moon, and giant-planet gravity labels', () => {
    const sun = bodyFactsFor('sun')!;
    expect(sun.typeLabel).toBe('G2V main-sequence star');
    expect(sun.meanRadiusKm).toBe(695_700);
    expect(sun.massKg).toBe(1.98847e30);
    expect(sun.surfaceGravityMs2).toBe(274.0);
    expect(sun.densityGCm3).toBe(1.408);
    expect(sun.rotationPeriodLabel).toBe('25.05 d (equatorial)');
    expect(sun.photosphereK).toBe(5772);
    expect(sun.orbit).toBeUndefined();

    for (const giant of ['jupiter', 'saturn', 'uranus', 'neptune']) {
      expect(bodyFactsFor(giant)?.gravityLabel).toBe('Gravity (1-bar eq.)');
    }

    const moon = bodyFactsFor('moon')!;
    expect(moon.equatorialRadiusKm).toBe(1738.1);
    expect(moon.meanRadiusKm).toBe(1737.4);
    expect(moon.polarRadiusKm).toBe(1736.0);
    expect(moon.massKg).toBe(7.346e22);
    expect(moon.surfaceGravityMs2).toBe(1.62);
    expect(moon.densityGCm3).toBe(3.344);
    expect(moon.rotationPeriodLabel).toBe('27.32 d (tidally locked)');
    expect(moon.axialTiltDeg).toBe(6.68);
    expect(moon.orbit?.semiMajorAxisLabel).toBe('384,400 km');
    expect(moon.orbit?.periodLabel).toBe('27.322 d');
    expect(moon.orbit?.eccentricity).toBe(0.0549);
    expect(moon.orbit?.inclinationDeg).toBe(5.145);
    expect(moon.orbit?.periapsisLabel).toBe('362,600 km');
    expect(moon.orbit?.apoapsisLabel).toBe('405,400 km');
  });

  it('has finite physical/orbital values and sourced descriptions for every body', () => {
    const G = 6.6743e-11;
    for (const [key, facts] of Object.entries(BODY_FACTS)) {
      expect(facts.id).toBe(key);
      expect(Number.isFinite(facts.meanRadiusKm) && facts.meanRadiusKm > 0).toBe(true);
      expect(Number.isFinite(facts.massKg) && facts.massKg > 0).toBe(true);
      expect(Number.isFinite(facts.surfaceGravityMs2) && facts.surfaceGravityMs2 > 0).toBe(true);
      expect(Number.isFinite(facts.densityGCm3) && facts.densityGCm3 > 0).toBe(true);
      expect(facts.rotationPeriodLabel.trim().length).toBeGreaterThan(0);

      // Physics self-consistency: density ≈ M / ((4/3)πR³), gravity ≈ GM / R² (allowing 1-bar equatorial/oblateness delta).
      const rM = facts.meanRadiusKm * 1000;
      const calcDensity = facts.massKg / ((4 / 3) * Math.PI * rM ** 3) / 1000;
      const calcGravity = (G * facts.massKg) / (rM ** 2);
      expect(Math.abs(calcDensity - facts.densityGCm3) / facts.densityGCm3, `${key} density`).toBeLessThan(0.03);
      expect(Math.abs(calcGravity - facts.surfaceGravityMs2) / facts.surfaceGravityMs2, `${key} gravity`).toBeLessThan(0.1);

      if (facts.orbit) {
        expect(Number.isFinite(facts.orbit.eccentricity) && facts.orbit.eccentricity >= 0).toBe(true);
        expect(Number.isFinite(facts.orbit.inclinationDeg) && facts.orbit.inclinationDeg >= 0).toBe(true);
        expect(facts.orbit.note.trim().length).toBeGreaterThan(0);
      }
      expectValidAbout(facts.about, key);
    }

    for (const planet of PLANETS) {
      const id = planet.name.toLowerCase();
      const facts = bodyFactsFor(id)!;
      const systemMassKg = (planet.gmKm3S2 * 1e9) / G;
      expect(Math.abs(facts.massKg - systemMassKg) / systemMassKg, `${id} mass vs DE440 GM`).toBeLessThan(0.02);
    }
  });
});

describe('MOON_FACTS (19 major moons)', () => {
  it('covers all 19 MOONS with radii consistent with IAU 2015 triaxial ellipsoids', () => {
    const G = 6.6743e-11;
    expect(Object.keys(MOON_FACTS).length).toBe(MOONS.length);
    for (const m of MOONS) {
      const facts = moonFactsFor(m.id);
      expect(facts, `moon facts for ${m.id}`).not.toBeNull();
      expect(facts!.id).toBe(m.id);

      const [a, b, c] = m.radiiKm;
      const geomMean = Math.cbrt(a * b * c);
      expect(facts!.meanRadiusKm, `${m.id} >= c`).toBeGreaterThanOrEqual(c);
      expect(facts!.meanRadiusKm, `${m.id} <= a`).toBeLessThanOrEqual(a);
      expect(Math.abs(facts!.meanRadiusKm - geomMean) / geomMean, `${m.id} near geometric mean`).toBeLessThan(0.005);

      expect(Number.isFinite(facts!.massKg) && facts!.massKg > 0).toBe(true);
      expect(Number.isFinite(facts!.surfaceGravityMs2) && facts!.surfaceGravityMs2 > 0).toBe(true);
      expect(Number.isFinite(facts!.densityGCm3) && facts!.densityGCm3 > 0).toBe(true);

      const rM = facts!.meanRadiusKm * 1000;
      const calcDensity = facts!.massKg / ((4 / 3) * Math.PI * rM ** 3) / 1000;
      const calcGravity = (G * facts!.massKg) / (rM ** 2);
      expect(Math.abs(calcDensity - facts!.densityGCm3) / facts!.densityGCm3, `${m.id} density`).toBeLessThan(0.05);
      expect(Math.abs(calcGravity - facts!.surfaceGravityMs2) / facts!.surfaceGravityMs2, `${m.id} gravity`).toBeLessThan(0.18);

      expect(Number.isFinite(facts!.semiMajorAxisKm) && facts!.semiMajorAxisKm > 0).toBe(true);
      expect(Number.isFinite(facts!.orbitalPeriodDays) && facts!.orbitalPeriodDays > 0).toBe(true);
      expect(Number.isFinite(facts!.eccentricity) && facts!.eccentricity >= 0).toBe(true);
      expect(Number.isFinite(facts!.inclinationDeg) && facts!.inclinationDeg >= 0).toBe(true);
      expect(facts!.rotationLabel.trim().length).toBeGreaterThan(0);
      expect(facts!.inclinationRef.trim().length).toBeGreaterThan(0);
      expectValidAbout(facts!.about, m.id);
    }
  });

  it('marks Triton as retrograde with its JPL SSD period and inclination', () => {
    const triton = moonFactsFor('triton')!;
    expect(triton.retrograde).toBe(true);
    expect(triton.orbitalPeriodDays).toBe(5.877);
    expect(triton.inclinationDeg).toBe(156.865);
  });
});

describe('SPACECRAFT_FACTS (25 Horizons spacecraft)', () => {
  it('covers all 25 SPACECRAFT with ISO launch dates matching manifest start years', () => {
    expect(Object.keys(SPACECRAFT_FACTS).length).toBe(SPACECRAFT.length);
    for (const craft of SPACECRAFT) {
      const facts = spacecraftFactsFor(craft.id);
      expect(facts, `spacecraft facts for ${craft.id}`).not.toBeNull();
      expect(facts!.id).toBe(craft.id);
      expect(facts!.agency.trim().length).toBeGreaterThan(0);
      expect(facts!.launchDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number(facts!.launchDate.slice(0, 4))).toBe(craft.years[0]);
      expect(facts!.status.trim().length).toBeGreaterThan(0);
      expect(facts!.regime.trim().length).toBeGreaterThan(0);
      expectValidAbout(facts!.about, craft.id);
    }
  });

  it('matches verified agency and launch dates for landmark missions', () => {
    expect(spacecraftFactsFor('jwst')?.launchDate).toBe('2021-12-25');
    expect(spacecraftFactsFor('jwst')?.agency).toBe('NASA / ESA / CSA');
    expect(spacecraftFactsFor('artemis-2')?.launchDate).toBe('2026-04-01');
    expect(spacecraftFactsFor('artemis-2')?.status).toContain('2026-04-11');
    expect(spacecraftFactsFor('voyager-1')?.launchDate).toBe('1977-09-05');
    expect(spacecraftFactsFor('voyager-2')?.launchDate).toBe('1977-08-20');
    expect(spacecraftFactsFor('chandrayaan-2')?.agency).toBe('ISRO');
    expect(spacecraftFactsFor('mangalyaan')?.agency).toBe('ISRO');
    expect(spacecraftFactsFor('bepicolombo')?.agency).toBe('ESA / JAXA');
  });
});
