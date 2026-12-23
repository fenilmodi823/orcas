import type { AboutInfo } from './body-facts.js';

/**
 * Tier 1 curated Earth satellite descriptions keyed by NORAD catalog ID string.
 * Covers every 3D-modelled and aliased Earth satellite plus notable landmarks.
 * Every description is 2–3 sentences, fact-checked, and attributed to its
 * authoritative mission agency or NASA ODPO / Space-Track.
 */

function about(text: string, source: string): AboutInfo {
  return { text, source };
}

const MMS_ABOUT = about(
  'One of four identical spacecraft in NASA’s Magnetospheric Multiscale mission, launched together in March 2015 into a highly elliptical Earth orbit. Flying in a tight tetrahedral formation, the quartet measures magnetic reconnection in Earth’s magnetosphere at millisecond resolution.',
  'NASA',
);

const THEMIS_ABOUT = about(
  'One of NASA’s Time History of Events and Macroscale Interactions During Substorms probes, launched together in February 2007. Operating in elliptical equatorial orbits, the inner THEMIS trio tracks magnetospheric substorms and auroral energy release.',
  'NASA / UC Berkeley',
);

const SENTINEL_6_ABOUT = about(
  'Joint European–U.S. ocean altimetry satellite in the Copernicus Sentinel-6 / Jason-CS reference series (Sentinel-6A launched 2020; Sentinel-6B launched 2025). Its dual-frequency Poseidon-4 radar altimeter measures global sea-surface height and wave conditions with centimetre precision.',
  'ESA / NASA / EUMETSAT / NOAA',
);

const TDRS_ABOUT = about(
  'Third-generation geostationary communications relay in NASA’s Tracking and Data Relay Satellite System (TDRS-11, -12, and -13, launched 2013–2017). The fleet relays continuous telemetry, science data, and crew voice links between low-Earth-orbiting spacecraft such as the ISS and Hubble and ground stations.',
  'NASA',
);

