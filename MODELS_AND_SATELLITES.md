# ORCAS — Models & Satellites

> Quick reference for <https://orcas-simulation.vercel.app>. Full NASA credits, licences, and source URLs live in [`ASSETS.md`](ASSETS.md).

## At a Glance

| Category | Summary |
| --- | --- |
| **Earth-orbiting objects** | **33,420** (`2026-12-01`) — 20,020 payloads · 10,518 debris · 2,245 rocket bodies · 637 unknown |
| **Orbit regimes** | LEO **87.2%** (29,132) · HEO **5.4%** (1,800) · GEO **5.1%** (1,703) · MEO **2.3%** (785) |
| **Top 5 families** | STARLINK (11,335) · COSMOS (2,899) · FENGYUN (2,034) · CZ (1,951) · SL (1,748) |
| **NASA 3D models** | **44 objects** (**35 unique `.glb` files**, **15.30 MiB** total) |
| **Procedural fallbacks** | **6** Earth-satellite classes + **4** deep-space probe classes (148–220 tris) |
| **Deep-space & refresh** | **25** JPL Horizons spacecraft (2026-10-06 UTC) · Daily refresh `0 3 * * *` UTC (72 h screen) |

## Earth Satellites with 3D Models (29 objects · 22 unique GLBs)

| Satellite | NORAD ID | GLB File | Size · File · Tris |
| --- | --- | --- | ---: |
| AQUA | `27424` | `aqua.glb` | 16.7 m · 953 KB · 106.7k tris |
| AURA | `28376` | `aura.glb` | 17.0 m · 956 KB · 112.8k tris |
| CALIPSO | `29108` | `calipso.glb` | 9.72 m · 608 KB · 101.1k tris |
| CXO | `25867` | `chandra.glb` | 19.5 m · 280 KB · 30.1k tris |
| CLOUDSAT | `29107` | `cloudsat.glb` | 5.08 m · 206 KB · 11.2k tris |
| GLAST | `33053` | `fermi.glb` | 15.0 m · 376 KB · 86.4k tris |
| GPM | `39574` | `gpm.glb` | 13.4 m · 491 KB · 98.4k tris |
| HINODE (SOLAR B) | `29479` | `hinode.glb` | 10.0 m · 383 KB · 106.7k tris |
| ICESAT-2 | `43613` | `icesat-2.glb` | 10.0 m · 341 KB · 89.2k tris |
| ISS (ZARYA) | `25544` | `iss.glb` | 109.0 m · 2749 KB · 166.0k tris |
| JASON 2 | `33105` | `jason-2.glb` | 9.60 m · 456 KB · 65.3k tris |
| LANDSAT 7 | `25682` | `landsat-7.glb` | 9.50 m · 187 KB · 40.6k tris |
| LANDSAT 8 | `39084` | `landsat-8.glb` | 9.80 m · 675 KB · 73.8k tris |
| MMS 1–4 | `40482`–`40485` | `mms.glb` | 14.5 m · 394 KB · 86.4k tris |
| OCO 2 | `40059` | `oco-2.glb` | 9.0 m · 362 KB · 41.0k tris |
| SENTINEL-6B | `66514` | `sentinel-6b.glb` | 5.82 m · 458 KB · 22.9k tris |
| NPP | `37849` | `suomi-npp.glb` | 8.96 m · 161 KB · 4.0k tris |
| SWIFT | `28485` | `swift.glb` | 5.60 m · 325 KB · 38.0k tris |
| TDRS 11–13 | `39070`, `39504`, `42915` | `tdrs.glb` | 21.0 m · 408 KB · 88.4k tris |
| TERRA | `25994` | `terra.glb` | 15.0 m · 276 KB · 87.8k tris |
| TESS | `43435` | `tess.glb` | 3.90 m · 270 KB · 16.2k tris |
| THEMIS A / D / E | `30580`, `30797`, `30798` | `themis.glb` | 7.21 m · 107 KB · 11.4k tris |

## Deep-Space Spacecraft (25 JPL Horizons)

### NASA 3D Models (15 objects · 13 unique GLBs)

| Spacecraft | Span | GLB File | Pose / Note |
| --- | --- | --- | --- |
| Cassini | 1997–2017 | `cassini.glb` (321 KB) | Earth-pointing |
| DSCOVR | 2015–2026 | `dscovr.glb` (98 KB) | Earth-pointing |
| Galileo | 1989–2003 | `galileo.glb` (87 KB) | Earth-pointing |
| Juno | 2011–2028 | `juno.glb` (257 KB) | Sun-pointing |
| James Webb Space Telescope | 2021–2031 | `jwst.glb` (992 KB) | Sun-pointing |
| Lunar Reconnaissance Orbiter | 2009–2027 | `lro.glb` (234 KB) | Earth-pointing |
| MAVEN | 2013–2026 | `maven.glb` (667 KB) | Earth-pointing |
| Mars Reconnaissance Orbiter | 2005–2026 | `mro.glb` (218 KB) | Earth-pointing |
| OSIRIS-REx / OSIRIS-APEX | 2016–2030 | `osiris-rex.glb` (352 KB) | Earth-pointing |
| Parker Solar Probe | 2018–2029 | `parker-solar-probe.glb` (400 KB) | Sun-pointing |
| Pioneer 10–11 | 1972–2049, 1973–2049 | `pioneer-10.glb` (185 KB) | Earth-pointing · Pioneer 10 sister-craft model |
| SOHO | 1995–2026 | `soho.glb` (114 KB) | Sun-pointing |
| Voyager 1–2 | 1977–2053 | `voyager.glb` (317 KB) | Earth-pointing |

### Procedural 3D Probe Proxies (10 objects · 4 classes · 148–220 tris)

| Class | Tris | Spacecraft |
| --- | ---: | --- |
| `solar-cruiser` | 168 | BepiColombo (2018–2027) · Europa Clipper (2024–2034) · JUICE (2023–2031) · Psyche (2023–2029) |
| `lucy-fan` | 220 | Lucy (2021–2033) |
| `orion-esm` | 184 | Artemis I (Orion) (2022) · Artemis II (Orion Integrity) (2026) |
| `compact-orbiter` | 148 | Chandrayaan-2 orbiter (2019–2026) · Mars Orbiter Mission (Mangalyaan) (2013–2022) · New Horizons (2006–2049) |

## Procedural Earth-Satellite Classes (6)

| Class | Objects | Tris | Matches |
| --- | ---: | ---: | --- |
| `constellation-flat` | 12,683 | 36 | Starlink, OneWeb, Kuiper, Qianfan, G60 |
| `debris` | 10,518 | 36 | Tracked debris |
| `standard-payload` | 6,600 | 48 | Remaining payloads & unknown |
| `rocket-body` | 2,245 | 144 | Spent upper stages |
| `geo-comms` | 1,335 | 100 | GEO payloads |
| `science-telescope` | 10 | 132 | Named observatories & 7 pinned NORADs |

---

*Regenerate with `node scripts/docs/generate-models-summary.mjs`, or export all 33k+ objects locally (gitignored) with `--full-out data/reports/models-and-satellites-full.md`.*
