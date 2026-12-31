# ORCAS — Orbital Risk and Conjunction Assessment System

[![CI](https://github.com/fenilmodi823/orcas/actions/workflows/ci.yml/badge.svg)](https://github.com/fenilmodi823/orcas/actions/workflows/ci.yml)
[![Python 3.15](https://img.shields.io/badge/python-3.15-blue.svg)](https://www.python.org/downloads/)
[![TypeScript](https://img.shields.io/badge/typescript-strict-3178C6.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**Live simulation:** <https://orcas-simulation.vercel.app> · **Portfolio:** <https://orcas-portfolio.vercel.app>

ORCAS is an interactive, browser-based space simulation platform for exploring Earth satellites, major planetary moons, and deep-space missions, built on a probabilistic conjunction-assessment engine. It is **educational and research-demonstration software**, not an operational collision-avoidance system.

---

## Validation and the 2009 reconstruction

Deterministic screening measures only the predicted miss distance between two satellites. On 10 February 2009, deterministic screening predicted Iridium 33 and Cosmos 2251 would miss by **over 500 metres** (CelesTrak SOCRATES's last report before the event said **584 m**). They collided at **11.7 km/s** (as published; ORCAS: **11.647 km/s**).

From the last element sets published *before* the collision, ORCAS's committed golden test (`backend/tests/golden/test_2009_reconstruction.py`) predicts closest approach at **16:55:59.796 UTC** with a **698.0 m** miss — inside SOCRATES's own predicted window — and at the golden test's **20 m** hard-body radius the **maximum collision probability** for that miss exceeds NASA's **1 × 10⁻⁴** threshold.

The backend's exact 2D encounter-plane quadrature (`scipy.integrate.dblquad` in `backend/app/domain/conjunction.py`) is validated against NASA CARA's `Pc2D_Foster` reference on **12 / 12** published benchmark cases, with a worst relative difference of **1.115 × 10⁻⁴** (`backend/tests/golden/test_cara_pc2d_benchmark.py`).

### Maximum probability of collision for public objects

- **Technical explanation:** Public general-perturbations element sets (OMM / TLE) carry no state covariance matrix, and SGP4 produces none. Rather than inventing a covariance, ORCAS rotates a stated covariance only when one is explicitly supplied, and for public-catalogue screening reports the **maximum probability of collision** (`P_max = AR · HBR² / (e · d²)`, Alfano 2005 — the same method CelesTrak's SOCRATES uses) over a family of error ellipses at a **3:1** aspect ratio and **20 m** combined hard-body radius, both stated on screen.
- **Plain explanation:** Public satellite listings tell you roughly where a satellite is, not how wide the error bar around that position is. Guessing an error bar would produce a made-up risk number. Instead, ORCAS calculates the highest collision chance consistent with the predicted miss distance and a stated size and shape of uncertainty, so the user sees an honest upper bound rather than a fake precision figure.

---

## What is built

| Area | Status | What it covers |
| --- | --- | --- |
| **Backend** (`backend/`) | Complete | Strictly layered FastAPI (`api → services → domain`, `infra` at the edge): SGP4 propagation, GMST frame rotation, B-plane projection, exact 2D `P_c`, maximum `P_c`, velocity-pruned catalogue-wide k-d tree screening (`5 km`, `72 h`), SATCAT metadata snapshot export (`OWNER`, `LAUNCH_DATE`, `LAUNCH_SITE`, `OPS_STATUS_CODE`, `RCS`), OMM JSON ingestion, REST API, and golden tests. |
| **Data layer** (`backend/app/workers/`, `scripts/data/`) | Complete | OMM-first ingestion (CelesTrak GP, CelesTrak SATCAT, Space-Track GP), retention, gzip snapshot baking, historical replay (`/api/v1/catalog/replay`), static-site export, Gaia DR3 sky bake, JPL DE421 planet bake, and JPL Horizons moon/spacecraft bake. |
| **Simulation frontend** (`frontend/`, `packages/`) | Complete & live | React 19 + R3F + TypeScript strict: 33k+ GPU point catalogue, header search with curated aliases, full baked-catalogue filters & Operational Constellation Explorer, panel collapse, responsive desktop/tablet/phone layouts (Lighthouse Accessibility 100), live Earth/Sun/Moon ocean sun-glint, cloud-shadow & solar-eclipse umbra shader, 3D reference grids, 10 Feb 2009 Iridium 33 / Cosmos 2251 interactive replay (`/?replay=2009`), 3D Conjunction Miss-Vector & 2D B-Plane Encounter cross-section, $J_2$ differential-offset What-If Δv collision-avoidance sandbox, ground observer & 24-hour Polar Sky-Dome Pass Finder with 3D horizon footprint, NASA Eyes 3D Distance Ruler & 1:1 Compare Size toolbox, 12-stop Guided Tours, 36-bin LEO altitude congestion histogram, GPU trusted-window coverage mask, rotating-Earth WGS84 ground tracks, eccentric-anomaly HEO orbit paths, IST (`UTC+05:30`) + `(UTC)` timestamps, sourced SATCAT/Solar System descriptions, crowding heatmap, CSV ephemeris export, close-approach watch, and reversed-Z camera flight. |
| **Solar System Explorer (S1–S6)** | Complete & live | Lagrange points, JPL DE421 planets (within 1″), real planetary maps & Cassini Saturn rings, 19 major moons with IAU shapes/spin & planetary shadows, 25 deep-space spacecraft (solid flown / dashed predicted paths), Related chips, and computed Events timelines (all sourced, zero hand-typed events). |
| **3D models of famous objects** (`ASSETS.md`) | Complete & live | 44 modelled objects (35 unique licence-clear NASA meshopt + WebP GLBs, real-size framing, 3-axis LVLH satellite attitude, nadir / Earth- or Sun-pointing & JWST sunshield pose, orientation labelled approximate), plus 6 GPU-instanced procedural Earth-satellite class shapes and 4 procedural deep-space probe silhouettes (148–220 triangles) labelled honestly. |
| **Static public site** (`orcas-simulation.vercel.app`) | Complete & live | Serves baked `.json.gz`, `.bin`, and `.glb` assets with zero backend or external CDN calls; displays data provenance, element-set epoch, and screened window on every screen; automated daily `03:00 UTC` Space-Track GP + SATCAT + 72 h screening refresh via `.github/workflows/site-refresh.yml`, `120 KB` runtime Gaia DR3 sky, and WebP / mobile-tiered planetary maps. |
| **Retired ML classifier** (`ml_models/`) | Retired | The shipped Random Forest (`object_classifier.joblib`) scored **0.7604 ± 0.1609** accuracy on a launch-grouped split and is intentionally excluded from all API routes and UI; kept only as a provenance record. |

---

## Running it locally

**Requirement:** Docker Desktop (no host Python, Node, or PostgreSQL install required).

```bash
git clone https://github.com/fenilmodi823/orcas.git
cd orcas
cp .env.example .env
docker compose up -d --build
docker compose run --rm backend uv run alembic upgrade head
```

Open **<http://localhost:5173/>** for the simulation and **<http://localhost:8000/docs>** for the FastAPI docs.

Four services run (`postgres`, `backend` on `:8000`, `worker`, `frontend` on `:5173`); there is no Redis (caching is in-process behind a `CacheService` interface). Database migrations never run automatically on startup, so `alembic upgrade head` creates the schema on a fresh volume. The repo ships **21 synthetic sample OMM fixtures** (`data/sample/`) so the stack boots offline with no API keys.

### Ingesting real orbital data (one-off worker tasks)

Pull CelesTrak GP and SATCAT (no account required):

```bash
docker compose run --rm worker uv run python -m app.workers.tasks.ingest_gp --once
docker compose run --rm worker uv run python -m app.workers.tasks.ingest_satcat --once
docker compose run --rm worker uv run python -m app.workers.tasks.bake_snapshot --once
```

For the full catalogue including debris from Space-Track.org, set `SPACE_TRACK_USERNAME` and `SPACE_TRACK_PASSWORD` in `.env` and run:

```bash
docker compose run --rm worker uv run python -m app.workers.tasks.ingest_spacetrack_gp --once
docker compose run --rm worker uv run python -m app.workers.tasks.ingest_satcat --once
docker compose run --rm worker uv run python -m app.workers.tasks.bake_snapshot --once
docker compose run --rm worker uv run python -m app.workers.tasks.screen_conjunctions --once
```

### Running the static site build

To bake the public static site from your local database and build `frontend/dist` without uploading:

```bash
npm run site:refresh -- --no-upload
```

Preview locally with `npx --prefix frontend vite preview`. To refresh and deploy to Vercel (requires `vercel login` and linked `.vercel/project.json`), run `npm run site:refresh`.

### Running tests and checks

```bash
docker compose run --rm backend uv run pytest
docker compose run --rm backend uv run ruff check .
docker compose run --rm backend uv run mypy app/domain app/services
docker compose run --rm frontend npm run test
docker compose run --rm frontend npm run lint
docker compose run --rm frontend npm run build
```

---

## Research paper

ORCAS is backed by a peer-reviewed paper published in IEEE Xplore:

> **Modi, F. M., Khara, S. V., Tivari, G. D., Patel, J., Patel, P., and Kumawat, G.**
> *Probabilistic Space Debris Conjunction Assessment Using Machine Learning and Covariance Intersection Analysis*,
> **ICSSIT 2026** (Paper ID 1849), technically sponsored by the **IEEE SMC Society**, pp. 1957–1962 (camera-ready / DVD proceedings print pp. 1769–1774; ISBN 979-8-3315-8087-2).
> Accepted 24 June 2026 · presented 28 July 2026 · published on IEEE Xplore 24 August 2026 · DOI [10.1109/ICSSIT69151.2026.11656410](https://doi.org/10.1109/ICSSIT69151.2026.11656410).

Fenil Miteshkumar Modi is first author of this six-author paper and designed and implemented the complete software system.

**As published — what each number rests on** (Table I, 2009 Iridium 33 / Cosmos 2251 at T₀ = 2009-02-10 16:56:00 UTC):

| Quantity | Iridium 33 | Cosmos 2251 | Basis |
| --- | --- | --- | --- |
| Altitude | 788.6 km | 788.6 km | Reproduced from real Space-Track elements (golden test) |
| Lat / Lon | 72.51° N / 97.90° E | 72.51° N / 97.90° E | Reproduced from real Space-Track elements (golden test) |
| Velocity | 7.46 km/s | 7.42 km/s | As published (ORCAS computes 7.47 / 7.47 km/s) |
| det(C) | 2.4 × 10⁴ km² | 4.1 × 10⁴ km² | As published ("simulated covariance matrices", §V.C — not reproducible) |
| D_M | — | 1.84 | As published (depends on simulated covariances above) |
| P_c | — | 4.2 × 10⁻³ | As published (covariances and hard-body radius not stated in paper) |
| Classification | — | CRITICAL ALERT | As published |

The paper's Figs. 1–4 and its classifier figures were drawn by plotting scripts rather than measured from the running system and are not presented here as ORCAS results.

---

## Data attribution

- **Orbital elements & satellite metadata:** CelesTrak GP & SATCAT (<https://celestrak.org>); Space-Track.org (<https://www.space-track.org>), courtesy of USSPACECOM (18th Space Defense Squadron), GP catalogue. Positions are SGP4 propagations, not observations.
- **Planets, moons & deep-space spacecraft:** JPL DE421 (planets interpolated to within 1″) and JPL Horizons (exported 2026-10-06 UTC, static; Jupiter–Neptune at system barycentres).
- **Star sky:** Data from the European Space Agency (ESA) mission [Gaia](https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium ([DPAC](https://www.cosmos.esa.int/web/gaia/dpac/consortium)).
- **Planetary maps, rings & 3D models:** Full per-asset source URLs, credits, and licences are recorded in [`ASSETS.md`](ASSETS.md) and `frontend/public/textures/ASSETS.md`.

---

## License

Released under the [MIT License](LICENSE). **ORCAS is educational and research-demonstration software**; it is not certified or suitable for operational space situational awareness or collision avoidance.
