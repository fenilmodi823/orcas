#!/usr/bin/env node
// Deterministic compact sourced inventory generator for MODELS_AND_SATELLITES.md.
// Uses Node built-ins only (node:fs, node:path, node:url, node:zlib).
//
// Usage:
//   node scripts/docs/generate-models-summary.mjs [--out <path>] [--full-out <path>]
//
// Reads:
//   - frontend/public/models/manifest.json
//   - scripts/models/models.config.json
//   - frontend/public/ephemeris/horizons/manifest.json
//   - frontend/src/renderer/solar/spacecraft.ts
//   - frontend/src/renderer/instanced/satellite-classes.ts
//   - frontend/src/renderer/models/spacecraft-proxy.ts
//   - packages/orcas-physics/src/lagrange.ts & coordinates.ts
//   - data/site/meta.json (optional) & data/site/catalog.json.gz (optional in fresh clones)
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

const LIVE_URL = 'https://orcas-simulation.vercel.app';
const WORKFLOW_PATH = '.github/workflows/site-refresh.yml';
const DEFAULT_OUT = 'MODELS_AND_SATELLITES.md';

function parseArgs(argv) {
  let outPath = DEFAULT_OUT;
  let fullOutPath = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      outPath = argv[i + 1];
      i += 1;
    } else if (arg === '--full-out' && argv[i + 1]) {
      fullOutPath = argv[i + 1];
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/docs/generate-models-summary.mjs [--out <path>] [--full-out <path>]');
      process.exit(0);
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  return { outPath, fullOutPath };
}

function readJson(relPath) {
  return JSON.parse(readFileSync(resolve(REPO_ROOT, relPath), 'utf8'));
}

function readText(relPath) {
  return readFileSync(resolve(REPO_ROOT, relPath), 'utf8');
}

function fmtInt(n) {
  return n.toLocaleString('en-US');
}

function fmtPct(part, total) {
  if (total === 0) return '0.00%';
  return `${((part / total) * 100).toFixed(2)}%`;
}

function escCell(value) {
  return String(value ?? '').replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ').trim();
}

