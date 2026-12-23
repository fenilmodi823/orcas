/**
 * Verified physical, orbital, and descriptive facts for the Sun, the eight
 * planets, and Earth's Moon.
 *
 * Sources: NASA Planetary Fact Sheets, JPL Solar System Dynamics (SSD), and
 * IAU WGCCRE 2015 (Archinal et al. 2018 / NAIF pck00011). Radii match
 * `frontend/src/renderer/solar/planets.ts` and `bodies.ts`.
 */

export interface AboutInfo {
  readonly text: string;
  readonly source: string;
}

export interface BodyOrbitFacts {
  readonly semiMajorAxisLabel: string;
  readonly periodLabel: string;
  readonly eccentricity: number;
  readonly inclinationDeg: number;
  readonly periapsisLabel: string;
  readonly apoapsisLabel: string;
  readonly note: string;
}

export interface BodyFacts {
  readonly id: string;
  readonly typeLabel?: string;
  readonly equatorialRadiusKm?: number;
  readonly meanRadiusKm: number;
  readonly polarRadiusKm?: number;
  readonly massKg: number;
  readonly surfaceGravityMs2: number;
  readonly gravityLabel?: string;
  readonly densityGCm3: number;
  readonly rotationPeriodLabel: string;
  readonly axialTiltDeg?: number;
  readonly photosphereK?: number;
  readonly orbit?: BodyOrbitFacts;
  readonly about: AboutInfo;
}

const PLANET_ORBIT_NOTE = 'Mean J2000 heliocentric elements; inclination to the ecliptic (NASA Planetary Fact Sheet / JPL SSD).';
const NASA_SOURCE = 'NASA Science / JPL SSD';

function orbit(
  semiMajorAxisLabel: string,
  periodLabel: string,
  eccentricity: number,
  inclinationDeg: number,
  periapsisLabel: string,
  apoapsisLabel: string,
  note = PLANET_ORBIT_NOTE,
): BodyOrbitFacts {
  return { semiMajorAxisLabel, periodLabel, eccentricity, inclinationDeg, periapsisLabel, apoapsisLabel, note };
}

