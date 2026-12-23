import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALIASES } from './aliases.js';
import { ObjType, OrbitClass, type ObjectMeta } from './catalog-types.js';
import { CURATED_SATELLITES } from './satellite-curated.js';
import { satelliteAbout } from './satellite-descriptions.js';

interface TestObjectOverrides {
  readonly norad?: string;
  readonly name?: string;
  readonly objectId?: string;
  readonly type?: ObjType;
  readonly orbitClass?: OrbitClass;
  readonly owner?: string | null;
  readonly launchDate?: string | null;
  readonly launchSite?: string | null;
  readonly opsStatusCode?: string | null;
  readonly rcsM2?: number | null;
}

function makeObject(overrides: TestObjectOverrides = {}): ObjectMeta {
  const norad = overrides.norad ?? '99999';
  const name = overrides.name ?? 'TEST SAT';
  const objectId = overrides.objectId ?? '2024-001A';
  return {
    norad: norad as ObjectMeta['norad'],
    name,
    objectId,
    type: overrides.type ?? ObjType.Payload,
    orbitClass: overrides.orbitClass ?? OrbitClass.LEO,
    isActive: true,
    sourceType: 'real',
    source: 'spacetrack-gp',
    epochMs: Date.UTC(2026, 11, 21),
    owner: overrides.owner ?? null,
    launchDate: overrides.launchDate ?? null,
    launchSite: overrides.launchSite ?? null,
    opsStatusCode: overrides.opsStatusCode ?? null,
    rcsM2: overrides.rcsM2 ?? null,
    record: {
      OBJECT_NAME: name,
      OBJECT_ID: objectId,
      EPOCH: '2026-12-21T00:00:00Z',
      MEAN_MOTION: 15.0,
      ECCENTRICITY: 0.001,
      INCLINATION: 51.6,
      RA_OF_ASC_NODE: 0,
      ARG_OF_PERICENTER: 0,
      MEAN_ANOMALY: 0,
      EPHEMERIS_TYPE: 0,
      CLASSIFICATION_TYPE: 'U',
      NORAD_CAT_ID: norad,
      ELEMENT_SET_NO: 999,
      REV_AT_EPOCH: 1,
      BSTAR: 0,
      MEAN_MOTION_DOT: 0,
      MEAN_MOTION_DDOT: 0,
    },
  };
}

