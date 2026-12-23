/**
 * Verified physical, orbital, and descriptive facts for the 19 major moons
 * carried in the JPL Horizons export (`frontend/src/renderer/solar/moons.ts`).
 *
 * Sources: JPL Solar System Dynamics (Planetary Satellite Physical Parameters
 * & Mean Orbital Parameters) and IAU WGCCRE 2015 (Archinal et al. 2018 /
 * NAIF pck00011).
 */

import type { AboutInfo } from './body-facts.js';

export interface MoonFacts {
  readonly id: string;
  readonly meanRadiusKm: number;
  readonly massKg: number;
  readonly surfaceGravityMs2: number;
  readonly densityGCm3: number;
  readonly rotationLabel: string;
  readonly semiMajorAxisKm: number;
  readonly orbitalPeriodDays: number;
  readonly retrograde?: boolean;
  readonly eccentricity: number;
  readonly inclinationDeg: number;
  readonly inclinationRef: string;
  readonly about: AboutInfo;
}

const SOURCE = 'NASA Science / JPL SSD';
const LAPLACE = 'Laplace plane';

interface MoonInput {
  readonly id: string;
  readonly meanRadiusKm: number;
  readonly massKg: number;
  readonly surfaceGravityMs2: number;
  readonly densityGCm3: number;
  readonly semiMajorAxisKm: number;
  readonly orbitalPeriodDays: number;
  readonly eccentricity: number;
  readonly inclinationDeg: number;
  readonly text: string;
  readonly retrograde?: boolean;
  readonly inclinationRef?: string;
}

function entry(m: MoonInput): readonly [string, MoonFacts] {
  return [
    m.id,
    {
      id: m.id,
      meanRadiusKm: m.meanRadiusKm,
      massKg: m.massKg,
      surfaceGravityMs2: m.surfaceGravityMs2,
      densityGCm3: m.densityGCm3,
      rotationLabel: `Tidally locked (${m.orbitalPeriodDays.toFixed(3)} d)`,
      semiMajorAxisKm: m.semiMajorAxisKm,
      orbitalPeriodDays: m.orbitalPeriodDays,
      ...(m.retrograde ? { retrograde: true } : {}),
      eccentricity: m.eccentricity,
      inclinationDeg: m.inclinationDeg,
      inclinationRef: m.inclinationRef ?? LAPLACE,
      about: { text: m.text, source: SOURCE },
    },
  ];
}

