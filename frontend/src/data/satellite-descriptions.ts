import type { AboutInfo } from './body-facts.js';
import { ObjType, OrbitClass, type ObjectMeta } from './catalog-types.js';
import { DEBRIS_FAMILIES, type DebrisFamilyId } from './debris-families.js';
import { CURATED_SATELLITES } from './satellite-curated.js';
import { decodeLaunchSite, decodeOpsStatus, decodeOwner } from './satcat-codes.js';

/**
 * Tiered, source-attributed descriptions for Earth-orbiting catalogue objects:
 *   - Tier 1: Curated individual satellites (`CURATED_SATELLITES`, by NORAD ID)
 *   - Tier 2: Documented historical breakup clouds (Debris only) and major
 *     constellations (Payload / Unknown payloads only — never debris or R/B)
 *   - Tier 3: Factual single-sentence CelesTrak SATCAT summary for remaining
 *     payloads with `owner` or `launchDate`
 *   - Omitted (`null`): Generic debris, rocket bodies, `TBA` objects, unknown
 *     non-constellation objects, and payloads lacking SATCAT owner/launch facts.
 */

const ODPO_SOURCE = 'NASA ODPO / Space-Track';
const TBA_PATTERN = /^TBA\b/i;
const DEBRIS_OR_RB_NAME = /\b(?:DEB|R\/B)\b/i;

const BREAKUP_CLOUD_ABOUT: Readonly<Record<DebrisFamilyId, AboutInfo>> = {
  'fengyun-1c': {
    text: 'Tracked debris fragment from the 11 January 2007 Chinese kinetic anti-satellite test that destroyed the Fengyun-1C weather satellite near 865 km altitude. The event created over 3,500 catalogued fragments, many remaining in long-lived polar orbits.',
    source: ODPO_SOURCE,
  },
  'iridium-cosmos-2009': {
    text: 'Tracked debris fragment from the 10 February 2009 hypervelocity collision between operational Iridium 33 and defunct Cosmos 2251 near 789 km altitude. The impact was the first confirmed satellite-to-satellite collision in orbit and generated over 1,800 catalogued fragments.',
    source: ODPO_SOURCE,
  },
  'cosmos-1408': {
    text: 'Tracked debris fragment from the 15 November 2021 Russian kinetic anti-satellite test that destroyed the defunct Cosmos 1408 satellite near 480 km altitude. The breakup produced more than 1,500 catalogued fragments across low Earth orbit.',
    source: ODPO_SOURCE,
  },
};

interface ConstellationRule {
  readonly pattern: RegExp;
  readonly about: AboutInfo;
}

function rule(pattern: RegExp, text: string, source: string): ConstellationRule {
  return { pattern, about: { text, source } };
}

