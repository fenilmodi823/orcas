# ORCAS — 3D Models & Ingested Satellites Catalogue

> Deterministic inventory of every NASA 3D spacecraft model shipped by ORCAS, every JPL Horizons deep-space spacecraft, and the Earth-orbiting satellite snapshot served at <https://orcas-simulation.vercel.app>. Regenerated with `node scripts/docs/generate-models-summary.mjs`.

## 1. Live Snapshot Summary

| Metric | Value |
| --- | --- |
| **Live Website** | <https://orcas-simulation.vercel.app> |
| **Snapshot Data As Of (UTC)** | `2026-12-01T11:41:44Z` |
| **Baked At (UTC)** | `2026-12-01T12:18:56.641172+00:00` |
| **Snapshot Metadata Source** | `data/site/catalog.json.gz (data/site/meta.json absent)` |
| **Primary Catalogue Source** | `celestrak+spacetrack-gp` — Orbital data: CelesTrak GP; Space-Track.org, courtesy of USSPACECOM (18th Space Defense Squadron), GP catalogue. Object types and decay dates: CelesTrak SATCAT. Close approaches: ORCAS screening analysis based on USSPACECOM data; a screening result, not an operational warning. Positions are SGP4 propagations, not observations. |
| **Total Ingested Earth-Orbiting Objects** | **33,420** on-orbit objects (20,020 payloads, 10,518 debris, 2,245 rocket bodies, 637 unknown) |
| **Ingested Deep-Space & Planetary Spacecraft** | **25** (JPL Horizons static export, 2026-10-06 UTC) |
| **3D NASA Spacecraft Models** | **44 modelled objects** (**35 unique `.glb` files**, 15.30 MiB / 16.04 MB total on disk) |
| **Procedural 3D Fallbacks** | **6** GPU-instanced Earth-satellite classes + **1** deep-space probe proxy (148 tris) |
| **Automated Daily Refresh** | Daily (`0 3 * * *` UTC) via `.github/workflows/site-refresh.yml` (72 h default screening window) |

### Breakdown by Object Type

| Object Type | Count | Share | Notes |
| --- | ---: | ---: | --- |
| PAYLOAD | 20,020 | 59.90% | Active and inactive spacecraft |
| DEBRIS | 10,518 | 31.47% | Tracked fragmentation and mission debris |
| ROCKET BODY | 2,245 | 6.72% | Spent upper stages |
| UNKNOWN | 637 | 1.91% | Raw values: `missing/null`: 629, `UNK`: 8 |

### Breakdown by Orbit Class

| Orbit Class | Count | Share | Band Rule (`catalog-validate.ts`) |
| --- | ---: | ---: | --- |
| LEO | 29,132 | 87.17% | Eccentricity ≤ 0.25, mean altitude < 2,000 km |
| MEO | 785 | 2.35% | Eccentricity ≤ 0.25, 2,000 km ≤ altitude < 35,286 km |
| GEO | 1,703 | 5.10% | Eccentricity ≤ 0.25, altitude ≥ 35,286 km |
| HEO | 1,800 | 5.39% | Eccentricity > 0.25 |

### Top 20 Constellations & Object Families

| Rank | Family Token | Objects | Share |
| ---: | --- | ---: | ---: |
| 1 | STARLINK | 11,335 | 33.92% |
| 2 | COSMOS | 2,899 | 8.67% |
| 3 | FENGYUN | 2,034 | 6.09% |
| 4 | CZ | 1,951 | 5.84% |
| 5 | SL | 1,748 | 5.23% |
| 6 | DELTA | 1,058 | 3.17% |
| 7 | OBJECT | 705 | 2.11% |
| 8 | ONEWEB | 654 | 1.96% |
| 9 | TBA | 630 | 1.89% |
| 10 | THORAD | 457 | 1.37% |
| 11 | NOAA | 429 | 1.28% |
| 12 | KUIPER | 428 | 1.28% |
| 13 | OPS | 375 | 1.12% |
| 14 | ARIANE | 371 | 1.11% |
| 15 | BREEZE | 323 | 0.97% |
| 16 | ATLAS | 267 | 0.80% |
| 17 | QIANFAN | 266 | 0.80% |
| 18 | YAOGAN | 263 | 0.79% |
| 19 | THOR | 262 | 0.78% |
| 20 | METEOR | 253 | 0.76% |