describe('Tier 1 curated satellites (CURATED_SATELLITES)', () => {
  it('covers every 3D-modelled Earth satellite in scripts/models/models.config.json', () => {
    const configPath = resolve(process.cwd(), '../scripts/models/models.config.json');
    const raw = JSON.parse(readFileSync(configPath, 'utf8')) as ReadonlyArray<{
      readonly id: string;
      readonly key: { readonly kind: string; readonly norad?: string };
    }>;
    const modelledNorads = raw
      .filter((m) => m.key.kind === 'norad' && typeof m.key.norad === 'string')
      .map((m) => m.key.norad as string);

    expect(modelledNorads.length).toBeGreaterThanOrEqual(25);
    for (const norad of modelledNorads) {
      expect(Object.hasOwn(CURATED_SATELLITES, norad), `missing curated NORAD ${norad}`).toBe(true);
    }
  });

  it('covers every aliased Earth satellite NORAD ID in aliases.ts', () => {
    const aliasedNorads = [...ALIASES.keys()].filter((k) => /^\d+$/.test(k));
    expect(aliasedNorads.length).toBeGreaterThanOrEqual(18);
    for (const norad of aliasedNorads) {
      expect(Object.hasOwn(CURATED_SATELLITES, norad), `missing aliased NORAD ${norad}`).toBe(true);
    }
  });

  it('covers notable landmark satellites and formats all Tier 1 entries cleanly', () => {
    const landmarks = [
      '25544', '20580', '48274', '25867', '33053', '37849', '43013', '54234',
      '43435', '38358', '28485', '27424', '28376', '25994', '39574', '40059',
      '40482', '40483', '40484', '40485', '29108', '29107', '29479', '30580',
      '30797', '30798', '33105', '46984', '66514', '39070', '39504', '42915',
      '25682', '39084', '49260', '43613', '41866', '51850', '60133', '5',
      '24946', '22675',
    ];
    for (const norad of landmarks) {
      const entry = CURATED_SATELLITES[norad];
      expect(entry, `missing landmark NORAD ${norad}`).toBeDefined();
      expect(entry!.text.trim().length, `${norad} text length`).toBeGreaterThan(60);
      expect(entry!.text.trim().endsWith('.'), `${norad} ends with period`).toBe(true);
      expect(entry!.source.trim().length, `${norad} source`).toBeGreaterThan(2);
    }
  });

  it('prioritizes Tier 1 over Tier 2 constellation rules for curated craft', () => {
    const iss = satelliteAbout(makeObject({ norad: '25544', name: 'ISS (ZARYA)' }));
    expect(iss?.text).toContain('1998');
    expect(iss?.source).toContain('NASA');

    const iridium33 = satelliteAbout(makeObject({ norad: '24946', name: 'IRIDIUM 33', objectId: '1997-051C' }));
    expect(iridium33?.text).toContain('2009');
    expect(iridium33?.text).toContain('Cosmos 2251');

    const goes16 = satelliteAbout(makeObject({ norad: '41866', name: 'GOES 16' }));
    expect(goes16?.text).toContain('GOES-R');

    const noaa20 = satelliteAbout(makeObject({ norad: '43013', name: 'NOAA 20' }));
    expect(noaa20?.text).toContain('Joint Polar Satellite System');
  });

  it('guards against prototype property names', () => {
    expect(satelliteAbout(makeObject({ norad: 'toString', name: 'RANDOM SAT' }))).toBeNull();
  });
});

describe('Tier 2 breakup debris clouds', () => {
  it('describes fragments from all 3 documented historical breakup clouds', () => {
    const fy = satelliteAbout(makeObject({ norad: '30167', name: 'FENGYUN 1C DEB', objectId: '1999-025DQ', type: ObjType.Debris }));
    expect(fy?.text).toMatch(/Fengyun-1C/i);
    expect(fy?.text).toContain('2007');
    expect(fy?.source).toContain('NASA ODPO');

    const iridDeb = satelliteAbout(makeObject({ norad: '34001', name: 'IRIDIUM 33 DEB', objectId: '1997-051AB', type: ObjType.Debris }));
    expect(iridDeb?.text).toContain('2009');
    expect(iridDeb?.text).toContain('Iridium 33');

    const cosDeb = satelliteAbout(makeObject({ norad: '34454', name: 'COSMOS 2251 DEB', objectId: '1993-036SX', type: ObjType.Debris }));
    expect(cosDeb?.text).toContain('2009');
    expect(cosDeb?.text).toContain('Cosmos 2251');

    const c1408 = satelliteAbout(makeObject({ norad: '49863', name: 'COSMOS 1408 DEB', objectId: '1982-092C', type: ObjType.Debris }));
    expect(c1408?.text).toContain('2021');
    expect(c1408?.text).toContain('Cosmos 1408');
  });

  it('does not label an intact co-launched payload as breakup debris', () => {
    const iridium27 = satelliteAbout(makeObject({ norad: '24944', name: 'IRIDIUM 27', objectId: '1997-051A', type: ObjType.Payload }));
    expect(iridium27?.text).toContain('Iridium');
    expect(iridium27?.text).not.toMatch(/fragment/i);
  });
});

