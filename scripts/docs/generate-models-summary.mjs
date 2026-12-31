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
//   - frontend/src/renderer/models/spacecraft-proxy.ts & spacecraft-proxy-shapes.ts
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
    'constellation-flat': 'Starlink, OneWeb, Kuiper, Qianfan, G60',
    'geo-comms': 'GEO payloads',
    'science-telescope': `Named observatories & ${telescopeNorads.size} pinned NORADs`,
    'rocket-body': 'Spent upper stages',
    debris: 'Tracked debris',
    'standard-payload': 'Remaining payloads & unknown',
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
  const proxySrc = readText('frontend/src/renderer/models/spacecraft-proxy.ts');
  const shapesSrc = readText('frontend/src/renderer/models/spacecraft-proxy-shapes.ts');

  const typeMatch = proxySrc.match(/export type DeepSpaceProxyClass\s*=([\s\S]*?);/);
  if (!typeMatch) {
    throw new Error('Could not parse DeepSpaceProxyClass from spacecraft-proxy.ts');
  }
  const classes = [...typeMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (classes.length === 0) {
    throw new Error('Parsed 0 classes from DeepSpaceProxyClass');
  }

  const mapMatch = proxySrc.match(/const SPACECRAFT_CLASS_MAP[^=]*=\s*\{([\s\S]*?)\};/);
  if (!mapMatch) {
    throw new Error('Could not parse SPACECRAFT_CLASS_MAP from spacecraft-proxy.ts');
  }
  const classMap = new Map();
  for (const m of mapMatch[1].matchAll(/(?:'([^']+)'|(\w+)):\s*'([^']+)'/g)) {
    classMap.set(m[1] ?? m[2], m[3]);
  }

  const defaultMatch = proxySrc.match(/SPACECRAFT_CLASS_MAP\[spacecraftId\]\s*\?\?\s*'([^']+)'/);
  const defaultClass = defaultMatch ? defaultMatch[1] : 'compact-orbiter';

  const switchMatch = proxySrc.match(/export function createDeepSpaceProxyGeometry[\s\S]*?switch\s*\(cls\)\s*\{([\s\S]*?)\r?\n\}/);
  if (!switchMatch) {
    throw new Error('Could not parse createDeepSpaceProxyGeometry switch from spacecraft-proxy.ts');
  }
  const builderByClass = new Map();
  for (const m of switchMatch[1].matchAll(/case\s+'([^']+)':\s*return\s+(build\w+)\(\);/g)) {
    builderByClass.set(m[1], m[2]);
  }

  const classTris = new Map();
  for (const cls of classes) {
    const fnName = builderByClass.get(cls);
    if (!fnName) {
      throw new Error(`Missing builder function mapping for DeepSpaceProxyClass "${cls}"`);
    }
    const fnMatch = shapesSrc.match(
      new RegExp(`export function ${fnName}\\([^)]*\\):\\s*BufferGeometry\\s*\\{([\\s\\S]*?)\\r?\\n\\}`),
    );
    if (!fnMatch) {
      throw new Error(`Could not parse ${fnName} from spacecraft-proxy-shapes.ts`);
    }
    const body = fnMatch[1];
    const anglesMatch = body.match(/const bladeAngles\s*=\s*\[([^\]]+)\]/);
    const bladeCount = anglesMatch
      ? anglesMatch[1].split(',').filter((s) => s.trim().length > 0).length
      : 1;

    let tris = 0;
    for (const m of body.matchAll(/makeZAlignedCylinder\([^,]+,[^,]+,[^,]+,\s*(\d+),/g)) {
      tris += countCylTris(Number(m[1]));
    }
    for (const _ of body.matchAll(/makeBoxPart\(/g)) {
      tris += countBoxTris();
    }
    for (const m of body.matchAll(/(bladeAngles\.map\([^)]*\)\s*=>\s*)?makeSweptBlade\(/g)) {
      tris += countBoxTris() * (m[1] ? bladeCount : 1);
    }
    if (tris === 0) {
      throw new Error(`Parsed 0 triangles for deep-space proxy class "${cls}" (${fnName})`);
    }
    classTris.set(cls, tris);
  }

  return {
    classes,
    classTris,
    classify: (spacecraftId) => classMap.get(spacecraftId) ?? defaultClass,
  };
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

function loadSnapshot() {
  const metaPath = resolve(REPO_ROOT, 'data/site/meta.json');
  const catalogPath = resolve(REPO_ROOT, 'data/site/catalog.json.gz');
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : null;
  if (!existsSync(catalogPath)) {
    return { available: false, meta, catalog: null, metaSource: meta ? 'data/site/meta.json' : null };
  }
  const catalog = JSON.parse(gunzipSync(readFileSync(catalogPath)).toString('utf8'));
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

function fmtTris(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function fmtSizeM(m) {
  return `${Number(m).toFixed(m >= 10 ? 1 : 2).replace(/\.00$/, '.0')} m`;
}

function groupByGlb(models) {
  const map = new Map();
  for (const m of models) {
    const file = basename(m.file);
    const list = map.get(file) ?? [];
    list.push(m);
    map.set(file, list);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

function compactNameList(names) {
  if (names.length === 1) return names[0];
  const m = names[0].match(/^(.+?)\s+(\d+)$/);
  if (m && names.every((n) => n.startsWith(`${m[1]} `))) {
    const nums = names.map((n) => Number(n.slice(m[1].length + 1)));
    const contiguous = nums.every((v, i) => i === 0 || v === nums[i - 1] + 1);
    return contiguous ? `${m[1]} ${nums[0]}–${nums[nums.length - 1]}` : `${m[1]} ${nums.join(', ')}`;
  }
  const prefix = names[0].split(' ')[0];
  if (names.every((n) => n.startsWith(`${prefix} `))) {
    const suffixes = names.map((n) => n.slice(prefix.length + 1));
    return `${prefix} ${suffixes.join(' / ')}`;
  }
  return names.join(', ');
}

function compactNoradList(norads) {
  if (norads.length === 1) return `\`${norads[0]}\``;
  const nums = norads.map(Number);
  const contiguous = nums.every((v, i) => i === 0 || v === nums[i - 1] + 1);
  return contiguous ? `\`${norads[0]}\`–\`${norads[norads.length - 1]}\`` : norads.map((n) => `\`${n}\``).join(', ');
}

function buildMarkdown({
  snapshot,
  stats,
  manifest,
  configByKey,
  horizons,
  spacecraftRegistry,
  tier1,
  probeProxy,
  workflow,
  includeFullCatalog,
  uniqueGlbCount,
  uniqueGlbBytes,
  earthModels,
  scModels,
}) {
  const totalModels = manifest.models.length;
  const totalMiB = (uniqueGlbBytes / (1024 * 1024)).toFixed(2);
  const scById = new Map(spacecraftRegistry.entries.map((s) => [s.id, s]));
  const scModelById = new Map(scModels.map((m) => [m.key.id, m]));
  const dataAsOf = snapshot.meta?.data_as_of ?? snapshot.catalog?.data_as_of ?? null;
  const dateShort = dataAsOf ? String(dataAsOf).slice(0, 10) : null;

  const earthGroups = groupByGlb(earthModels);
  const scGroups = groupByGlb(scModels);

  const lines = [];
  lines.push('# ORCAS — Models & Satellites');
  lines.push('');
  lines.push(
    `> Quick reference for <${LIVE_URL}>. Full NASA credits, licences, and source URLs live in [\`ASSETS.md\`](ASSETS.md).`,
  );
  lines.push('');
  lines.push('## At a Glance');
  lines.push('');

  const overviewRows = [];
  if (snapshot.available) {
    const pct = (n) => `${((n / stats.total) * 100).toFixed(1)}%`;
    const top5 = stats.topFamilies
      .slice(0, 5)
      .map(([f, c]) => `${f} (${fmtInt(c)})`)
      .join(' · ');
    overviewRows.push([
      '**Earth-orbiting objects**',
      `**${fmtInt(stats.total)}**${dateShort ? ` (\`${dateShort}\`)` : ''} — ${fmtInt(stats.typeCounts.PAYLOAD)} payloads · ${fmtInt(stats.typeCounts.DEBRIS)} debris · ${fmtInt(stats.typeCounts['ROCKET BODY'])} rocket bodies · ${fmtInt(stats.typeCounts.UNKNOWN)} unknown`,
    ]);
    overviewRows.push([
      '**Orbit regimes**',
      `LEO **${pct(stats.orbitCounts.LEO)}** (${fmtInt(stats.orbitCounts.LEO)}) · HEO **${pct(stats.orbitCounts.HEO)}** (${fmtInt(stats.orbitCounts.HEO)}) · GEO **${pct(stats.orbitCounts.GEO)}** (${fmtInt(stats.orbitCounts.GEO)}) · MEO **${pct(stats.orbitCounts.MEO)}** (${fmtInt(stats.orbitCounts.MEO)})`,
    ]);
    overviewRows.push(['**Top 5 families**', top5]);
  } else {
    overviewRows.push(['**Earth-orbiting objects**', 'Snapshot absent in checkout (`data/site/catalog.json.gz`)']);
  }
  overviewRows.push([
    '**NASA 3D models**',
    `**${totalModels} objects** (**${uniqueGlbCount} unique \`.glb\` files**, **${totalMiB} MiB** total)`,
  ]);
  const proxyTriValues = [...probeProxy.classTris.values()];
  const minProxyTris = Math.min(...proxyTriValues);
  const maxProxyTris = Math.max(...proxyTriValues);
  const proxyTriRange = minProxyTris === maxProxyTris ? `${minProxyTris}` : `${minProxyTris}–${maxProxyTris}`;
  overviewRows.push([
    '**Procedural fallbacks**',
    `**${tier1.classes.length}** Earth-satellite classes + **${probeProxy.classes.length}** deep-space probe classes (${proxyTriRange} tris)`,
  ]);
  overviewRows.push([
    '**Deep-space & refresh**',
    `**${spacecraftRegistry.entries.length}** JPL Horizons spacecraft (${spacecraftRegistry.exportDate}) · Daily refresh \`${workflow?.cron ?? '0 3 * * *'}\` UTC (${workflow?.screeningHours ?? '72'} h screen)`,
  ]);
  lines.push(formatTable(['Category', 'Summary'], overviewRows));
  lines.push('');

  lines.push(`## Earth Satellites with 3D Models (${earthModels.length} objects · ${earthGroups.length} unique GLBs)`);
  lines.push('');
  const earthRows = earthGroups.map(([fileName, group]) => {
    const first = group[0];
    const names = group.map((m) => {
      const rec = snapshot.available ? stats.byNorad.get(m.key.norad) : null;
      return rec ? rec.name : (configByKey.get(keyId(m.key))?.id ?? m.key.norad);
    });
    const norads = group.map((m) => m.key.norad);
    return [
      compactNameList(names),
      compactNoradList(norads),
      `\`${fileName}\``,
      `${fmtSizeM(first.realSizeM)} · ${(first.bytesAfter / 1024).toFixed(0)} KB · ${fmtTris(first.trianglesAfter)} tris`,
    ];
  });
  lines.push(formatTable(['Satellite', 'NORAD ID', 'GLB File', 'Size · File · Tris'], earthRows, ['left', 'left', 'left', 'right']));
  lines.push('');

  const unmodelledSc = spacecraftRegistry.entries.filter((s) => !scModelById.has(s.id));
  lines.push(`## Deep-Space Spacecraft (${spacecraftRegistry.entries.length} JPL Horizons)`);
  lines.push('');
  lines.push(`### NASA 3D Models (${scModels.length} objects · ${scGroups.length} unique GLBs)`);
  lines.push('');

  const spanOf = (sc) => {
    const series = (horizons.series ?? []).filter((s) => s.target === sc.naifId);
    const minY = series.length > 0 ? Math.min(...series.map((s) => Number(String(s.start).slice(0, 4)))) : sc.yearFrom;
    const maxY = series.length > 0 ? Math.max(...series.map((s) => Number(String(s.stop).slice(0, 4)))) : sc.yearTo;
    return minY === maxY ? String(minY) : `${minY}–${maxY}`;
  };

  const scRows = scGroups.map(([fileName, group]) => {
    const first = group[0];
    const cfg = configByKey.get(keyId(first.key));
    const entries = group.map((m) => scById.get(m.key.id)).filter(Boolean);
    const names = entries.map((e) => e.name);
    const spans = [...new Set(entries.map(spanOf))].join(', ');
    const poseTarget = first.poseTarget ?? cfg?.poseTarget ?? 'earth';
    const poseLabel = poseTarget === 'sun' ? 'Sun-pointing' : 'Earth-pointing';
    const sister = group.map((m) => m.sisterNote ?? configByKey.get(keyId(m.key))?.sisterNote).find(Boolean);
    const note = sister ? `${poseLabel} · ${sister}` : poseLabel;
    return [
      compactNameList(names),
      spans,
      `\`${fileName}\` (${(first.bytesAfter / 1024).toFixed(0)} KB)`,
      note,
    ];
  });
  lines.push(formatTable(['Spacecraft', 'Span', 'GLB File', 'Pose / Note'], scRows));
  lines.push('');

  lines.push(`### Procedural 3D Probe Proxies (${unmodelledSc.length} objects · ${probeProxy.classes.length} classes · ${proxyTriRange} tris)`);
  lines.push('');
  const unmodelledByClass = new Map(probeProxy.classes.map((c) => [c, []]));
  for (const sc of [...unmodelledSc].sort((a, b) => a.name.localeCompare(b.name))) {
    const cls = probeProxy.classify(sc.id);
    unmodelledByClass.get(cls)?.push(`${sc.name} (${spanOf(sc)})`);
  }
  const proxyRows = probeProxy.classes.map((cls) => [
    `\`${cls}\``,
    fmtInt(probeProxy.classTris.get(cls) ?? 0),
    (unmodelledByClass.get(cls) ?? []).join(' · '),
  ]);
  lines.push(formatTable(['Class', 'Tris', 'Spacecraft'], proxyRows, ['left', 'right', 'left']));
  lines.push('');

  lines.push(`## Procedural Earth-Satellite Classes (${tier1.classes.length})`);
  lines.push('');
  const sortedClasses = [...tier1.classes].sort((a, b) => {
    if (!snapshot.available) return a.index - b.index;
    return (stats.tier1Counts.get(b.id) ?? 0) - (stats.tier1Counts.get(a.id) ?? 0);
  });
  const tier1Headers = snapshot.available ? ['Class', 'Objects', 'Tris', 'Matches'] : ['Class', 'Tris', 'Matches'];
  const tier1Aligns = snapshot.available ? ['left', 'right', 'right', 'left'] : ['left', 'right', 'left'];
  const tier1Rows = sortedClasses.map((c) => {
    const row = [`\`${c.id}\``];
    if (snapshot.available) row.push(fmtInt(stats.tier1Counts.get(c.id) ?? 0));
    row.push(fmtInt(c.tris), c.description);
    return row;
  });
  lines.push(formatTable(tier1Headers, tier1Rows, tier1Aligns));
  lines.push('');

  if (includeFullCatalog && snapshot.available) {
    lines.push(`## Full Earth-Orbiting Catalogue (${fmtInt(stats.total)} Objects)`);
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
    lines.push('---');
    lines.push('');
    lines.push(
      '*Regenerate with `node scripts/docs/generate-models-summary.mjs`, or export all 33k+ objects locally (gitignored) with `--full-out data/reports/models-and-satellites-full.md`.*',
    );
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
  const probeProxy = parseDeepSpaceProxyTriangles();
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
    probeProxy,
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