export const CURATED_SATELLITES: Readonly<Record<string, AboutInfo>> = {
  '5': about(
    'Launched by the U.S. Naval Research Laboratory on 17 March 1958, Vanguard 1 was the fourth artificial Earth satellite and the first powered by solar cells. Though radio transmissions ceased in 1964, it remains the oldest human-made object still in Earth orbit.',
    'NASA / U.S. Naval Research Laboratory',
  ),
  '20580': about(
    'Flagship space observatory launched aboard Space Shuttle Discovery in April 1990 into low Earth orbit. Equipped with a 2.4-metre primary mirror observing across ultraviolet, visible, and near-infrared wavelengths, it was upgraded during five shuttle servicing missions through 2009.',
    'NASA / ESA',
  ),
  '22675': about(
    'Decommissioned Russian Strela-2M military communications satellite launched from Plesetsk in June 1993. On 10 February 2009 it collided with operational Iridium 33 in the first confirmed hypervelocity collision between two intact satellites, generating over 1,800 catalogued debris fragments.',
    'NASA ODPO / Space-Track',
  ),
  '24946': about(
    'Operational U.S. commercial communications satellite in the original Iridium LEO constellation, launched in September 1997. On 10 February 2009 at 16:56 UTC it was destroyed in an 11.7 km/s hypervelocity collision with defunct Cosmos 2251 at 789 km altitude over Siberia.',
    'NASA ODPO / Space-Track',
  ),
  '25544': about(
    'Modular orbital laboratory in low Earth orbit jointly operated by NASA, Roscosmos, ESA, JAXA, and CSA. Assembly began with the Zarya module in November 1998, and the station has been continuously crewed since November 2000 for microgravity research and Earth observation.',
    'NASA / ESA / Roscosmos / JAXA / CSA',
  ),
  '25682': about(
    'Joint NASA–USGS Earth observation satellite launched in April 1999 carrying the Enhanced Thematic Mapper Plus imager. It extended the continuous global land-monitoring record for over two decades before retiring from its nominal science orbit in 2022 and concluding operations in 2025.',
    'USGS / NASA',
  ),
  '25867': about(
    'NASA Great Observatory launched aboard Space Shuttle Columbia in July 1999 into a highly elliptical Earth orbit. Its nested grazing-incidence mirrors resolve high-energy X-rays from black holes, neutron stars, supernova remnants, and galaxy clusters.',
    'NASA / CXC',
  ),
  '25994': about(
    'Flagship NASA Earth Observing System satellite launched in December 1999 into a morning sun-synchronous orbit. Five instruments—including MODIS, ASTER, and CERES—monitor Earth’s energy budget, land cover, aerosols, and wildfires over multi-decade timescales.',
    'NASA',
  ),
  '27424': about(
    'NASA Earth Observing System satellite launched in May 2002 to study Earth’s global water cycle. Its instruments measure ocean evaporation, atmospheric water vapor, clouds, precipitation, sea ice, and land surface temperatures.',
    'NASA',
  ),
  '28376': about(
    'NASA Earth Observing System spacecraft launched in July 2004 into a sun-synchronous orbit to monitor atmospheric chemistry. Its instruments track stratospheric ozone recovery, air-quality pollutants, and greenhouse gases affecting climate.',
    'NASA',
  ),
  '28485': about(
    'Neil Gehrels Swift Observatory, a multi-wavelength space telescope launched in November 2004 to detect and localize gamma-ray bursts. It slews autonomously within seconds to observe transient explosions simultaneously in gamma-ray, X-ray, ultraviolet, and optical bands.',
    'NASA',
  ),
  '29107': about(
    'NASA Earth System Science Pathfinder satellite launched in April 2006 alongside CALIPSO. Its 94 GHz Cloud Profiling Radar probed the vertical structure of clouds and light precipitation worldwide until decommissioning in 2024.',
    'NASA / JPL',
  ),
  '29108': about(
    'Joint NASA–CNES satellite launched in April 2006 to profile clouds and atmospheric aerosols using spaceborne lidar and infrared radiometry. Its vertical cross-sections clarified how dust, smoke, and thin clouds regulate Earth’s radiative balance before science operations ended in 2023.',
    'NASA / CNES',
  ),
  '29479': about(
    'Joint JAXA, NASA, and ESA solar observatory (Solar-B) launched in September 2006 into a sun-synchronous dawn–dusk orbit. Its optical, X-ray, and extreme-ultraviolet telescopes study solar magnetic fields, coronal heating, and space-weather eruptions.',
    'JAXA / NASA / ESA',
  ),
  '30580': THEMIS_ABOUT,
  '30797': THEMIS_ABOUT,
  '30798': THEMIS_ABOUT,
  '33053': about(
    'NASA high-energy astrophysics observatory launched in June 2008 to survey the gamma-ray sky from low Earth orbit. Its Large Area Telescope and Gamma-ray Burst Monitor study pulsars, blazars, dark-matter signatures, and cosmic gamma-ray bursts.',
    'NASA',
  ),
  '33105': about(
    'Ocean Surface Topography Mission (OSTM/Jason-2) satellite jointly operated by NASA, CNES, NOAA, and EUMETSAT from its June 2008 launch until decommissioning in October 2019. Its radar altimeter extended the continuous multi-decade record of global sea-level rise and ocean circulation.',
    'NASA / CNES / NOAA / EUMETSAT',
  ),
  '37849': about(
    'Polar-orbiting environmental satellite launched in October 2011 as a bridge between NASA’s Earth Observing System and NOAA’s JPSS fleet. Its five instruments—including VIIRS and CrIS—deliver global weather forecasts, atmospheric soundings, and climate records.',
    'NOAA / NASA',
  ),
  '38358': about(
    'Nuclear Spectroscopic Telescope Array, a NASA Small Explorer launched in June 2012 into a low-inclination equatorial orbit. Its deployable 10-metre mast focuses high-energy X-rays (3–79 keV) to probe black holes, supernovae, and active galactic nuclei.',
    'NASA / Caltech',
  ),
  '39070': TDRS_ABOUT,
  '39084': about(
    'Joint NASA–USGS Earth observation satellite launched in February 2013 into a sun-synchronous orbit. Its Operational Land Imager and Thermal Infrared Sensor capture moderate-resolution multispectral imagery supporting agriculture, forestry, hydrology, and land-use science.',
    'USGS / NASA',
  ),
  '39504': TDRS_ABOUT,
  '39574': about(
    'Joint NASA–JAXA Global Precipitation Measurement Core Observatory launched in February 2014 into a 65° inclined orbit. Its Dual-frequency Precipitation Radar and microwave imager serve as the calibration standard for an international constellation mapping rain and snowfall worldwide.',
    'NASA / JAXA',
  ),
  '40059': about(
    'NASA’s Orbiting Carbon Observatory-2, launched in July 2014 to measure atmospheric carbon dioxide from sun-synchronous orbit. High-resolution near-infrared spectrometers map global CO₂ sources and sinks at regional scales.',
    'NASA / JPL',
  ),
  '40482': MMS_ABOUT,
  '40483': MMS_ABOUT,
  '40484': MMS_ABOUT,
  '40485': MMS_ABOUT,
  '41866': about(
    'First spacecraft in NOAA’s GOES-R geostationary weather satellite series, launched in November 2016. Its Advanced Baseline Imager and Geostationary Lightning Mapper served as NOAA’s operational GOES-East sentinel before transitioning to orbital storage in 2025.',
    'NOAA / NASA',
  ),
  '42915': TDRS_ABOUT,
  '43013': about(
    'First operational spacecraft in NOAA’s Joint Polar Satellite System (JPSS-1), launched in November 2017 into a sun-synchronous orbit. It collects global atmospheric temperature, moisture, ozone, and surface imagery that anchor numerical weather prediction models.',
    'NOAA / NASA',
  ),
  '43435': about(
    'NASA’s Transiting Exoplanet Survey Satellite, launched in April 2018 into a 2:1 lunar-resonant high Earth orbit. Four wide-field cameras monitor bright nearby stars across nearly the entire sky to detect transiting exoplanets and transient astrophysics events.',
    'NASA / MIT',
  ),
  '43613': about(
    'NASA’s Ice, Cloud, and land Elevation Satellite-2, launched in September 2018 into a near-polar orbit. Its photon-counting ATLAS laser altimeter fires six green laser beams at 10 kHz to measure ice-sheet elevation change, sea-ice freeboard, and global canopy heights.',
    'NASA',
  ),
  '46984': SENTINEL_6_ABOUT,
  '48274': about(
    'Tianhe core module of China’s modular Tiangong space station, launched in April 2021 into low Earth orbit. Joined by the Wentian and Mengtian laboratory modules in 2022, it supports long-duration crewed missions and microgravity science.',
    'CNSA / CMSA',
  ),
  '49260': about(
    'Joint NASA–USGS Earth observation satellite launched in September 2021 to fly 8 days out of phase with Landsat 8. Carrying upgraded OLI-2 and TIRS-2 instruments, it continues the uninterrupted Landsat global land-imaging archive begun in 1972.',
    'USGS / NASA',
  ),
  '51850': about(
    'Third spacecraft in NOAA’s GOES-R geostationary weather series, launched in March 2022 and operating as GOES-West over the eastern Pacific. It monitors western North America and the Pacific basin for storms, wildfires, lightning, and solar space weather.',
    'NOAA / NASA',
  ),
  '54234': about(
    'Second operational Joint Polar Satellite System spacecraft (JPSS-2), launched in November 2022 into an afternoon sun-synchronous orbit. Flying alongside NOAA-20 and Suomi NPP, it provides continuous global imagery and atmospheric soundings for forecasting and severe-weather tracking.',
    'NOAA / NASA',
  ),
  '60133': about(
    'Fourth and final satellite in NOAA’s GOES-R geostationary series, launched in June 2024 and operating as GOES-East. Alongside weather and lightning sensors, it carries the Compact Coronagraph (CCOR-1) to monitor coronal mass ejections for space-weather forecasting.',
    'NOAA / NASA',
  ),
  '66514': SENTINEL_6_ABOUT,
};