export const MOON_FACTS: Readonly<Record<string, MoonFacts>> = Object.fromEntries([
  entry({
    id: 'phobos', meanRadiusKm: 11.08, massKg: 1.0659e16, surfaceGravityMs2: 0.0057, densityGCm3: 1.872,
    semiMajorAxisKm: 9376, orbitalPeriodDays: 0.319, eccentricity: 0.0151, inclinationDeg: 1.075,
    text: 'Phobos is the larger and inner moon of Mars, orbiting faster than Mars rotates so it rises in the west and sets in the east. Dominated by the 9 km Stickney crater, tidal drag is gradually drawing its low orbit inward toward Mars.',
  }),
  entry({
    id: 'deimos', meanRadiusKm: 6.2, massKg: 1.4762e15, surfaceGravityMs2: 0.003, densityGCm3: 1.471,
    semiMajorAxisKm: 23_458, orbitalPeriodDays: 1.263, eccentricity: 0.0002, inclinationDeg: 1.788,
    text: 'Deimos is the smaller and outer Martian moon, following a nearly circular equatorial orbit outside synchronous altitude. Its dark, low-density surface is blanketed by fine regolith that softens the rims of its impact craters.',
  }),
  entry({
    id: 'io', meanRadiusKm: 1821.6, massKg: 8.9319e22, surfaceGravityMs2: 1.796, densityGCm3: 3.528,
    semiMajorAxisKm: 421_800, orbitalPeriodDays: 1.769, eccentricity: 0.0041, inclinationDeg: 0.036,
    text: 'Io is the innermost Galilean moon of Jupiter and the most volcanically active world in the Solar System. Tidal heating driven by its 1:2:4 Laplace resonance with Europa and Ganymede powers hundreds of silicate vents and sulfur plumes.',
  }),
  entry({
    id: 'europa', meanRadiusKm: 1560.8, massKg: 4.7998e22, surfaceGravityMs2: 1.315, densityGCm3: 3.013,
    semiMajorAxisKm: 671_100, orbitalPeriodDays: 3.551, eccentricity: 0.0094, inclinationDeg: 0.466,
    text: 'Europa is an ice-encrusted Galilean moon whose smooth, fractured water-ice shell shows very few impact craters. Magnetic induction measurements from Galileo indicate a global salty liquid-water ocean beneath the ice in contact with a rocky seafloor.',
  }),
  entry({
    id: 'ganymede', meanRadiusKm: 2631.2, massKg: 1.4819e23, surfaceGravityMs2: 1.428, densityGCm3: 1.942,
    semiMajorAxisKm: 1_070_400, orbitalPeriodDays: 7.155, eccentricity: 0.0013, inclinationDeg: 0.177,
    text: 'Ganymede is the largest moon in the Solar System, exceeding the diameter of Mercury, and the only moon known to generate its own intrinsic dipole magnetic field. Its surface alternates between ancient dark cratered terrains and lighter grooved icy plains.',
  }),
  entry({
    id: 'callisto', meanRadiusKm: 2410.3, massKg: 1.0759e23, surfaceGravityMs2: 1.236, densityGCm3: 1.834,
    semiMajorAxisKm: 1_882_700, orbitalPeriodDays: 16.689, eccentricity: 0.0074, inclinationDeg: 0.192,
    text: 'Callisto is the outermost Galilean moon and orbits outside Jupiter’s strongest radiation belts. Its ancient, heavily cratered mixture of rock and ice preserves multi-ring impact basins such as Valhalla and shows minimal tectonic resurfacing.',
  }),
  entry({
    id: 'mimas', meanRadiusKm: 198.2, massKg: 3.7493e19, surfaceGravityMs2: 0.064, densityGCm3: 1.15,
    semiMajorAxisKm: 185_539, orbitalPeriodDays: 0.942, eccentricity: 0.0196, inclinationDeg: 1.574,
    text: 'Mimas is Saturn’s innermost major moon, dominated by the 130 km Herschel crater spanning a third of its diameter. Its 2:1 orbital resonance clears the Cassini Division between Saturn’s A and B rings.',
  }),
  entry({
    id: 'enceladus', meanRadiusKm: 252.1, massKg: 1.0802e20, surfaceGravityMs2: 0.113, densityGCm3: 1.608,
    semiMajorAxisKm: 238_042, orbitalPeriodDays: 1.37, eccentricity: 0.0047, inclinationDeg: 0.009,
    text: 'Enceladus is a bright, ice-covered moon of Saturn whose south-polar fractures vent plumes of water vapor, ice grains, and organic compounds into Saturn’s E ring. Cassini gravity and plume analyses point to a global subsurface ocean warmed by tidal flexure.',
  }),
  entry({
    id: 'tethys', meanRadiusKm: 531.0, massKg: 6.1745e20, surfaceGravityMs2: 0.146, densityGCm3: 0.985,
    semiMajorAxisKm: 294_672, orbitalPeriodDays: 1.888, eccentricity: 0.0001, inclinationDeg: 1.091,
    text: 'Tethys is a mid-sized Saturnian moon composed almost entirely of water ice, giving it a mean density slightly below liquid water. Its surface is scarred by the 450 km Odysseus basin and Ithaca Chasma, a rift valley stretching roughly 2,000 km.',
  }),
  entry({
    id: 'dione', meanRadiusKm: 561.4, massKg: 1.0955e21, surfaceGravityMs2: 0.232, densityGCm3: 1.476,
    semiMajorAxisKm: 377_415, orbitalPeriodDays: 2.737, eccentricity: 0.0022, inclinationDeg: 0.028,
    text: 'Dione is a dense icy moon of Saturn with a substantial rocky core and bright tectonic ice cliffs crossing its trailing hemisphere. It orbits in a 1:2 mean-motion resonance with Enceladus and shares its orbit with the Trojan moons Helene and Polydeuces.',
  }),
  entry({
    id: 'rhea', meanRadiusKm: 763.5, massKg: 2.3065e21, surfaceGravityMs2: 0.264, densityGCm3: 1.237,
    semiMajorAxisKm: 527_068, orbitalPeriodDays: 4.518, eccentricity: 0.001, inclinationDeg: 0.331,
    text: 'Rhea is Saturn’s second-largest moon, an ancient, heavily cratered body of roughly three-quarters water ice and one-quarter rock. Bright wispy fracture scarps cut across its darker trailing hemisphere alongside a tenuous oxygen–carbon-dioxide exosphere.',
  }),
  entry({
    id: 'titan', meanRadiusKm: 2574.7, massKg: 1.3452e23, surfaceGravityMs2: 1.352, densityGCm3: 1.88,
    semiMajorAxisKm: 1_221_865, orbitalPeriodDays: 15.945, eccentricity: 0.0288, inclinationDeg: 0.306,
    text: 'Titan is Saturn’s largest moon and the only Solar System satellite with a dense nitrogen-rich atmosphere, exerting 1.45 bar at the surface. Under its orange photochemical haze, liquid methane and ethane carve rivers and fill polar seas surveyed by Cassini–Huygens.',
  }),
  entry({
    id: 'iapetus', meanRadiusKm: 734.5, massKg: 1.8056e21, surfaceGravityMs2: 0.223, densityGCm3: 1.089,
    semiMajorAxisKm: 3_560_854, orbitalPeriodDays: 79.33, eccentricity: 0.0283, inclinationDeg: 7.57,
    text: 'Iapetus orbits far from Saturn on an inclined path and displays a striking two-tone dichotomy between its dark leading hemisphere and bright icy trailing face. A 20 km-high equatorial mountain ridge wraps more than halfway around its circumference.',
  }),
  entry({
    id: 'miranda', meanRadiusKm: 235.8, massKg: 6.4e19, surfaceGravityMs2: 0.077, densityGCm3: 1.17,
    semiMajorAxisKm: 129_900, orbitalPeriodDays: 1.413, eccentricity: 0.0013, inclinationDeg: 4.338,
    text: 'Miranda is the smallest and innermost of Uranus’s five major moons, displaying some of the most extreme tectonic terrain in the Solar System. Voyager 2 imaged giant chevron-shaped coronae and Verona Rupes, an ice cliff roughly 20 km tall.',
  }),
  entry({
    id: 'ariel', meanRadiusKm: 578.9, massKg: 1.251e21, surfaceGravityMs2: 0.249, densityGCm3: 1.54,
    semiMajorAxisKm: 190_900, orbitalPeriodDays: 2.52, eccentricity: 0.0012, inclinationDeg: 0.041,
    text: 'Ariel is the brightest and most geologically resurfaced of Uranus’s major moons, crisscrossed by deep interconnected canyons and smooth icy plains. Its composition is roughly equal parts water ice and silicate rock, shaped by past tidal heating.',
  }),
  entry({
    id: 'umbriel', meanRadiusKm: 584.7, massKg: 1.275e21, surfaceGravityMs2: 0.25, densityGCm3: 1.52,
    semiMajorAxisKm: 266_000, orbitalPeriodDays: 4.144, eccentricity: 0.0039, inclinationDeg: 0.128,
    text: 'Umbriel is the darkest of Uranus’s major moons, preserving an ancient, heavily cratered surface with little evidence of recent resurfacing. One of its few bright landmarks is the high-albedo ring of frost lining the floor of Wunda crater.',
  }),
  entry({
    id: 'titania', meanRadiusKm: 788.9, massKg: 3.4e21, surfaceGravityMs2: 0.365, densityGCm3: 1.65,
    semiMajorAxisKm: 436_300, orbitalPeriodDays: 8.706, eccentricity: 0.0011, inclinationDeg: 0.079,
    text: 'Titania is the largest moon of Uranus and the eighth-largest in the Solar System, built from roughly equal amounts of ice and rock. Massive fault canyons such as Messina Chasma stretch over 1,500 km across its cratered crust.',
  }),
  entry({
    id: 'oberon', meanRadiusKm: 761.4, massKg: 3.076e21, surfaceGravityMs2: 0.354, densityGCm3: 1.66,
    semiMajorAxisKm: 583_500, orbitalPeriodDays: 13.463, eccentricity: 0.0014, inclinationDeg: 0.068,
    text: 'Oberon is the outermost and second-largest major moon of Uranus, orbiting largely outside the planet’s magnetosphere. Its dark, reddish, heavily cratered surface features dark-floored basins like Hamlet and a limb mountain rising roughly 11 km.',
  }),
  entry({
    id: 'triton', meanRadiusKm: 1352.6, massKg: 2.139e22, surfaceGravityMs2: 0.779, densityGCm3: 2.061,
    semiMajorAxisKm: 354_759, orbitalPeriodDays: 5.877, retrograde: true, eccentricity: 0.000016, inclinationDeg: 156.865,
    inclinationRef: 'Neptune’s equator',
    text: 'Triton is Neptune’s largest moon and the only large Solar System satellite in a retrograde orbit, pointing to capture from the Kuiper Belt. Voyager 2 revealed active nitrogen geysers, cantaloupe-textured terrain, and a thin nitrogen–methane atmosphere.',
  }),
]);

/** Look up verified physical and orbital facts for one of the 19 major moons. */
export function moonFactsFor(id: string): MoonFacts | null {
  if (!Object.hasOwn(MOON_FACTS, id)) return null;
  return MOON_FACTS[id] ?? null;
}