describe('Tier 2 major constellations', () => {
  const constellationCases: ReadonlyArray<readonly [string, RegExp]> = [
    ['STARLINK-31245', /SpaceX|Starlink/i],
    ['ONEWEB-0456', /OneWeb/i],
    ['IRIDIUM 167', /Iridium/i],
    ['GPS BIII-6  (PRN 28)', /Global Positioning System|GPS/i],
    ['NAVSTAR 81 (USA 319)', /Global Positioning System|GPS/i],
    ['COSMOS 2545 (GLONASS-M)', /GLONASS/i],
    ['GLONASS-K2', /GLONASS/i],
    ['GSAT0224 (GALILEO 28)', /Galileo/i],
    ['GALILEO-PFM', /Galileo/i],
    ['BEIDOU-3 M21', /BeiDou/i],
    ['QZS-4', /Quasi-Zenith|Michibiki/i],
    ['MICHIBIKI-1R', /Quasi-Zenith|Michibiki/i],
    ['IRNSS-1I', /NavIC|IRNSS/i],
    ['NVS-01', /NavIC|IRNSS/i],
    ['KUIPER-00012', /Kuiper/i],
    ['QIANFAN-1', /Qianfan/i],
    ['G60 POLAR 01', /Qianfan|G60/i],
    ['FLOCK 4Y-1', /Planet/i],
    ['SKYSAT-C15', /Planet/i],
    ['DOVE PIONEER', /Planet/i],
    ['LEMUR-2-JOEL', /Spire/i],
    ['GLOBALSTAR M088', /Globalstar/i],
    ['ORBCOMM FM114', /Orbcomm/i],
    ['SENTINEL-1A', /Copernicus|Sentinel/i],
    ['SENTINEL 2A', /Copernicus|Sentinel/i],
    ['SENTINEL-2B', /Copernicus|Sentinel/i],
    ['SENTINEL-3A', /Copernicus|Sentinel/i],
    ['SENTINEL-5P', /Copernicus|Sentinel/i],
    ['METEOSAT-11 (MSG-4)', /EUMETSAT/i],
    ['MSG-3', /EUMETSAT/i],
    ['MTG-I1', /EUMETSAT/i],
    ['GOES 15', /NOAA|Geostationary/i],
    ['NOAA 19', /NOAA/i],
    ['INTELSAT 901', /geostationary communications/i],
    ['SES-17', /geostationary communications/i],
    ['SES 1', /geostationary communications/i],
    ['EUTELSAT 7C', /geostationary communications/i],
    ['INMARSAT-4 F1', /geostationary communications/i],
  ];

  it.each(constellationCases)('matches constellation payload %s', (name, pattern) => {
    const about = satelliteAbout(makeObject({ name, type: ObjType.Payload }));
    expect(about, `expected constellation match for ${name}`).not.toBeNull();
    expect(about!.text).toMatch(pattern);
    expect(about!.source.trim().length).toBeGreaterThan(2);
  });

  it('matches constellation when type is ObjType.Unknown and name is a payload name', () => {
    const about = satelliteAbout(makeObject({ name: 'STARLINK-99999', type: ObjType.Unknown }));
    expect(about?.text).toMatch(/Starlink/i);
  });

  it('does not misclassify Indian GSAT-15 as European Galileo', () => {
    const gsat15 = satelliteAbout(makeObject({
      name: 'GSAT-15',
      type: ObjType.Payload,
      orbitClass: OrbitClass.GEO,
      owner: 'IND',
      launchDate: '2015-11-10',
      launchSite: 'FRGUI',
      opsStatusCode: '+',
    }));
    expect(gsat15?.text).not.toMatch(/Galileo/i);
    expect(gsat15?.source).toBe('CelesTrak SATCAT');
  });

  it('NEVER mislabels debris or rocket bodies as active constellation payloads', () => {
    expect(satelliteAbout(makeObject({ name: 'STARLINK-1007 DEB', type: ObjType.Debris }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'ONEWEB-0100 DEB', type: ObjType.Debris }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'STARLINK R/B', type: ObjType.RocketBody }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'GPS BIIF-1 R/B', type: ObjType.RocketBody }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'STARLINK-1007 DEB', type: ObjType.Unknown }))).toBeNull();
  });
});