const CONSTELLATION_RULES: readonly ConstellationRule[] = [
  rule(
    /\bSTARLINK\b/i,
    'SpaceX low-Earth-orbit broadband communications satellite in the Starlink constellation. Spacecraft use phased-array antennas and optical inter-satellite links to deliver low-latency internet connectivity.',
    'SpaceX / CelesTrak',
  ),
  rule(
    /\bONEWEB\b/i,
    'Eutelsat OneWeb low-Earth-orbit broadband satellite operating in near-polar planes near 1,200 km altitude. The constellation provides global enterprise, aviation, maritime, and government connectivity.',
    'Eutelsat OneWeb',
  ),
  rule(
    /\bIRIDIUM\b/i,
    'Member of the Iridium low-Earth-orbit mobile voice and data constellation in 86.4° near-polar planes. Inter-satellite crosslinks route L-band communications globally, including over oceans and polar regions.',
    'Iridium Communications',
  ),
  rule(
    /\b(?:GPS|NAVSTAR)\b/i,
    'U.S. Space Force Global Positioning System navigation satellite in medium Earth orbit near 20,200 km altitude. Onboard atomic clocks and L-band broadcasts supply global positioning, navigation, and timing services.',
    'U.S. Space Force / GPS.gov',
  ),
  rule(
    /\bGLONASS\b/i,
    'Russian GLONASS global navigation satellite orbiting in medium Earth orbit near 19,100 km altitude. Part of Russia’s three-plane constellation supplying global positioning, navigation, and timing signals.',
    'Roscosmos / IAC PNT',
  ),
  rule(
    /^GSAT\d|^GALILEO\b/i,
    'European Galileo global navigation satellite operating in medium Earth orbit near 23,222 km altitude. Managed by ESA and EUSPA, the constellation delivers civil positioning, timing, and search-and-rescue services.',
    'ESA / EUSPA',
  ),
  rule(
    /\bBEIDOU\b/i,
    'Chinese BeiDou Navigation Satellite System spacecraft providing regional and global positioning, navigation, and timing. The multi-orbit architecture spans medium Earth, geostationary, and inclined geosynchronous orbits.',
    'CSNO / BeiDou',
  ),
  rule(
    /\bQZS[\s-]\d|\bMICHIBIKI\b/i,
    'Japanese Quasi-Zenith Satellite System (Michibiki) navigation satellite augmenting GPS across Japan and Asia-Oceania. Spacecraft operate in inclined geosynchronous and geostationary orbits for high-elevation urban coverage.',
    'Cabinet Office of Japan / JAXA',
  ),
  rule(
    /\bIRNSS\b|\bNVS[\s-]\d/i,
    'Indian Navigation with Indian Constellation (NavIC / IRNSS) satellite providing regional positioning and timing over India and surrounding waters from geostationary and inclined geosynchronous orbits.',
    'ISRO',
  ),
  rule(
    /\bKUIPER\b/i,
    'Amazon Project Kuiper low-Earth-orbit broadband satellite built to provide high-speed, low-latency internet connectivity from circular LEO shells near 590–630 km altitude.',
    'Amazon / CelesTrak',
  ),
  rule(
    /\b(?:QIANFAN|G60)\b/i,
    'Member of China’s Qianfan (G60) low-Earth-orbit broadband megaconstellation operated by SpaceSail. Spacecraft are deployed into polar and inclined LEO shells for global communications coverage.',
    'SpaceSail / CelesTrak',
  ),
  rule(
    /\b(?:FLOCK|SKYSAT|(?:SUPER)?DOVE)\b/i,
    'Planet Labs Earth-observation satellite capturing frequent optical imagery of Earth’s landmass from sun-synchronous orbit. The fleet supports daily change detection across agriculture, forestry, and mapping.',
    'Planet Labs',
  ),
  rule(
    /\bLEMUR\b/i,
    'Spire Global Lemur nanosatellite operating in low Earth orbit for maritime AIS tracking, aviation ADS-B monitoring, and GNSS radio-occultation atmospheric profiling.',
    'Spire Global',
  ),
  rule(
    /\bGLOBALSTAR\b/i,
    'Globalstar low-Earth-orbit communications satellite orbiting near 1,414 km altitude at 52° inclination. The constellation relays satellite voice, IoT, and emergency messaging traffic through regional ground gateways.',
    'Globalstar',
  ),
  rule(
    /\bORBCOMM\b/i,
    'Orbcomm low-Earth-orbit machine-to-machine communications satellite relaying short-burst IoT telemetry, asset tracking, and maritime AIS messages globally.',
    'Orbcomm',
  ),
  rule(
    /\bSENTINEL[\s-](?:1[A-D]?|2[A-D]?|3[A-D]?|5P)\b/i,
    'European Copernicus Sentinel Earth-observation satellite developed by ESA for continuous environmental monitoring, providing open-access radar, multispectral optical, ocean-colour, and atmospheric data.',
    'ESA / Copernicus',
  ),
  rule(
    /\bMETEOSAT\b|\bMSG[\s-]\d|\bMTG[\s-][IS]/i,
    'EUMETSAT geostationary meteorological satellite positioned over Europe and Africa. It supplies rapid-repeat multispectral imagery and atmospheric soundings for operational weather forecasting and climate monitoring.',
    'EUMETSAT / ESA',
  ),
  rule(
    /\bGOES\b/i,
    'NOAA Geostationary Operational Environmental Satellite providing continuous weather imagery, atmospheric monitoring, and space-weather observations over the Western Hemisphere.',
    'NOAA / NASA',
  ),
  rule(
    /^NOAA[\s-]/i,
    'NOAA polar-orbiting environmental satellite supplying global atmospheric soundings, cloud imagery, and surface measurements for numerical weather prediction and climate monitoring.',
    'NOAA',
  ),
  rule(
    /\b(?:INTELSAT|EUTELSAT|INMARSAT)\b|\bSES[\s-]\d/i,
    'Commercial geostationary communications satellite relaying broadcast video, broadband connectivity, and enterprise data links across regional and global footprints.',
    'Operator / CelesTrak',
  ),
];