export const BODY_FACTS: Readonly<Record<string, BodyFacts>> = {
  sun: {
    id: 'sun',
    typeLabel: 'G2V main-sequence star',
    meanRadiusKm: 695_700,
    massKg: 1.98847e30,
    surfaceGravityMs2: 274.0,
    densityGCm3: 1.408,
    rotationPeriodLabel: '25.05 d (equatorial)',
    photosphereK: 5772,
    about: {
      text: 'The Sun is the Solar System’s central G2V main-sequence star, containing 99.86% of its mass. Core hydrogen fusion sustains its 5,772 K photosphere and drives the solar wind that shapes the heliosphere across all planetary orbits.',
      source: NASA_SOURCE,
    },
  },
  mercury: {
    id: 'mercury',
    meanRadiusKm: 2439.4,
    polarRadiusKm: 2438.26,
    massKg: 3.3011e23,
    surfaceGravityMs2: 3.7,
    densityGCm3: 5.427,
    rotationPeriodLabel: '58.65 d',
    axialTiltDeg: 0.034,
    orbit: orbit('0.3871 AU', '87.97 d', 0.2056, 7.005, '0.3075 AU', '0.4667 AU'),
    about: {
      text: 'Mercury is the smallest and innermost planet, orbiting in a 3:2 spin–orbit resonance with the most eccentric path of the eight major planets. Its heavily cratered silicate crust overlies an unusually large iron-rich core spanning roughly 85% of its radius.',
      source: NASA_SOURCE,
    },
  },
  venus: {
    id: 'venus',
    meanRadiusKm: 6051.8,
    polarRadiusKm: 6051.8,
    massKg: 4.8675e24,
    surfaceGravityMs2: 8.87,
    densityGCm3: 5.243,
    rotationPeriodLabel: '243.02 d (retrograde)',
    axialTiltDeg: 177.36,
    orbit: orbit('0.7233 AU', '224.70 d', 0.0068, 3.395, '0.7184 AU', '0.7282 AU'),
    about: {
      text: 'Venus is a rocky planet nearly equal in size to Earth, rotating slowly backwards beneath permanent sulfuric-acid cloud decks. Its dense carbon dioxide atmosphere exerts about 92 bar at the surface and drives a runaway greenhouse effect exceeding 730 K.',
      source: NASA_SOURCE,
    },
  },
  earth: {
    id: 'earth',
    meanRadiusKm: 6371.0084,
    polarRadiusKm: 6356.7519,
    massKg: 5.9722e24,
    surfaceGravityMs2: 9.807,
    densityGCm3: 5.514,
    rotationPeriodLabel: '23.93 h',
    axialTiltDeg: 23.44,
    orbit: orbit('1.0000 AU', '365.26 d', 0.0167, 0.0, '0.9833 AU', '1.0167 AU'),
    about: {
      text: 'Earth is the largest and densest terrestrial planet, with active plate tectonics, a nitrogen–oxygen atmosphere, and global liquid-water oceans. Its dipole magnetosphere deflects the solar wind and shields the surface and near-Earth orbital environment.',
      source: NASA_SOURCE,
    },
  },
  mars: {
    id: 'mars',
    meanRadiusKm: 3389.5,
    polarRadiusKm: 3376.2,
    massKg: 6.4171e23,
    surfaceGravityMs2: 3.721,
    densityGCm3: 3.933,
    rotationPeriodLabel: '24.62 h',
    axialTiltDeg: 25.19,
    orbit: orbit('1.5237 AU', '686.98 d', 0.0934, 1.85, '1.3814 AU', '1.6660 AU'),
    about: {
      text: 'Mars is a cold desert world with a thin carbon dioxide atmosphere, seasonal polar ice caps, and iron-oxide-rich regolith. Ancient valley networks, Olympus Mons, and Valles Marineris record a wetter and volcanically active early history.',
      source: NASA_SOURCE,
    },
  },
  jupiter: {
    id: 'jupiter',
    meanRadiusKm: 69_911,
    polarRadiusKm: 66_854,
    massKg: 1.8982e27,
    surfaceGravityMs2: 24.79,
    gravityLabel: 'Gravity (1-bar eq.)',
    densityGCm3: 1.326,
    rotationPeriodLabel: '9.93 h',
    axialTiltDeg: 3.13,
    orbit: orbit('5.2044 AU', '11.86 yr', 0.0489, 1.303, '4.9501 AU', '5.4588 AU'),
    about: {
      text: 'Jupiter is the most massive planet in the Solar System, exceeding twice the combined mass of all other planets. Rapid 9.9-hour rotation organizes its hydrogen–helium atmosphere into alternating cloud bands and long-lived anticyclones such as the Great Red Spot.',
      source: NASA_SOURCE,
    },
  },
  saturn: {
    id: 'saturn',
    meanRadiusKm: 58_232,
    polarRadiusKm: 54_364,
    massKg: 5.6834e26,
    surfaceGravityMs2: 10.44,
    gravityLabel: 'Gravity (1-bar eq.)',
    densityGCm3: 0.687,
    rotationPeriodLabel: '10.66 h',
    axialTiltDeg: 26.73,
    orbit: orbit('9.5826 AU', '29.45 yr', 0.0565, 2.485, '9.0412 AU', '10.1238 AU'),
    about: {
      text: 'Saturn is a rapidly rotating gas giant with the lowest mean density of any planet, less than liquid water. Its extensive icy ring system and diverse retinue of moons—including haze-shrouded Titan and plume-bearing Enceladus—were surveyed in detail by Cassini.',
      source: NASA_SOURCE,
    },
  },
  uranus: {
    id: 'uranus',
    meanRadiusKm: 25_362,
    polarRadiusKm: 24_973,
    massKg: 8.681e25,
    surfaceGravityMs2: 8.87,
    gravityLabel: 'Gravity (1-bar eq.)',
    densityGCm3: 1.27,
    rotationPeriodLabel: '17.24 h (retrograde)',
    axialTiltDeg: 97.77,
    orbit: orbit('19.191 AU', '84.02 yr', 0.0472, 0.773, '18.286 AU', '20.096 AU'),
    about: {
      text: 'Uranus is an ice giant whose interior consists mainly of water, ammonia, and methane ices beneath a hydrogen–helium envelope. Its 97.8° axial tilt causes it to roll nearly sideways along its 84-year orbit, driving extreme 42-year polar seasons.',
      source: NASA_SOURCE,
    },
  },
  neptune: {
    id: 'neptune',
    meanRadiusKm: 24_622,
    polarRadiusKm: 24_341,
    massKg: 1.0241e26,
    surfaceGravityMs2: 11.15,
    gravityLabel: 'Gravity (1-bar eq.)',
    densityGCm3: 1.638,
    rotationPeriodLabel: '16.11 h',
    axialTiltDeg: 28.32,
    orbit: orbit('30.069 AU', '164.79 yr', 0.0086, 1.77, '29.811 AU', '30.327 AU'),
    about: {
      text: 'Neptune is the outermost known major planet and the first discovered through mathematical prediction in 1846. Strong internal heat drives supersonic winds exceeding 2,000 km/h across its methane-tinted atmosphere, orbited by the large retrograde moon Triton.',
      source: NASA_SOURCE,
    },
  },
  moon: {
    id: 'moon',
    equatorialRadiusKm: 1738.1,
    meanRadiusKm: 1737.4,
    polarRadiusKm: 1736.0,
    massKg: 7.346e22,
    surfaceGravityMs2: 1.62,
    densityGCm3: 3.344,
    rotationPeriodLabel: '27.32 d (tidally locked)',
    axialTiltDeg: 6.68,
    orbit: orbit(
      '384,400 km',
      '27.322 d',
      0.0549,
      5.145,
      '362,600 km',
      '405,400 km',
      'Mean geocentric lunar orbit; inclination to the ecliptic (NASA Moon Fact Sheet / JPL SSD).',
    ),
    about: {
      text: 'Earth’s Moon is the fifth-largest satellite in the Solar System and the largest relative to its host planet. Tidally locked in synchronous rotation, it stabilizes Earth’s axial tilt, drives ocean tides, and preserves ancient basaltic maria and cratered highlands.',
      source: NASA_SOURCE,
    },
  },
};

/** Look up verified physical and orbital facts for the Sun, a planet, or Earth's Moon. */
export function bodyFactsFor(id: string): BodyFacts | null {
  if (!Object.hasOwn(BODY_FACTS, id)) return null;
  return BODY_FACTS[id] ?? null;
}