function formatTable(headers, rows, aligns = []) {
  const sep = headers.map((_, idx) => {
    const a = aligns[idx] ?? 'left';
    if (a === 'right') return '---:';
    if (a === 'center') return ':---:';
    return '---';
  });
  const lines = [
    `| ${headers.map(escCell).join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...rows.map((r) => `| ${r.map(escCell).join(' | ')} |`),
  ];
  return lines.join('\n');
}

function parsePhysicsConstants() {
  const lagrangeSrc = readText('packages/orcas-physics/src/lagrange.ts');
  const coordsSrc = readText('packages/orcas-physics/src/coordinates.ts');
  const gmMatch = lagrangeSrc.match(/export const GM_EARTH\s*=\s*([0-9_.]+);/);
  const aMatch = coordsSrc.match(/export const WGS84_A_KM\s*=\s*([0-9_.]+);/);
  if (!gmMatch || !aMatch) {
    throw new Error('Could not parse GM_EARTH or WGS84_A_KM from packages/orcas-physics/src/');
  }
  return {
    gmEarth: Number(gmMatch[1].replaceAll('_', '')),
    wgs84A: Number(aMatch[1].replaceAll('_', '')),
  };
}

function parseWorkflowCron() {
  const rel = WORKFLOW_PATH;
  if (!existsSync(resolve(REPO_ROOT, rel))) return null;
  const src = readText(rel);
  const cronMatch = src.match(/cron:\s*'([^']+)'/);
  const hoursMatch = src.match(/hours:\s*[\r\n]+[\s\S]*?default:\s*'([^']+)'/);
  return {
    cron: cronMatch ? cronMatch[1] : null,
    screeningHours: hoursMatch ? hoursMatch[1] : null,
  };
}

function parseSpacecraftRegistry() {
  const src = readText('frontend/src/renderer/solar/spacecraft.ts');
  const entries = [];
  const re = /sc\('([^']+)',\s*'([^']+)',\s*(-?\d+),\s*(\d+),\s*(\d+)\)/g;
  for (const m of src.matchAll(re)) {
    entries.push({
      id: m[1],
      name: m[2],
      naifId: Number(m[3]),
      yearFrom: Number(m[4]),
      yearTo: Number(m[5]),
    });
  }
  if (entries.length === 0) {
    throw new Error('Could not parse SPACECRAFT entries from frontend/src/renderer/solar/spacecraft.ts');
  }
  const creditMatch = src.match(/export const SPACECRAFT_CREDIT\s*=\s*'([^']+)';/);
  const exportDateMatch = creditMatch?.[1].match(/exported\s+(\d{4}-\d{2}-\d{2}\s+UTC)/);
  return {
    entries,
    exportDate: exportDateMatch ? exportDateMatch[1] : 'unknown date',
  };
}

function countBoxTris() {
  return 12;
}

function countCylTris(segs) {
  return segs * 4;
}

function parseTier1Classes() {
  const src = readText('frontend/src/renderer/instanced/satellite-classes.ts');
  const idsMatch = src.match(/export const PROXY_SHAPE_IDS\s*=\s*\[([\s\S]*?)\]\s*as const;/);
  if (!idsMatch) {
    throw new Error('Could not parse PROXY_SHAPE_IDS from satellite-classes.ts');
  }
  const shapeIds = [...idsMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

  const indexBlock = src.match(/export const PROXY_SHAPE_INDEX[\s\S]*?=\s*\{([\s\S]*?)\};/);
  const indexMap = new Map();
  if (indexBlock) {
    for (const m of indexBlock[1].matchAll(/(?:'([^']+)'|(\w+)):\s*(\d+)/g)) {
      indexMap.set(m[1] ?? m[2], Number(m[3]));
    }
  }

  const telescopeNoradsMatch = src.match(/const TELESCOPE_NORADS\s*=\s*new Set<string>\(\[([\s\S]*?)\]\);/);
  const telescopeNorads = new Set(
    telescopeNoradsMatch ? [...telescopeNoradsMatch[1].matchAll(/'(\d+)'/g)].map((m) => m[1]) : [],
  );
  const telescopeReMatch = src.match(/const TELESCOPE_NAME_RE\s*=\s*\/((?:\\.|[^/])+)\/([a-z]*);/);
  const constellationReMatch = src.match(/const CONSTELLATION_NAME_RE\s*=\s*\/((?:\\.|[^/])+)\/([a-z]*);/);
  const debRbReMatch = src.match(/const DEBRIS_OR_RB_TAG_RE\s*=\s*\/((?:\\.|[^/])+)\/([a-z]*);/);
  if (!telescopeReMatch || !constellationReMatch || !debRbReMatch) {
    throw new Error('Could not parse Tier 1 classification regexes from satellite-classes.ts');
  }
  const telescopeRe = new RegExp(telescopeReMatch[1], telescopeReMatch[2]);
  const constellationRe = new RegExp(constellationReMatch[1], constellationReMatch[2]);
  const debRbRe = new RegExp(debRbReMatch[1], debRbReMatch[2]);

  const partsBlockMatch = src.match(/const SHAPE_PARTS[\s\S]*?=\s*\{([\s\S]*?)\r?\n\};/);
  if (!partsBlockMatch) {
    throw new Error('Could not parse SHAPE_PARTS from satellite-classes.ts');
  }
  const partsBlock = partsBlockMatch[1];

  const classDescriptions = {
    'constellation-flat': 'Flat bus with single solar wing (`PAYLOAD`/`UNKNOWN` matching `STARLINK`, `ONEWEB`, `KUIPER`, `QIANFAN`, `G60`)',
    'geo-comms': 'Box bus with twin solar wings and dual dish reflectors (`PAYLOAD` in `GEO`)',
    'science-telescope': 'Cylindrical optical tube, aperture ring, skewed baffle, and twin wings (named observatories & 7 pinned NORAD IDs)',
    'rocket-body': 'Three-stage cylindrical booster with engine skirt and adapter cone (`ROCKET BODY`)',
    debris: 'Three sheared, tumbled structural plates/fragments (`DEBRIS`)',
    'standard-payload': 'Box bus with nadir-pointing nub (`+Y`) and twin solar wings (remaining `PAYLOAD`/`UNKNOWN`)',
  };

  function extractArrayBody(srcText, keyToken) {
    const startMatch = srcText.match(new RegExp(`(?:'${keyToken.replaceAll('-', '\\-')}'|\\b${keyToken.replaceAll('-', '\\-')}\\b):\\s*\\[`));
    if (!startMatch || startMatch.index === undefined) return null;
    const openIdx = startMatch.index + startMatch[0].length - 1;
    let depth = 0;
    for (let i = openIdx; i < srcText.length; i += 1) {
      if (srcText[i] === '[') depth += 1;
      else if (srcText[i] === ']') {
        depth -= 1;
        if (depth === 0) return srcText.slice(openIdx + 1, i);
      }
    }
    return null;
  }

  const classes = shapeIds.map((id) => {
    const body = extractArrayBody(partsBlock, id);
    if (body === null) {
      throw new Error(`Could not parse SHAPE_PARTS block for "${id}"`);
    }
    let tris = 0;
    let boxes = 0;
    let cyls = 0;
    for (const partMatch of body.matchAll(/kind:\s*'(\w+)'([^}]*)/g)) {
      const kind = partMatch[1];
      if (kind === 'box') {
        boxes += 1;
        tris += countBoxTris();
      } else if (kind === 'cyl') {
        const segMatch = partMatch[2].match(/segs:\s*(\d+)/);
        if (!segMatch) throw new Error(`Missing segs for cyl in "${id}"`);
        cyls += 1;
        tris += countCylTris(Number(segMatch[1]));
      }
    }
    const partParts = [];
    if (boxes > 0) partParts.push(`${boxes} box${boxes === 1 ? '' : 'es'}`);
    if (cyls > 0) partParts.push(`${cyls} cylinder${cyls === 1 ? '' : 's'}`);
    return {
      id,
      index: indexMap.get(id) ?? -1,
      tris,
      partsSummary: partParts.join(' + '),
      description: classDescriptions[id] ?? 'Procedural Tier 1 silhouette',
    };
  });

  function classify(name, norad, type, orbitClass) {
    if (type === 'DEBRIS') return 'debris';
    if (type === 'ROCKET BODY') return 'rocket-body';
    if (telescopeNorads.has(norad) || telescopeRe.test(name)) return 'science-telescope';
    if ((type === 'PAYLOAD' || type === 'UNKNOWN') && !debRbRe.test(name) && constellationRe.test(name)) {
      return 'constellation-flat';
    }
    if (type === 'PAYLOAD' && orbitClass === 'GEO') return 'geo-comms';
    return 'standard-payload';
  }

  return { classes, classify };
}

function parseDeepSpaceProxyTriangles() {
  const src = readText('frontend/src/renderer/models/spacecraft-proxy.ts');
  const fnMatch = src.match(/export function createDeepSpaceProbeGeometry\(\)[\s\S]*?const parts:[^=]*=\s*\[([\s\S]*?)\];/);
  if (!fnMatch) {
    throw new Error('Could not parse createDeepSpaceProbeGeometry parts from spacecraft-proxy.ts');
  }
  const body = fnMatch[1];
  let tris = 0;
  for (const m of body.matchAll(/makeZAlignedCylinder\([^,]+,[^,]+,[^,]+,\s*(\d+),/g)) {
    tris += countCylTris(Number(m[1]));
  }
  for (const _ of body.matchAll(/makeBoxPart\(/g)) {
    tris += countBoxTris();
  }
  if (tris === 0) {
    throw new Error('Parsed 0 triangles for deep-space probe proxy');
  }
  return tris;
}

function normalizeObjectType(raw) {
  const upper = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (upper === 'PAYLOAD') return 'PAYLOAD';
  if (upper === 'ROCKET BODY') return 'ROCKET BODY';
  if (upper === 'DEBRIS') return 'DEBRIS';
  return 'UNKNOWN';
}

function deriveOrbitClass(meanMotionRevDay, eccentricity, gmEarth, wgs84A) {
  if (eccentricity > 0.25) return 'HEO';
  const meanMotionRadS = (meanMotionRevDay * 2 * Math.PI) / 86400;
  if (meanMotionRadS <= 0 || !Number.isFinite(meanMotionRadS)) return 'UNKNOWN';
  const semiMajorAxisKm = Math.cbrt(gmEarth / (meanMotionRadS * meanMotionRadS));
  const altitudeKm = semiMajorAxisKm - wgs84A;
  if (altitudeKm < 2000) return 'LEO';
  if (altitudeKm < 35286) return 'MEO';
  return 'GEO';
}

function keyId(key) {
  return key.kind === 'norad' ? `norad:${key.norad}` : `spacecraft:${key.id}`;
}

function resourceNameFromSource(sourcePath) {
  if (!sourcePath) return '—';
  return basename(sourcePath).replace(/\.glb$/i, '');
}

function loadSnapshot() {
  const metaPath = resolve(REPO_ROOT, 'data/site/meta.json');
  const catalogPath = resolve(REPO_ROOT, 'data/site/catalog.json.gz');
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : null;
  if (!existsSync(catalogPath)) {
    return { available: false, meta, catalog: null, metaSource: meta ? 'data/site/meta.json' : null };
  }
  const catalog = JSON.parse(gunzipSync(readFileSync(catalogPath), 'utf8'));
  const metaSource = meta
    ? 'data/site/meta.json + data/site/catalog.json.gz'
    : 'data/site/catalog.json.gz (data/site/meta.json absent)';
  return { available: true, meta, catalog, metaSource };
}

function computeCatalogStats(catalog, physics, classifyTier1, earthModelNorads) {
  const records = catalog.records ?? [];
  const byNorad = new Map();
  const typeCounts = { PAYLOAD: 0, DEBRIS: 0, 'ROCKET BODY': 0, UNKNOWN: 0 };
  const unknownRawBreakdown = new Map();
  const orbitCounts = { LEO: 0, MEO: 0, GEO: 0, HEO: 0, UNKNOWN: 0 };
  const familyCounts = new Map();
  const tier1Counts = new Map();

  for (const r of records) {
    const norad = String(r.NORAD_CAT_ID);
    const name = String(r.OBJECT_NAME ?? '').trim();
    const normType = normalizeObjectType(r.OBJECT_TYPE);
    const orbit = deriveOrbitClass(Number(r.MEAN_MOTION), Number(r.ECCENTRICITY), physics.gmEarth, physics.wgs84A);

    byNorad.set(norad, { record: r, name, normType, orbit });
    typeCounts[normType] += 1;
    if (normType === 'UNKNOWN') {
      const rawLabel = r.OBJECT_TYPE === null || r.OBJECT_TYPE === undefined || r.OBJECT_TYPE === ''
        ? 'missing/null'
        : String(r.OBJECT_TYPE);
      unknownRawBreakdown.set(rawLabel, (unknownRawBreakdown.get(rawLabel) ?? 0) + 1);
    }
    orbitCounts[orbit] = (orbitCounts[orbit] ?? 0) + 1;

    const firstToken = name.toUpperCase().split(/[\s\-(\/]+/)[0] || 'UNKNOWN';
    familyCounts.set(firstToken, (familyCounts.get(firstToken) ?? 0) + 1);

    if (!earthModelNorads.has(norad)) {
      const cls = classifyTier1(name, norad, normType, orbit);
      tier1Counts.set(cls, (tier1Counts.get(cls) ?? 0) + 1);
    }
  }

  const topFamilies = [...familyCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20);

  return {
    total: records.length,
    byNorad,
    typeCounts,
    unknownRawBreakdown,
    orbitCounts,
    topFamilies,
    tier1Counts,
    records,
  };
}

function buildMarkdown({
  snapshot,
  stats,
  manifest,
  configByKey,
  horizons,
  spacecraftRegistry,
  tier1,
  probeProxyTris,
  workflow,
  includeFullCatalog,
  uniqueGlbCount,
  uniqueGlbBytes,
  earthModels,
  scModels,
}) {
  const totalModels = manifest.models.length;
  const totalMiB = (uniqueGlbBytes / (1024 * 1024)).toFixed(2);
  const totalMB = (uniqueGlbBytes / 1e6).toFixed(2);

  const scById = new Map(spacecraftRegistry.entries.map((s) => [s.id, s]));
  const scModelById = new Map(scModels.map((m) => [m.key.id, m]));
  const hzObjects = horizons.objects ?? {};

  const dataAsOf = snapshot.meta?.data_as_of ?? snapshot.catalog?.data_as_of ?? null;
  const bakedAt = snapshot.meta?.baked_at ?? snapshot.meta?.generated_at ?? snapshot.catalog?.generated_at ?? null;
  const sourceLabel = snapshot.catalog?.source ?? snapshot.meta?.source ?? 'unavailable';
  const attribution = snapshot.catalog?.attribution ?? '';

  const lines = [];
  lines.push('# ORCAS — 3D Models & Ingested Satellites Catalogue');
  lines.push('');
  lines.push(
    `> Deterministic inventory of every NASA 3D spacecraft model shipped by ORCAS, every JPL Horizons deep-space spacecraft, and the Earth-orbiting satellite snapshot served at <${LIVE_URL}>. Regenerated with \`node scripts/docs/generate-models-summary.mjs\`.`,
  );
  lines.push('');
  lines.push('## 1. Live Snapshot Summary');
  lines.push('');

  const scheduleSummary = workflow?.cron
    ? `Daily (\`${workflow.cron}\` UTC) via \`${WORKFLOW_PATH}\`${workflow.screeningHours ? ` (${workflow.screeningHours} h default screening window)` : ''}`
    : `Configured in \`${WORKFLOW_PATH}\``;

  const totalEarthCell = snapshot.available
    ? `**${fmtInt(stats.total)}** on-orbit objects (${fmtInt(stats.typeCounts.PAYLOAD)} payloads, ${fmtInt(stats.typeCounts.DEBRIS)} debris, ${fmtInt(stats.typeCounts['ROCKET BODY'])} rocket bodies, ${fmtInt(stats.typeCounts.UNKNOWN)} unknown)`
    : 'Snapshot unavailable (`data/site/catalog.json.gz` not present in this checkout)';

  const summaryRows = [
    ['**Live Website**', `<${LIVE_URL}>`],
    ['**Snapshot Data As Of (UTC)**', dataAsOf ? `\`${dataAsOf}\`` : 'Unavailable'],
    ['**Baked At (UTC)**', bakedAt ? `\`${bakedAt}\`` : 'Unavailable'],
    ['**Snapshot Metadata Source**', snapshot.metaSource ? `\`${snapshot.metaSource}\`` : 'Unavailable'],
    [
      '**Primary Catalogue Source**',
      attribution ? `\`${sourceLabel}\` — ${attribution}` : `\`${sourceLabel}\``,
    ],
    ['**Total Ingested Earth-Orbiting Objects**', totalEarthCell],
    [
      '**Ingested Deep-Space & Planetary Spacecraft**',
      `**${spacecraftRegistry.entries.length}** (JPL Horizons static export, ${spacecraftRegistry.exportDate})`,
    ],
    [
      '**3D NASA Spacecraft Models**',
      `**${totalModels} modelled objects** (**${uniqueGlbCount} unique \`.glb\` files**, ${totalMiB} MiB / ${totalMB} MB total on disk)`,
    ],
    [
      '**Procedural 3D Fallbacks**',
      `**${tier1.classes.length}** GPU-instanced Earth-satellite classes + **1** deep-space probe proxy (${probeProxyTris} tris)`,
    ],
    ['**Automated Daily Refresh**', scheduleSummary],
  ];
  lines.push(formatTable(['Metric', 'Value'], summaryRows));
  lines.push('');

  if (snapshot.available) {
    const unknownDetail = [...stats.unknownRawBreakdown.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `\`${k}\`: ${fmtInt(v)}`)
      .join(', ');

    lines.push('### Breakdown by Object Type');
    lines.push('');
    lines.push(
      formatTable(
        ['Object Type', 'Count', 'Share', 'Notes'],
        [
          ['PAYLOAD', fmtInt(stats.typeCounts.PAYLOAD), fmtPct(stats.typeCounts.PAYLOAD, stats.total), 'Active and inactive spacecraft'],
          ['DEBRIS', fmtInt(stats.typeCounts.DEBRIS), fmtPct(stats.typeCounts.DEBRIS, stats.total), 'Tracked fragmentation and mission debris'],
          ['ROCKET BODY', fmtInt(stats.typeCounts['ROCKET BODY']), fmtPct(stats.typeCounts['ROCKET BODY'], stats.total), 'Spent upper stages'],
          [
            'UNKNOWN',
            fmtInt(stats.typeCounts.UNKNOWN),
            fmtPct(stats.typeCounts.UNKNOWN, stats.total),
            unknownDetail ? `Raw values: ${unknownDetail}` : 'Unclassified records',
          ],
        ],
        ['left', 'right', 'right', 'left'],
      ),
    );
    lines.push('');

    lines.push('### Breakdown by Orbit Class');
    lines.push('');
    const orbitRows = [
      ['LEO', fmtInt(stats.orbitCounts.LEO), fmtPct(stats.orbitCounts.LEO, stats.total), 'Eccentricity ≤ 0.25, mean altitude < 2,000 km'],
      ['MEO', fmtInt(stats.orbitCounts.MEO), fmtPct(stats.orbitCounts.MEO, stats.total), 'Eccentricity ≤ 0.25, 2,000 km ≤ altitude < 35,286 km'],
      ['GEO', fmtInt(stats.orbitCounts.GEO), fmtPct(stats.orbitCounts.GEO, stats.total), 'Eccentricity ≤ 0.25, altitude ≥ 35,286 km'],
      ['HEO', fmtInt(stats.orbitCounts.HEO), fmtPct(stats.orbitCounts.HEO, stats.total), 'Eccentricity > 0.25'],
    ];
    if (stats.orbitCounts.UNKNOWN > 0) {
      orbitRows.push(['UNKNOWN', fmtInt(stats.orbitCounts.UNKNOWN), fmtPct(stats.orbitCounts.UNKNOWN, stats.total), 'Non-positive mean motion']);
    }
    lines.push(formatTable(['Orbit Class', 'Count', 'Share', 'Band Rule (`catalog-validate.ts`)'], orbitRows, ['left', 'right', 'right', 'left']));
    lines.push('');

    lines.push('### Top 20 Constellations & Object Families');
    lines.push('');
    const familyRows = stats.topFamilies.map(([family, count], idx) => [
      String(idx + 1),
      family,
      fmtInt(count),
      fmtPct(count, stats.total),
    ]);
    lines.push(formatTable(['Rank', 'Family Token', 'Objects', 'Share'], familyRows, ['right', 'left', 'right', 'right']));
    lines.push('');
    lines.push('Family tokens are grouped deterministically by the first whitespace-, hyphen-, parenthesis-, or slash-delimited token of `OBJECT_NAME`.');
    lines.push('');
  } else {
    lines.push('> **Note:** `data/site/catalog.json.gz` is absent in this checkout, so live catalogue counts, orbit-class breakdowns, and top-20 families are omitted. Re-run after refreshing or downloading `data/site/`.');
    lines.push('');
  }

  lines.push(`## 2. All ${totalModels} NASA 3D Models (${uniqueGlbCount} Unique GLB Files)`);
  lines.push('');
  lines.push(
    `Every 3D model below is sourced from NASA 3D Resources (public domain / free without copyright), meshopt + WebP compressed via \`npm run models:build\`, scaled to real physical dimensions, and audited for agency logos. Shared \`.glb\` binaries (\`mms.glb\`, \`tdrs.glb\`, \`themis.glb\`, \`voyager.glb\`, \`pioneer-10.glb\`) are counted once in the **${totalMiB} MiB** unique asset total.`,
  );
  lines.push('');

  lines.push(`### 2.1 Earth-Orbiting Satellites with 3D Models (${earthModels.length})`);
  lines.push('');

  const earthRows = earthModels.map((m, idx) => {
    const cfg = configByKey.get(keyId(m.key));
    const fileName = basename(m.file);
    const rec = snapshot.available ? stats.byNorad.get(m.key.norad) : null;
    const satName = rec ? rec.name : (cfg?.id ?? m.key.norad);
    const status = !snapshot.available
      ? 'Snapshot unavailable'
      : rec
        ? 'In live catalogue'
        : 'Absent in snapshot';
    const srcUrl = cfg?.sourceUrl ?? m.sourceUrl;
    return [
      String(idx + 1),
      `\`${m.key.norad}\``,
      satName,
      resourceNameFromSource(cfg?.source),
      `\`${fileName}\``,
      String(m.realSizeM),
      (m.bytesAfter / 1024).toFixed(1),
      fmtInt(m.trianglesAfter),
      status,
      m.credit,
      `[NASA 3D](${srcUrl})`,
    ];
  });
  lines.push(
    formatTable(
      ['#', 'NORAD ID', 'Satellite Name', 'NASA 3D Resource', 'GLB File', 'Real Size (m)', 'File Size (KB)', 'Triangles', 'Catalogue Status', 'Credit', 'Source'],
      earthRows,
      ['right', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'left', 'left', 'left'],
    ),
  );
  lines.push('');

  lines.push(`#### Procedural Tier 1 Earth-Satellite Classes (${tier1.classes.length})`);
  lines.push('');
  lines.push(
    'Unmodelled Earth-orbiting objects are rendered via GPU-instanced low-poly 3D silhouettes defined in `frontend/src/renderer/instanced/satellite-classes.ts` (`+Y` = nadir):',
  );
  lines.push('');
  const tier1Headers = snapshot.available
    ? ['Class ID', 'Index', 'Triangles', 'Unmodelled Objects', 'Parts', 'Classification Rule']
    : ['Class ID', 'Index', 'Triangles', 'Parts', 'Classification Rule'];
  const tier1Aligns = snapshot.available
    ? ['left', 'right', 'right', 'right', 'left', 'left']
    : ['left', 'right', 'right', 'left', 'left'];
  const tier1Rows = tier1.classes.map((c) => {
    const base = [`\`${c.id}\``, String(c.index), fmtInt(c.tris)];
    if (snapshot.available) {
      base.push(fmtInt(stats.tier1Counts.get(c.id) ?? 0));
    }
    base.push(c.partsSummary, c.description);
    return base;
  });
  lines.push(formatTable(tier1Headers, tier1Rows, tier1Aligns));
  lines.push('');

  lines.push(`### 2.2 Deep-Space & Planetary Spacecraft with 3D Models (${scModels.length})`);
  lines.push('');
  const scModelRows = scModels.map((m, idx) => {
    const cfg = configByKey.get(keyId(m.key));
    const sc = scById.get(m.key.id);
    const fileName = basename(m.file);
    const poseTarget = m.poseTarget ?? cfg?.poseTarget ?? 'earth';
    const poseLabel = poseTarget === 'sun' ? 'Sun' : (m.poseTarget || cfg?.poseTarget ? 'Earth' : 'Earth (default)');
    const note = m.sisterNote ?? cfg?.sisterNote ?? '—';
    const srcUrl = cfg?.sourceUrl ?? m.sourceUrl;
    return [
      String(idx + 1),
      `\`${m.key.id}\``,
      sc?.name ?? m.key.id,
      sc ? `\`${sc.naifId}\`` : '—',
      `\`${fileName}\``,
      String(m.realSizeM),
      (m.bytesAfter / 1024).toFixed(1),
      fmtInt(m.trianglesAfter),
      poseLabel,
      note,
      m.credit,
      `[NASA 3D](${srcUrl})`,
    ];
  });
  lines.push(
    formatTable(
      ['#', 'Spacecraft ID', 'Spacecraft Name', 'NAIF ID', 'GLB File', 'Real Size (m)', 'File Size (KB)', 'Triangles', 'Pose Target', 'Notes', 'Credit', 'Source'],
      scModelRows,
      ['right', 'left', 'left', 'right', 'left', 'right', 'right', 'right', 'left', 'left', 'left', 'left'],
    ),
  );
  lines.push('');

  lines.push(`## 3. All ${spacecraftRegistry.entries.length} Ingested Deep-Space & Planetary Spacecraft (JPL Horizons)`);
  lines.push('');
  lines.push(
    `Ephemeris spans and designators are read from \`frontend/public/ephemeris/horizons/manifest.json\` (exported ${spacecraftRegistry.exportDate}). Unmodelled spacecraft render with the procedural 3D deep-space probe silhouette (\`frontend/src/renderer/models/spacecraft-proxy.ts\`, ${probeProxyTris} tris, \`+Z\` high-gain dish oriented toward Earth).`,
  );
  lines.push('');

  const hzRows = spacecraftRegistry.entries.map((sc, idx) => {
    const objMeta = hzObjects[String(sc.naifId)] ?? {};
    const series = (horizons.series ?? []).filter((s) => s.target === sc.naifId);
    const minY = series.length > 0 ? Math.min(...series.map((s) => Number(String(s.start).slice(0, 4)))) : sc.yearFrom;
    const maxY = series.length > 0 ? Math.max(...series.map((s) => Number(String(s.stop).slice(0, 4)))) : sc.yearTo;
    const model = scModelById.get(sc.id);
    const cfg = model ? configByKey.get(keyId(model.key)) : null;
    let modelStatus;
    if (model) {
      const fileName = basename(model.file);
      const sister = model.sisterNote ?? cfg?.sisterNote;
      modelStatus = sister
        ? `\`${fileName}\` (${sister})`
        : `\`${fileName}\` (${resourceNameFromSource(cfg?.source)})`;
    } else {
      modelStatus = `Procedural 3D probe proxy (${probeProxyTris} tris)`;
    }
    const fitLabel = objMeta.fitThrough
      ? String(objMeta.fitThrough)
      : objMeta.lastContact
        ? `Last contact ${objMeta.lastContact}`
        : '—';
    return [
      String(idx + 1),
      `\`${sc.id}\``,
      objMeta.name ?? sc.name,
      `\`${sc.naifId}\``,
      objMeta.designator ? `\`${objMeta.designator}\`` : '—',
      `${minY}–${maxY}`,
      fitLabel,
      modelStatus,
    ];
  });
  lines.push(
    formatTable(
      ['#', 'Spacecraft ID', 'Spacecraft Name', 'NAIF ID', 'Designator', 'Ephemeris Span', 'Fit Through', '3D Model'],
      hzRows,
      ['right', 'left', 'left', 'right', 'left', 'left', 'left', 'left'],
    ),
  );
  lines.push('');

  if (includeFullCatalog && snapshot.available) {
    lines.push(`## 4. Complete Ingested Earth-Orbiting Satellite Catalogue (${fmtInt(stats.total)} Objects)`);
    lines.push('');
    lines.push(
      `All **${fmtInt(stats.total)}** on-orbit objects in \`data/site/catalog.json.gz\` as of \`${dataAsOf}\`, sorted numerically by NORAD Catalogue ID.`,
    );
    lines.push('');
    const modelFileByNorad = new Map(earthModels.map((m) => [m.key.norad, basename(m.file)]));
    const sortedRecords = [...stats.records].sort((a, b) => Number(a.NORAD_CAT_ID) - Number(b.NORAD_CAT_ID));
    const fullHeader = [
      '| NORAD ID | Object Name | Int\'l Designator | Type | Orbit | Incl. (°) | Mean Motion (rev/d) | Eccentricity | Epoch (UTC) | 3D Representation |',
      '| ---: | --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |',
    ];
    const fullRows = sortedRecords.map((r) => {
      const norad = String(r.NORAD_CAT_ID);
      const name = String(r.OBJECT_NAME ?? '').trim();
      const normType = normalizeObjectType(r.OBJECT_TYPE);
      const orbit = deriveOrbitClass(Number(r.MEAN_MOTION), Number(r.ECCENTRICITY), parsePhysicsConstantsMemo.gmEarth, parsePhysicsConstantsMemo.wgs84A);
      const rep = modelFileByNorad.has(norad)
        ? `\`${modelFileByNorad.get(norad)}\``
        : tier1.classify(name, norad, normType, orbit);
      const epoch = String(r.EPOCH ?? '').replace('+00:00', 'Z');
      return `| ${norad} | ${escCell(name)} | ${escCell(r.OBJECT_ID ?? '')} | ${normType} | ${orbit} | ${Number(r.INCLINATION).toFixed(2)} | ${Number(r.MEAN_MOTION).toFixed(4)} | ${Number(r.ECCENTRICITY).toFixed(5)} | ${escCell(epoch)} | ${rep} |`;
    });
    lines.push(...fullHeader, ...fullRows);
    lines.push('');
  } else {
    lines.push('## 4. Full Per-Satellite Catalogue Export');
    lines.push('');
    lines.push(
      'The committed summary intentionally omits the 33k-row Earth-orbiting table to keep the repository lean. Export the complete per-satellite catalogue locally to gitignored `data/reports/` with:',
    );
    lines.push('');
    lines.push('```bash');
    lines.push('node scripts/docs/generate-models-summary.mjs --full-out data/reports/models-and-satellites-full.md');
    lines.push('```');
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

const parsePhysicsConstantsMemo = parsePhysicsConstants();

function main() {
  const { outPath, fullOutPath } = parseArgs(process.argv.slice(2));
  const manifest = readJson('frontend/public/models/manifest.json');
  const config = readJson('scripts/models/models.config.json');
  const horizons = readJson('frontend/public/ephemeris/horizons/manifest.json');
  const spacecraftRegistry = parseSpacecraftRegistry();
  const tier1 = parseTier1Classes();
  const probeProxyTris = parseDeepSpaceProxyTriangles();
  const workflow = parseWorkflowCron();
  const snapshot = loadSnapshot();

  const configByKey = new Map(config.map((c) => [keyId(c.key), c]));

  // Verify every GLB referenced by the manifest exists on disk and matches bytesAfter.
  const uniqueFiles = new Map();
  for (const m of manifest.models) {
    const diskPath = resolve(REPO_ROOT, 'frontend/public', m.file.replace(/^\//, ''));
    if (!existsSync(diskPath)) {
      throw new Error(`Missing GLB asset referenced by manifest: ${diskPath}`);
    }
    const diskSize = statSync(diskPath).size;
    if (diskSize !== m.bytesAfter) {
      throw new Error(`Size mismatch for ${m.file}: disk ${diskSize} !== manifest bytesAfter ${m.bytesAfter}`);
    }
    uniqueFiles.set(m.file, diskSize);
  }
  const uniqueGlbBytes = [...uniqueFiles.values()].reduce((acc, n) => acc + n, 0);

  const earthModels = manifest.models
    .filter((m) => m.key.kind === 'norad')
    .sort((a, b) => basename(a.file).localeCompare(basename(b.file)) || Number(a.key.norad) - Number(b.key.norad));
  const scModels = manifest.models
    .filter((m) => m.key.kind === 'spacecraft')
    .sort((a, b) => a.key.id.localeCompare(b.key.id));

  const earthModelNorads = new Set(earthModels.map((m) => m.key.norad));
  const stats = snapshot.available
    ? computeCatalogStats(snapshot.catalog, parsePhysicsConstantsMemo, tier1.classify, earthModelNorads)
    : null;

  const commonArgs = {
    snapshot,
    stats,
    manifest,
    configByKey,
    horizons,
    spacecraftRegistry,
    tier1,
    probeProxyTris,
    workflow,
    uniqueGlbCount: uniqueFiles.size,
    uniqueGlbBytes,
    earthModels,
    scModels,
  };

  const summaryMd = buildMarkdown({ ...commonArgs, includeFullCatalog: false });
  const resolvedOut = resolve(REPO_ROOT, outPath);
  mkdirSync(dirname(resolvedOut), { recursive: true });
  writeFileSync(resolvedOut, summaryMd, 'utf8');
  console.log(`Wrote ${resolvedOut} (${Buffer.byteLength(summaryMd, 'utf8')} bytes)`);

  if (fullOutPath) {
    if (!snapshot.available) {
      console.warn('Warning: --full-out requested but data/site/catalog.json.gz is absent; full table omitted.');
    }
    const fullMd = buildMarkdown({ ...commonArgs, includeFullCatalog: true });
    const resolvedFullOut = resolve(REPO_ROOT, fullOutPath);
    mkdirSync(dirname(resolvedFullOut), { recursive: true });
    writeFileSync(resolvedFullOut, fullMd, 'utf8');
    console.log(`Wrote ${resolvedFullOut} (${Buffer.byteLength(fullMd, 'utf8')} bytes)`);
  }
}

main();
