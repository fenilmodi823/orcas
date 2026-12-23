/**
 * Verified mission facts and sourced descriptions for all 25 deep-space
 * spacecraft in the JPL Horizons export (`frontend/src/renderer/solar/spacecraft.ts`).
 *
 * Sources: NASA, ESA, ISRO, JAXA, NOAA mission pages and JPL Horizons
 * data sheets (`frontend/public/ephemeris/horizons/manifest.json`).
 */

import type { AboutInfo } from './body-facts.js';

export interface SpacecraftFacts {
  readonly id: string;
  readonly agency: string;
  readonly launchDate: string;
  readonly status: string;
  readonly regime: string;
  readonly about: AboutInfo;
}

function entry(
  id: string,
  agency: string,
  launchDate: string,
  status: string,
  regime: string,
  text: string,
  source: string,
): readonly [string, SpacecraftFacts] {
  return [id, { id, agency, launchDate, status, regime, about: { text, source } }];
}

export const SPACECRAFT_FACTS: Readonly<Record<string, SpacecraftFacts>> = Object.fromEntries([
  entry(
    'jwst', 'NASA / ESA / CSA', '2021-12-25', 'Operational', 'Sun–Earth L2 halo orbit',
    'The James Webb Space Telescope is a 6.5-meter segmented infrared observatory shielded by a five-layer tennis-court-sized sunshield. From its Sun–Earth L2 halo orbit, it studies the earliest galaxies, star-forming nebulae, exoplanet atmospheres, and Solar System bodies.',
    'NASA / ESA / CSA',
  ),
  entry(
    'soho', 'ESA / NASA', '1995-12-02', 'Operational', 'Sun–Earth L1 halo orbit',
    'The Solar and Heliospheric Observatory monitors the Sun’s interior, corona, and solar wind continuously from the Sun–Earth L1 Lagrange point. Its LASCO coronagraphs have tracked coronal mass ejections for three decades and discovered thousands of sungrazing comets.',
    'ESA / NASA',
  ),
  entry(
    'dscovr', 'NOAA / NASA / USAF', '2015-02-11', 'Operational', 'Sun–Earth L1 Lissajous orbit',
    'The Deep Space Climate Observatory maintains real-time solar wind and magnetic-field measurements at Sun–Earth L1 to give Earth advance warning of geomagnetic storms. Its EPIC camera also captures continuous full-disk imagery of Earth’s sunlit hemisphere.',
    'NOAA / NASA',
  ),
  entry(
    'lro', 'NASA', '2009-06-18', 'Operational', 'Lunar polar orbit',
    'The Lunar Reconnaissance Orbiter maps the Moon’s topography, illumination, radiation environment, and polar water-ice deposits from low polar orbit. Its sub-meter LROC imagery and laser altimetry underpin landing-site selection for modern lunar missions.',
    'NASA Science',
  ),
  entry(
    'chandrayaan-2', 'ISRO', '2019-07-22', 'Operational', 'Lunar polar orbit',
    'ISRO’s Chandrayaan-2 orbiter operates in a 100 km polar lunar orbit carrying eight remote-sensing instruments for topography, mineralogy, and polar ice mapping. Its high-resolution OHRC camera and dual-frequency SAR continue supporting lunar science and landing-site reconnaissance.',
    'ISRO',
  ),
  entry(
    'artemis-1', 'NASA / ESA', '2022-11-16', 'Completed (splashdown 2022-12-11)', 'Distant retrograde lunar orbit',
    'Artemis I was the uncrewed flight test of NASA’s Space Launch System and Orion spacecraft powered by ESA’s European Service Module. Orion flew 25.5 days beyond the Moon in a distant retrograde orbit before completing a high-speed skip reentry and Pacific splashdown.',
    'NASA / ESA',
  ),
  entry(
    'artemis-2', 'NASA / ESA / CSA', '2026-04-01', 'Completed (splashdown 2026-04-11)', 'Crewed lunar free-return flyby',
    'Artemis II was the first crewed flight of the Orion spacecraft Integrity and Space Launch System, carrying four astronauts around the Moon on a free-return trajectory. The 10-day mission validated life-support, communications, and navigation systems in deep space before splashdown on 11 April 2026.',
    'NASA / ESA / CSA',
  ),
  entry(
    'voyager-1', 'NASA', '1977-09-05', 'Operational (interstellar)', 'Solar escape trajectory',
    'Voyager 1 completed historic flybys of Jupiter (1979) and Saturn (1980), revealing active volcanism on Io and Titan’s dense nitrogen atmosphere. In August 2012 it crossed the heliopause to become humanity’s first spacecraft in interstellar space and remains the farthest human-made object.',
    'NASA JPL',
  ),
  entry(
    'voyager-2', 'NASA', '1977-08-20', 'Operational (interstellar)', 'Solar escape trajectory',
    'Voyager 2 is the only spacecraft to visit all four giant planets—Jupiter, Saturn, Uranus, and Neptune—in a single Grand Tour alignment. It crossed the heliopause in November 2018 and continues transmitting magnetic-field and plasma-wave measurements from interstellar space.',
    'NASA JPL',
  ),
  entry(
    'pioneer-10', 'NASA', '1972-03-03', 'Ended (last full signal 2002-03-03)', 'Solar escape trajectory',
    'Pioneer 10 was the first spacecraft to traverse the main asteroid belt and make direct observations of Jupiter during its December 1973 flyby. Powered by radioisotope generators, it operated for over 30 years before its last full signal acquisition in March 2002 on an outbound path toward Aldebaran.',
    'NASA Ames / JPL',
  ),
  entry(
    'pioneer-11', 'NASA', '1973-04-06', 'Ended (last contact 1995-09-30)', 'Solar escape trajectory',
    'Pioneer 11 followed its twin past Jupiter in 1974 and became the first spacecraft to fly by Saturn in September 1979, discovering the narrow F ring and charting the planet’s magnetosphere. Routine science and telemetry ended in September 1995 as its radioisotope power declined.',
    'NASA Ames / JPL',
  ),
  entry(
    'new-horizons', 'NASA', '2006-01-19', 'Operational (extended mission)', 'Kuiper Belt escape trajectory',
    'New Horizons performed the first reconnaissance of the Pluto–Charon system in July 2015 and the contact-binary Kuiper Belt object 486958 Arrokoth in January 2019. Now beyond 60 AU, it measures the outer heliosphere, interplanetary dust, and distant Kuiper Belt objects.',
    'NASA / JHUAPL',
  ),
  entry(
    'cassini', 'NASA / ESA / ASI', '1997-10-15', 'Ended (Saturn entry 2017-09-15)', 'Saturn orbit (2004–2017)',
    'Cassini orbited Saturn for 13 years, deploying ESA’s Huygens probe onto Titan’s surface and discovering active water-ice plumes erupting from Enceladus. Its mission concluded on 15 September 2017 with a deliberate plunge into Saturn’s upper atmosphere to protect the ocean moons.',
    'NASA / ESA / ASI',
  ),
  entry(
    'galileo', 'NASA', '1989-10-18', 'Ended (Jupiter entry 2003-09-21)', 'Jupiter orbit (1995–2003)',
    'Galileo was the first spacecraft to orbit Jupiter and deploy an atmospheric entry probe into a gas giant, after making the first asteroid flybys of Gaspra and Ida. Its magnetic measurements revealed strong evidence for Europa’s subsurface ocean before a controlled Jupiter impact in 2003.',
    'NASA JPL',
  ),
  entry(
    'juno', 'NASA', '2011-08-05', 'Operational', 'Jupiter polar orbit',
    'Juno circles Jupiter in highly elliptical polar orbits that dive beneath its main radiation belts to probe the planet’s gravity field, magnetosphere, and deep atmospheric water abundance. In its extended mission it has also executed close flybys of Ganymede, Europa, and Io.',
    'NASA JPL',
  ),
  entry(
    'europa-clipper', 'NASA', '2024-10-14', 'En route to Jupiter', 'Interplanetary cruise (arrival 2030)',
    'Europa Clipper is NASA’s largest planetary science spacecraft, designed to assess whether Jupiter’s icy moon Europa can support conditions suitable for life. After arriving in Jupiter orbit in 2030, it will conduct nearly 50 close flybys with ice-penetrating radar, spectrometers, and magnetometers.',
    'NASA JPL',
  ),
  entry(
    'juice', 'ESA', '2023-04-14', 'En route to Jupiter', 'Interplanetary cruise (arrival 2031)',
    'ESA’s Jupiter Icy Moons Explorer uses Earth and Venus gravity assists to reach the Jovian system in 2031. It will investigate Ganymede, Callisto, and Europa as ocean worlds before entering orbit around Ganymede—the first spacecraft to orbit a moon other than Earth’s.',
    'ESA',
  ),
  entry(
    'parker-solar-probe', 'NASA', '2018-08-12', 'Operational', 'Heliocentric solar-corona orbit',
    'Parker Solar Probe uses repeated Venus gravity assists to swoop through the Sun’s outer corona within 10 solar radii of the solar surface, protected by a carbon-composite heat shield. It is the fastest human-made object in history, sampling the origin of the solar wind and coronal heating.',
    'NASA / JHUAPL',
  ),
  entry(
    'bepicolombo', 'ESA / JAXA', '2018-10-20', 'En route to Mercury', 'Interplanetary cruise to Mercury',
    'BepiColombo is a joint ESA–JAXA mission carrying two stacked science orbiters—MPO and Mio—using solar-electric propulsion and nine planetary flybys to reach Mercury. Once in orbit, the pair will jointly map Mercury’s surface composition, interior structure, and dynamic magnetosphere.',
    'ESA / JAXA',
  ),
  entry(
    'psyche', 'NASA', '2023-10-13', 'En route to 16 Psyche', 'Heliocentric cruise (arrival 2029)',
    'Psyche is flying via solar-electric propulsion and a Mars gravity assist to reach the metal-rich main-belt asteroid 16 Psyche in 2029. Its multispectral imager, magnetometer, and gamma-ray spectrometer will test whether the body is an exposed protoplanetary core.',
    'NASA JPL / ASU',
  ),
  entry(
    'lucy', 'NASA', '2021-10-16', 'En route to Jupiter Trojans', 'Heliocentric Trojan tour',
    'Lucy is the first mission dedicated to exploring Jupiter’s Trojan asteroids—primitive planetesimals trapped near Jupiter’s L4 and L5 Lagrange points. Following main-belt encounters with Dinkinesh and Donaldjohanson, its 12-year tour visits both Trojan swarms.',
    'NASA / SwRI',
  ),
  entry(
    'osiris-rex', 'NASA', '2016-09-08', 'Extended mission (OSIRIS-APEX)', 'Heliocentric cruise to 99942 Apophis',
    'OSIRIS-REx mapped the carbonaceous near-Earth asteroid 101955 Bennu and delivered 121.6 g of pristine regolith to Earth in September 2023. Renamed OSIRIS-APEX, the spacecraft continues in heliocentric space to rendezvous with asteroid 99942 Apophis shortly after its 2029 Earth flyby.',
    'NASA / UArizona',
  ),
  entry(
    'mro', 'NASA', '2005-08-12', 'Operational', 'Mars polar orbit',
    'The Mars Reconnaissance Orbiter studies Martian climate, stratigraphy, and subsurface ice from a low Sun-synchronous orbit using HiRISE, CRISM, and SHARAD radar. It also serves as the primary high-rate communications relay for NASA’s surface rovers.',
    'NASA JPL',
  ),
  entry(
    'maven', 'NASA', '2013-11-18', 'Off-nominal (anomaly 2025-12-04)', 'Mars elliptical orbit',
    'MAVEN investigated Mars’s upper atmosphere, ionosphere, and solar-wind interactions from an elliptical orbit to quantify how the planet lost most of its early atmosphere and water. Per JPL Horizons notes, an unplanned delta-V event on 4 December 2025 left its post-event trajectory altered.',
    'NASA / LASP / JPL Horizons',
  ),
  entry(
    'mangalyaan', 'ISRO', '2013-11-05', 'Ended (2022)', 'Mars elliptical orbit (2014–2022)',
    'ISRO’s Mars Orbiter Mission (Mangalyaan) made India the first nation to reach Mars orbit on its maiden attempt in September 2014. Built for a six-month technology demonstration, it returned Martian imagery and atmospheric data for eight years before mission end in 2022.',
    'ISRO',
  ),
]);

/** Look up verified agency, launch, status, and summary facts for one of the 25 Horizons spacecraft. */
export function spacecraftFactsFor(id: string): SpacecraftFacts | null {
  if (!Object.hasOwn(SPACECRAFT_FACTS, id)) return null;
  return SPACECRAFT_FACTS[id] ?? null;
}
