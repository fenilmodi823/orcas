import type { NoradId } from '../data/catalog-types.js';
import { EMPTY_FILTERS, type ObjectFilters } from '../data/object-filters.js';

export type TourStopId =
  | 'iss'
  | 'collision-2009'
  | 'debris-2009-now'
  | 'fengyun-debris'
  | 'cosmos-1408-debris'
  | 'starlink-shell'
  | 'gnss-meo'
  | 'geo-ring'
  | 'jwst-l2'
  | 'parker-solar-probe'
  | 'saturn-system'
  | 'voyager-1';

export interface TourStop {
  readonly id: TourStopId;
  readonly title: string;
  readonly subtitle: string;
  readonly caption: string;
  readonly provenance: string;
  readonly action:
    | { readonly kind: 'norad'; readonly norad: NoradId }
    | { readonly kind: 'body'; readonly bodyId: string; readonly view?: 'nearby' | 'system' }
    | { readonly kind: 'replay-2009' }
    | { readonly kind: 'filters'; readonly filters: ObjectFilters };
}

/**
 * Curated real-data guided tours (Stage 4): every stop composes existing
 * camera, selection, filter, and historical replay primitives with zero
 * synthetic objects and cited provenance (`Rules.md §7`, NASA Eyes §10).
 */
export const TOUR_STOPS: readonly TourStop[] = [
  {
    id: 'iss',
    title: 'International Space Station',
    subtitle: '420 km LEO · 109 m NASA JSC 3D model',
    caption: 'The largest human-built structure in orbit, moving at 7.66 km/s at 51.6° inclination.',
    provenance: 'Live Space-Track GP elements; NASA JSC ISS (D) IGOAL 3D model (orientation approximate).',
    action: { kind: 'norad', norad: '25544' as NoradId },
  },
  {
    id: 'collision-2009',
    title: '2009 Iridium–Cosmos Collision',
    subtitle: '10 Feb 2009 · 788.6 km over Siberia',
    caption: 'Pre-event SGP4 predicted a ~700 m miss (SOCRATES: 584 m), yet the two spacecraft collided at 11.7 km/s.',
    provenance: 'Pre-event Space-Track OMM sets from 9 Feb 2009; Alfano max Pc 9.0 × 10⁻⁴ (20 m HBR, AR 3).',
    action: { kind: 'replay-2009' },
  },
  {
    id: 'debris-2009-now',
    title: '2009 Debris Cloud Today',
    subtitle: 'Surviving fragments of launches 1997-051 & 1993-036',
    caption: 'Over a decade later, hundreds of catalogued fragments from that single collision still cross active LEO shells.',
    provenance: 'Live Space-Track GP catalogue filtered by COSPAR prefixes 1997-051 and 1993-036.',
    action: { kind: 'filters', filters: { ...EMPTY_FILTERS, family: 'iridium-cosmos-2009' } },
  },
  {
    id: 'fengyun-debris',
    title: '2007 Fengyun-1C ASAT Cloud',
    subtitle: 'Sun-synchronous LEO · launch 1999-025',
    caption: 'The 11 Jan 2007 anti-satellite test at ~850 km created the longest-lived debris belt in low Earth orbit.',
    provenance: 'Live Space-Track GP catalogue filtered by COSPAR prefix 1999-025.',
    action: { kind: 'filters', filters: { ...EMPTY_FILTERS, family: 'fengyun-1c' } },
  },
  {
    id: 'cosmos-1408-debris',
    title: '2021 Cosmos 1408 ASAT Cloud',
    subtitle: 'Polar LEO · launch 1982-092',
    caption: 'The 15 Nov 2021 direct-ascent ASAT test at ~480 km scattered hundreds of tracked fragments across polar LEO.',
    provenance: 'Live Space-Track GP catalogue filtered by COSPAR prefix 1982-092.',
    action: { kind: 'filters', filters: { ...EMPTY_FILTERS, family: 'cosmos-1408' } },
  },
  {
    id: 'starlink-shell',
    title: 'Starlink Mega-Constellation',
    subtitle: 'Live SpaceX LEO broadband shell',
    caption: 'SpaceX’s operational broadband constellation populates low Earth orbit across multiple inclination shells around 550 km.',
    provenance: 'Live Space-Track GP catalogue matched by OBJECT_NAME prefix STARLINK.',
    action: { kind: 'filters', filters: { ...EMPTY_FILTERS, constellation: 'starlink' } },
  },
  {
    id: 'gnss-meo',
    title: 'Global Navigation Shells (MEO GNSS)',
    subtitle: '~19,100–23,200 km · GPS, Galileo, GLONASS, BeiDou',
    caption: 'Medium Earth orbit hosts global timing and navigation constellations in 12–14 hour inclined planes.',
    provenance: 'Live Space-Track GP catalogue filtered to active MEO payloads.',
    action: { kind: 'filters', filters: { ...EMPTY_FILTERS, classes: new Set(['meo']), types: new Set(['payload']), active: 'active' } },
  },
  {
    id: 'geo-ring',
    title: 'The Geostationary Belt',
    subtitle: '35,786 km equatorial ring',
    caption: 'Satellites matching Earth’s rotation period sit in one narrow equatorial arc for weather and communications.',
    provenance: 'Live Space-Track GP catalogue filtered to GEO orbit class.',
    action: { kind: 'filters', filters: { ...EMPTY_FILTERS, classes: new Set(['geo']) } },
  },
  {
    id: 'jwst-l2',
    title: 'Earth–Sun L2: James Webb Space Telescope',
    subtitle: '1.5 million km beyond Earth · halo orbit',
    caption: 'Orbiting the Sun–Earth L2 Lagrange point, JWST keeps its five-layer Kapton sunshield pointed toward the Sun.',
    provenance: 'JPL Horizons ephemeris export (JWST_merged); NASA GSFC 3D model with sun-facing Kapton sunshield.',
    action: { kind: 'body', bodyId: 'jwst' },
  },
  {
    id: 'parker-solar-probe',
    title: 'Touching the Sun: Parker Solar Probe',
    subtitle: 'Inner heliosphere · fastest human-made craft',
    caption: 'Using Venus gravity assists, Parker Solar Probe dives through the solar corona inside Mercury’s orbit.',
    provenance: 'JPL Horizons trajectory export; NASA APL / Matthew J. Garcia 3D model.',
    action: { kind: 'body', bodyId: 'parker-solar-probe', view: 'system' },
  },
  {
    id: 'saturn-system',
    title: 'Saturn, Titan & the Ring Plane',
    subtitle: '9.5 AU · icy ring system & major moons',
    caption: 'Saturn’s icy ring system and major moons—including Titan and Enceladus—orbit 9.5 AU from the Sun.',
    provenance: 'JPL DE421 / Horizons Saturn system ephemeris; Cassini/PIA imagery and ring photometry.',
    action: { kind: 'body', bodyId: 'saturn', view: 'system' },
  },
  {
    id: 'voyager-1',
    title: 'Voyager 1 in Interstellar Space',
    subtitle: '> 165 AU from the Sun',
    caption: 'Launched in 1977, Voyager 1 is humanity’s farthest spacecraft—more than 22 light-hours from Earth.',
    provenance: 'JPL Horizons static ephemeris export (2026-10-06 UTC); NASA Voyager Probe (B) 3D model.',
    action: { kind: 'body', bodyId: 'voyager-1' },
  },
];