function breakupAbout(object: ObjectMeta): AboutInfo | null {
  for (const family of DEBRIS_FAMILIES) {
    if (family.launchPrefixes.some((prefix) => object.objectId.startsWith(prefix))) {
      return BREAKUP_CLOUD_ABOUT[family.id];
    }
  }
  return null;
}

function constellationAbout(name: string): AboutInfo | null {
  const trimmed = name.trim();
  for (const entry of CONSTELLATION_RULES) {
    if (entry.pattern.test(trimmed)) return entry.about;
  }
  return null;
}

function orbitPhrase(orbitClass: OrbitClass): string | null {
  switch (orbitClass) {
    case OrbitClass.LEO:
      return 'in low Earth orbit';
    case OrbitClass.MEO:
      return 'in medium Earth orbit';
    case OrbitClass.GEO:
      return 'in geosynchronous orbit';
    case OrbitClass.HEO:
      return 'in high Earth orbit';
    case OrbitClass.Unknown:
      return null;
  }
}

function payloadLead(opsStatusCode: string | null): string {
  const raw = opsStatusCode?.trim() ?? '';
  if (!raw) return 'Payload';
  const decoded = decodeOpsStatus(raw);
  if (decoded === 'Unknown') return 'Payload';
  if (decoded === raw) return `Payload (status ${raw})`;
  return `${decoded} payload`;
}

function satcatSummaryAbout(object: ObjectMeta): AboutInfo | null {
  const owner = object.owner?.trim() ?? '';
  const launchDate = object.launchDate?.trim() ?? '';
  if (!owner && !launchDate) return null;

  const launchSite = object.launchSite?.trim() ?? '';
  const lead = payloadLead(object.opsStatusCode);
  const orbit = orbitPhrase(object.orbitClass);
  const ownerClause = owner ? `attributed to ${decodeOwner(owner)}` : null;

  let launchClause: string | null = null;
  if (launchDate && launchSite) {
    launchClause = `launched ${launchDate} from ${decodeLaunchSite(launchSite)}`;
  } else if (launchDate) {
    launchClause = `launched ${launchDate}`;
  } else if (launchSite) {
    launchClause = `launched from ${decodeLaunchSite(launchSite)}`;
  }

  const head = [lead, orbit, ownerClause].filter((part): part is string => part !== null).join(' ');
  const text = launchClause
    ? `${head}${orbit || ownerClause ? ', ' : ' '}${launchClause}.`
    : `${head}.`;
  return { text, source: 'CelesTrak SATCAT' };
}

/** Resolve a tiered, source-attributed description for an Earth-orbiting object, or `null` when omitted. */
export function satelliteAbout(object: ObjectMeta): AboutInfo | null {
  if (TBA_PATTERN.test(object.name.trim())) return null;

  if (Object.hasOwn(CURATED_SATELLITES, object.norad)) {
    return CURATED_SATELLITES[object.norad] ?? null;
  }

  if (object.type === ObjType.Debris) return breakupAbout(object);
  if (object.type === ObjType.RocketBody) return null;

  if (
    (object.type === ObjType.Payload || object.type === ObjType.Unknown) &&
    !DEBRIS_OR_RB_NAME.test(object.name)
  ) {
    const constellation = constellationAbout(object.name);
    if (constellation) return constellation;
  }

  if (object.type !== ObjType.Payload) return null;
  return satcatSummaryAbout(object);
}