Family tokens are grouped deterministically by the first whitespace-, hyphen-, parenthesis-, or slash-delimited token of `OBJECT_NAME`.

## 2. All 44 NASA 3D Models (35 Unique GLB Files)

Every 3D model below is sourced from NASA 3D Resources (public domain / free without copyright), meshopt + WebP compressed via `npm run models:build`, scaled to real physical dimensions, and audited for agency logos. Shared `.glb` binaries (`mms.glb`, `tdrs.glb`, `themis.glb`, `voyager.glb`, `pioneer-10.glb`) are counted once in the **15.30 MiB** unique asset total.

### 2.1 Earth-Orbiting Satellites with 3D Models (29)

| # | NORAD ID | Satellite Name | NASA 3D Resource | GLB File | Real Size (m) | File Size (KB) | Triangles | Catalogue Status | Credit | Source |
| ---: | --- | --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |
| 1 | `27424` | AQUA | Aqua (C) | `aqua.glb` | 16.7 | 952.8 | 106,663 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/aqua-c/) |
| 2 | `28376` | AURA | Aura (D) | `aura.glb` | 17.03 | 955.5 | 112,776 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/aura-d/) |
| 3 | `29108` | CALIPSO | Cloud-Aerosol Lidar and Infrared Pathfinder Satellite (CALIPSO) | `calipso.glb` | 9.72 | 608.2 | 101,051 | In live catalogue | NASA/Christopher M. Garcia | [NASA 3D](https://science.nasa.gov/3d-resources/cloud-aerosol-lidar-and-infrared-pathfinder-satellite-calipso/) |
| 4 | `25867` | CXO | Chandra X-ray Observatory | `chandra.glb` | 19.5 | 279.9 | 30,132 | In live catalogue | NASA/Brian E. Kumanchik | [NASA 3D](https://science.nasa.gov/3d-resources/chandra-x-ray-observatory/) |
| 5 | `29107` | CLOUDSAT | CloudSat (C) | `cloudsat.glb` | 5.08 | 205.6 | 11,204 | In live catalogue | NASA/Kevin K. Lane | [NASA 3D](https://science.nasa.gov/3d-resources/cloudsat-c/) |
| 6 | `33053` | GLAST | Fermi Gamma-ray Large Area Space Telescope | `fermi.glb` | 15 | 375.7 | 86,393 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/fermi-gamma-ray-large-area-space-telescope/) |
| 7 | `39574` | GPM | Global Precipitation Measurement | `gpm.glb` | 13.41 | 490.8 | 98,439 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/global-precipitation-measurement/) |
| 8 | `29479` | HINODE (SOLAR B) | Hinode (Solar-B) | `hinode.glb` | 10 | 382.9 | 106,714 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/hinode-solar-b/) |
| 9 | `43613` | ICESAT-2 | Ice, Clouds, and Land Elevation Satellite-2 (ICESat-2) (C) | `icesat-2.glb` | 10 | 341.1 | 89,187 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/ice-clouds-and-land-elevation-satellite-2-icesat-2-c/) |
| 10 | `25544` | ISS (ZARYA) | International Space Station (ISS) | `iss.glb` | 109 | 2749.3 | 165,955 | In live catalogue | NASA/JSC/Integrated Graphics, Operations, and Analysis Laboratory | [NASA 3D](https://science.nasa.gov/3d-resources/international-space-station-iss-d-igoal/) |
| 11 | `33105` | JASON 2 | Ocean Surface Topography Mission (OSTM Jason-2) | `jason-2.glb` | 9.6 | 455.7 | 65,314 | In live catalogue | NASA/Kevin K. Lane | [NASA 3D](https://science.nasa.gov/3d-resources/ocean-surface-topography-mission-ostm-jason-2/) |
| 12 | `25682` | LANDSAT 7 | Landsat 7 | `landsat-7.glb` | 9.5 | 187.4 | 40,592 | In live catalogue | NASA/Christopher M. Garcia | [NASA 3D](https://science.nasa.gov/3d-resources/landsat-7/) |
| 13 | `39084` | LANDSAT 8 | Landsat 8 | `landsat-8.glb` | 9.8 | 675.0 | 73,795 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/landsat-8/) |
| 14 | `40482` | MMS 1 | Magnetospheric Multiscale (MMS) (B) | `mms.glb` | 14.51 | 393.6 | 86,408 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/magnetospheric-multiscale-mms-b/) |
| 15 | `40483` | MMS 2 | Magnetospheric Multiscale (MMS) (B) | `mms.glb` | 14.51 | 393.6 | 86,408 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/magnetospheric-multiscale-mms-b/) |
| 16 | `40484` | MMS 3 | Magnetospheric Multiscale (MMS) (B) | `mms.glb` | 14.51 | 393.6 | 86,408 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/magnetospheric-multiscale-mms-b/) |
| 17 | `40485` | MMS 4 | Magnetospheric Multiscale (MMS) (B) | `mms.glb` | 14.51 | 393.6 | 86,408 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/magnetospheric-multiscale-mms-b/) |
| 18 | `40059` | OCO 2 | Orbiting Carbon Observatory (OCO) 2 | `oco-2.glb` | 9 | 362.1 | 41,004 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/orbiting-carbon-observatory-oco-2/) |
| 19 | `66514` | SENTINEL-6B | Jason Continuity of Service (Sentinel-6) | `sentinel-6b.glb` | 5.82 | 458.2 | 22,866 | In live catalogue | NASA/Matthew J. Garcia | [NASA 3D](https://science.nasa.gov/3d-resources/jason-continuity-of-service-sentinel-6/) |
| 20 | `37849` | NPP | Suomi National Polar-orbiting Partnership (Suomi NPP) | `suomi-npp.glb` | 8.96 | 161.2 | 4,024 | In live catalogue | NASA/Brian E. Kumanchik; NASA/Christian A. Lopez | [NASA 3D](https://science.nasa.gov/3d-resources/suomi-national-polar-orbiting-partnership-suomi-npp/) |
| 21 | `28485` | SWIFT | Swift | `swift.glb` | 5.6 | 325.0 | 38,032 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/swift/) |
| 22 | `39070` | TDRS 11 | Tracking and Data Relay Satellites (TDRS) (D) | `tdrs.glb` | 21 | 407.6 | 88,433 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/tracking-and-data-relay-satellites-tdrs-d/) |
| 23 | `39504` | TDRS 12 | Tracking and Data Relay Satellites (TDRS) (D) | `tdrs.glb` | 21 | 407.6 | 88,433 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/tracking-and-data-relay-satellites-tdrs-d/) |
| 24 | `42915` | TDRS 13 | Tracking and Data Relay Satellites (TDRS) (D) | `tdrs.glb` | 21 | 407.6 | 88,433 | In live catalogue | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/tracking-and-data-relay-satellites-tdrs-d/) |
| 25 | `25994` | TERRA | Terra | `terra.glb` | 15 | 276.2 | 87,850 | In live catalogue | NASA/Christian A. Lopez | [NASA 3D](https://science.nasa.gov/3d-resources/terra/) |
| 26 | `43435` | TESS | Transiting Exoplanet Survey Satellite (TESS) (B) | `tess.glb` | 3.9 | 270.4 | 16,161 | In live catalogue | NASA/Matthew J. Garcia | [NASA 3D](https://science.nasa.gov/3d-resources/transiting-exoplanet-survey-satellite-tess-b/) |
| 27 | `30580` | THEMIS A | Time History of Events and Macroscale Interactions During Substorms (THEMIS) | `themis.glb` | 7.21 | 106.8 | 11,424 | In live catalogue | NASA/JPL/Eyes on the Solar System | [NASA 3D](https://science.nasa.gov/3d-resources/time-history-of-events-and-macroscale-interactions-during-substorms-themis/) |
| 28 | `30797` | THEMIS D | Time History of Events and Macroscale Interactions During Substorms (THEMIS) | `themis.glb` | 7.21 | 106.8 | 11,424 | In live catalogue | NASA/JPL/Eyes on the Solar System | [NASA 3D](https://science.nasa.gov/3d-resources/time-history-of-events-and-macroscale-interactions-during-substorms-themis/) |
| 29 | `30798` | THEMIS E | Time History of Events and Macroscale Interactions During Substorms (THEMIS) | `themis.glb` | 7.21 | 106.8 | 11,424 | In live catalogue | NASA/JPL/Eyes on the Solar System | [NASA 3D](https://science.nasa.gov/3d-resources/time-history-of-events-and-macroscale-interactions-during-substorms-themis/) |

#### Procedural Tier 1 Earth-Satellite Classes (6)

Unmodelled Earth-orbiting objects are rendered via GPU-instanced low-poly 3D silhouettes defined in `frontend/src/renderer/instanced/satellite-classes.ts` (`+Y` = nadir):

| Class ID | Index | Triangles | Unmodelled Objects | Parts | Classification Rule |
| --- | ---: | ---: | ---: | --- | --- |
| `constellation-flat` | 0 | 36 | 12,683 | 3 boxes | Flat bus with single solar wing (`PAYLOAD`/`UNKNOWN` matching `STARLINK`, `ONEWEB`, `KUIPER`, `QIANFAN`, `G60`) |
| `geo-comms` | 1 | 100 | 1,335 | 3 boxes + 2 cylinders | Box bus with twin solar wings and dual dish reflectors (`PAYLOAD` in `GEO`) |
| `science-telescope` | 2 | 132 | 10 | 3 boxes + 2 cylinders | Cylindrical optical tube, aperture ring, skewed baffle, and twin wings (named observatories & 7 pinned NORAD IDs) |
| `rocket-body` | 3 | 144 | 2,245 | 3 cylinders | Three-stage cylindrical booster with engine skirt and adapter cone (`ROCKET BODY`) |
| `debris` | 4 | 36 | 10,518 | 3 boxes | Three sheared, tumbled structural plates/fragments (`DEBRIS`) |
| `standard-payload` | 5 | 48 | 6,600 | 4 boxes | Box bus with nadir-pointing nub (`+Y`) and twin solar wings (remaining `PAYLOAD`/`UNKNOWN`) |

### 2.2 Deep-Space & Planetary Spacecraft with 3D Models (15)

| # | Spacecraft ID | Spacecraft Name | NAIF ID | GLB File | Real Size (m) | File Size (KB) | Triangles | Pose Target | Notes | Credit | Source |
| ---: | --- | --- | ---: | --- | ---: | ---: | ---: | --- | --- | --- | --- |
| 1 | `cassini` | Cassini | `-82` | `cassini.glb` | 17.98 | 320.7 | 25,736 | Earth (default) | — | NASA/Brian E. Kumanchik | [NASA 3D](https://science.nasa.gov/3d-resources/cassini-huygens-a/) |
| 2 | `dscovr` | DSCOVR | `-78` | `dscovr.glb` | 3.4 | 98.1 | 8,786 | Earth | — | NASA/NOAA (NASA 3D Resources) | [NASA 3D](https://science.nasa.gov/3d-resources/deep-space-climate-observatory-dscovr-triana/) |
| 3 | `galileo` | Galileo | `-77` | `galileo.glb` | 11 | 87.4 | 13,414 | Earth (default) | — | NASA/JPL/Solar System Simulator | [NASA 3D](https://science.nasa.gov/3d-resources/galileo/) |
| 4 | `juno` | Juno | `-61` | `juno.glb` | 20 | 257.1 | 29,856 | Sun | — | NASA/JPL-Caltech (NASA 3D Resources) | [NASA 3D](https://science.nasa.gov/3d-resources/juno-b/) |
| 5 | `jwst` | James Webb Space Telescope | `-170` | `jwst.glb` | 21.197 | 991.6 | 172,658 | Earth (default) | — | NASA/Goddard Space Flight Center | [NASA 3D](https://science.nasa.gov/3d-resources/james-webb-space-telescope-a/) |
| 6 | `lro` | Lunar Reconnaissance Orbiter | `-85` | `lro.glb` | 4.27 | 233.6 | 8,142 | Earth (default) | — | NASA/Brian E. Kumanchik; NASA/Christian A. Lopez | [NASA 3D](https://science.nasa.gov/3d-resources/lunar-reconnaissance-orbiter-b/) |
| 7 | `maven` | MAVEN | `-202` | `maven.glb` | 11.43 | 666.9 | 38,232 | Earth (default) | — | NASA/Brian E. Kumanchik | [NASA 3D](https://science.nasa.gov/3d-resources/mars-atmosphere-and-volatile-evolution-maven-b/) |
| 8 | `mro` | Mars Reconnaissance Orbiter | `-74` | `mro.glb` | 13.6 | 217.7 | 14,753 | Earth (default) | — | NASA/Brian E. Kumanchik; NASA/Christian A. Lopez | [NASA 3D](https://science.nasa.gov/3d-resources/mars-reconnaissance-orbiter-mro-c/) |
| 9 | `osiris-rex` | OSIRIS-REx / OSIRIS-APEX | `-64` | `osiris-rex.glb` | 6.2 | 351.7 | 92,168 | Earth (default) | — | NASA/Christopher R. Meaney | [NASA 3D](https://science.nasa.gov/3d-resources/origins-spectral-interpretation-resource-identification-and-security-regolith-explorer-osiris-rex/) |
| 10 | `parker-solar-probe` | Parker Solar Probe | `-96` | `parker-solar-probe.glb` | 3 | 399.7 | 39,257 | Sun | — | NASA/Matthew J. Garcia | [NASA 3D](https://science.nasa.gov/3d-resources/parker-solar-probe/) |
| 11 | `pioneer-10` | Pioneer 10 | `-23` | `pioneer-10.glb` | 8.25 | 185.4 | 8,189 | Earth (default) | — | NASA/JPL/Eyes on the Solar System | [NASA 3D](https://science.nasa.gov/3d-resources/pioneer/) |
| 12 | `pioneer-11` | Pioneer 11 | `-24` | `pioneer-10.glb` | 8.25 | 185.4 | 8,189 | Earth (default) | Pioneer 10 sister-craft model | NASA/JPL/Eyes on the Solar System | [NASA 3D](https://science.nasa.gov/3d-resources/pioneer/) |
| 13 | `soho` | SOHO | `-21` | `soho.glb` | 9.5 | 113.9 | 26,547 | Sun | — | NASA/ESA (NASA 3D Resources) | [NASA 3D](https://science.nasa.gov/3d-resources/solar-and-heliospheric-observatory-soho/) |
| 14 | `voyager-1` | Voyager 1 | `-31` | `voyager.glb` | 16.9 | 317.5 | 20,390 | Earth (default) | — | NASA/Michael D. Carbajal | [NASA 3D](https://science.nasa.gov/3d-resources/voyager-probe-b/) |
| 15 | `voyager-2` | Voyager 2 | `-32` | `voyager.glb` | 16.9 | 317.5 | 20,390 | Earth (default) | — | NASA/Michael D. Carbajal | [NASA 3D](https://science.nasa.gov/3d-resources/voyager-probe-b/) |

## 3. All 25 Ingested Deep-Space & Planetary Spacecraft (JPL Horizons)

Ephemeris spans and designators are read from `frontend/public/ephemeris/horizons/manifest.json` (exported 2026-10-06 UTC). Unmodelled spacecraft render with the procedural 3D deep-space probe silhouette (`frontend/src/renderer/models/spacecraft-proxy.ts`, 148 tris, `+Z` high-gain dish oriented toward Earth).

| # | Spacecraft ID | Spacecraft Name | NAIF ID | Designator | Ephemeris Span | Fit Through | 3D Model |
| ---: | --- | --- | ---: | --- | --- | --- | --- |
| 1 | `jwst` | James Webb Space Telescope | `-170` | `2021-130A` | 2021–2031 | 2026-09-27 | `jwst.glb` (James Webb Space Telescope (A)) |
| 2 | `soho` | SOHO | `-21` | `1995-065A` | 1995–2026 | 2026-08-26 | `soho.glb` (Solar and Heliospheric Observatory) |
| 3 | `dscovr` | DSCOVR | `-78` | `2015-007A` | 2015–2026 | 2026-09-27 | `dscovr.glb` (Deep Space Climate Observatory (DSCOVR) (Triana)) |
| 4 | `lro` | Lunar Reconnaissance Orbiter | `-85` | `2009-031A` | 2009–2027 | 2026-09-02 | `lro.glb` (Lunar Reconnaissance Orbiter (B)) |
| 5 | `chandrayaan-2` | Chandrayaan-2 orbiter | `-152` | `2019-042A` | 2019–2026 | 2026-09-29 | Procedural 3D probe proxy (148 tris) |
| 6 | `artemis-1` | Artemis I (Orion) | `-1023` | `2022-156A` | 2022–2022 | 2022-12-11 17:20 | Procedural 3D probe proxy (148 tris) |
| 7 | `artemis-2` | Artemis II (Orion Integrity) | `-1024` | `2026-069A` | 2026–2026 | — | Procedural 3D probe proxy (148 tris) |
| 8 | `voyager-1` | Voyager 1 | `-31` | `1977-084A` | 1977–2053 | 1992-04-24 | `voyager.glb` (Voyager Probe (B)) |
| 9 | `voyager-2` | Voyager 2 | `-32` | `1977-076A` | 1977–2053 | 1992-10-30 | `voyager.glb` (Voyager Probe (B)) |
| 10 | `pioneer-10` | Pioneer 10 | `-23` | `1972-012A` | 1972–2049 | Last contact 2002-03-03 | `pioneer-10.glb` (Pioneer 10) |
| 11 | `pioneer-11` | Pioneer 11 | `-24` | `1973-019A` | 1973–2049 | Last contact 1995-09-30 | `pioneer-10.glb` (Pioneer 10 sister-craft model) |
| 12 | `new-horizons` | New Horizons | `-98` | `2006-001A` | 2006–2049 | 2026-07-20 19:11:55 | Procedural 3D probe proxy (148 tris) |
| 13 | `cassini` | Cassini | `-82` | `1997-061A` | 1997–2017 | 2017-09-15 11:58 | `cassini.glb` (Cassini-Huygens (A)) |
| 14 | `galileo` | Galileo | `-77` | `1989-084B` | 1989–2003 | 2002-08-12 | `galileo.glb` (Galileo) |
| 15 | `juno` | Juno | `-61` | `2011-040A` | 2011–2028 | 2026-09-23 | `juno.glb` (Juno (B)) |
| 16 | `europa-clipper` | Europa Clipper | `-159` | `2024-182A` | 2024–2034 | 2026-09-22 | Procedural 3D probe proxy (148 tris) |
| 17 | `juice` | JUICE | `-28` | `2023-053A` | 2023–2031 | 2026-09-22 | Procedural 3D probe proxy (148 tris) |
| 18 | `parker-solar-probe` | Parker Solar Probe | `-96` | `2018-065A` | 2018–2029 | 2026-09-01 | `parker-solar-probe.glb` (Parker Solar Probe) |
| 19 | `bepicolombo` | BepiColombo | `-121` | `2018-080A` | 2018–2027 | 2026-09-28 | Procedural 3D probe proxy (148 tris) |
| 20 | `psyche` | Psyche | `-255` | `2023-157A` | 2023–2029 | 2026-08-11 | Procedural 3D probe proxy (148 tris) |
| 21 | `lucy` | Lucy | `-49` | `2021-093A` | 2021–2033 | 2025-09-08 | Procedural 3D probe proxy (148 tris) |
| 22 | `osiris-rex` | OSIRIS-REx / OSIRIS-APEX | `-64` | `2016-055A` | 2016–2030 | — | `osiris-rex.glb` (OSIRIS-REx) |
| 23 | `mro` | Mars Reconnaissance Orbiter | `-74` | `2005-029A` | 2005–2026 | 2026-09-27 | `mro.glb` (Mars Reconnaissance Orbiter (MRO) (C)) |
| 24 | `maven` | MAVEN | `-202` | `2013-063A` | 2013–2026 | 2025-12-04 | `maven.glb` (Mars Atmosphere and Volatile EvolutioN (MAVEN) (B)) |
| 25 | `mangalyaan` | Mars Orbiter Mission (Mangalyaan) | `-3` | `2013-060A` | 2013–2022 | 2022-04 | Procedural 3D probe proxy (148 tris) |

## 4. Full Per-Satellite Catalogue Export

The committed summary intentionally omits the 33k-row Earth-orbiting table to keep the repository lean. Export the complete per-satellite catalogue locally to gitignored `data/reports/` with:

```bash
node scripts/docs/generate-models-summary.mjs --full-out data/reports/models-and-satellites-full.md
```