const BY_ID: ReadonlyMap<string, TourStop> = new Map(TOUR_STOPS.map((s) => [s.id, s]));

export function tourStopById(id: string | null | undefined): TourStop | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export interface TourDispatch {
  readonly isInReplay: boolean;
  readonly endReplay: () => void;
  readonly startReplay2009: () => void;
  readonly setFilters: (filters: ObjectFilters) => void;
  readonly clearSelection: () => void;
  readonly selectNorad: (norad: NoradId) => void;
  readonly selectBody: (bodyId: string) => void;
  readonly requestBodyView?: (view: 'nearby' | 'system') => void;
  readonly flyToEarth: () => void;
}

export function applyTourStop(stop: TourStop, dispatch: TourDispatch): void {
  if (stop.action.kind === 'replay-2009') {
    dispatch.setFilters(EMPTY_FILTERS);
    dispatch.startReplay2009();
    return;
  }
  if (dispatch.isInReplay) dispatch.endReplay();
  if (stop.action.kind === 'norad') {
    dispatch.setFilters(EMPTY_FILTERS);
    dispatch.selectNorad(stop.action.norad);
  } else if (stop.action.kind === 'body') {
    dispatch.setFilters(EMPTY_FILTERS);
    dispatch.selectBody(stop.action.bodyId);
    if (stop.action.view && dispatch.requestBodyView) {
      dispatch.requestBodyView(stop.action.view);
    }
  } else {
    dispatch.clearSelection();
    dispatch.setFilters(stop.action.filters);
    dispatch.flyToEarth();
  }
}