describe('Tier 3 factual SATCAT summaries & omission rules', () => {
  it('builds a single factual SATCAT sentence for an uncurated payload with full metadata', () => {
    const about = satelliteAbout(makeObject({
      name: 'CARTOSAT-3',
      type: ObjType.Payload,
      orbitClass: OrbitClass.LEO,
      owner: 'IND',
      launchDate: '2019-11-27',
      launchSite: 'SRILR',
      opsStatusCode: '+',
    }));
    expect(about).toEqual({
      text: 'Operational payload in low Earth orbit attributed to India (IND), launched 2019-11-27 from Satish Dhawan Space Centre, India.',
      source: 'CelesTrak SATCAT',
    });
  });

  it('builds a factual SATCAT sentence when only owner or only launchDate is present', () => {
    const ownerOnly = satelliteAbout(makeObject({
      name: 'CUSTOM SAT A',
      type: ObjType.Payload,
      orbitClass: OrbitClass.GEO,
      owner: 'JPN',
    }));
    expect(ownerOnly).toEqual({
      text: 'Payload in geosynchronous orbit attributed to Japan (JPN).',
      source: 'CelesTrak SATCAT',
    });

    const dateOnly = satelliteAbout(makeObject({
      name: 'CUSTOM SAT B',
      type: ObjType.Payload,
      orbitClass: OrbitClass.Unknown,
      launchDate: '2022-04-01',
    }));
    expect(dateOnly).toEqual({
      text: 'Payload launched 2022-04-01.',
      source: 'CelesTrak SATCAT',
    });

    const heoUnknownStatus = satelliteAbout(makeObject({
      name: 'CUSTOM SAT HEO',
      type: ObjType.Payload,
      orbitClass: OrbitClass.HEO,
      owner: 'US',
      launchSite: 'AFETR',
      opsStatusCode: '?',
    }));
    expect(heoUnknownStatus).toEqual({
      text: 'Payload in high Earth orbit attributed to United States (US), launched from Cape Canaveral / Kennedy, FL.',
      source: 'CelesTrak SATCAT',
    });
  });

  it('passes through unknown SATCAT codes verbatim without inventing labels', () => {
    const about = satelliteAbout(makeObject({
      name: 'CUSTOM SAT C',
      type: ObjType.Payload,
      orbitClass: OrbitClass.MEO,
      owner: 'ACME',
      launchDate: '2025-01-10',
      launchSite: 'CUSTOM',
      opsStatusCode: 'Z',
    }));
    expect(about?.text).toContain('ACME');
    expect(about?.text).toContain('CUSTOM');
    expect(about?.text).toContain('status Z');
    expect(about?.source).toBe('CelesTrak SATCAT');
  });

  it('returns null for generic debris, rocket bodies, TBA objects, unknown objects, and bare payloads', () => {
    const satcatRich = { owner: 'US', launchDate: '2020-05-01', launchSite: 'AFETR', opsStatusCode: '-' };

    expect(satelliteAbout(makeObject({ name: 'SL-16 DEB', objectId: '2010-001B', type: ObjType.Debris, ...satcatRich }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'FALCON 9 R/B', objectId: '2023-050B', type: ObjType.RocketBody, ...satcatRich }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'OBJECT A', objectId: '2024-099A', type: ObjType.Unknown, ...satcatRich }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'TBA - TO BE ASSIGNED', objectId: 'UNKNOWN', type: ObjType.Unknown, ...satcatRich }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'TBA - TO BE ASSIGNED', objectId: 'UNKNOWN', type: ObjType.Payload, ...satcatRich }))).toBeNull();
    expect(satelliteAbout(makeObject({ name: 'BARE PAYLOAD', type: ObjType.Payload, opsStatusCode: '+', launchSite: 'AFETR' }))).toBeNull();
  });
});
