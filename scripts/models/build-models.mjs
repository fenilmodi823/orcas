import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyLogoMasks, inspectGlb, stripExternalTextures } from './model-helpers.mjs';
import { optimizeHeavyGlb } from './optimize-heavy.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG_PATH = join(ROOT, 'scripts/models/models.config.json');
const OUT_DIR = join(ROOT, 'frontend/public/models');
const TMP_DIR = join(ROOT, 'data/models-src/.tmp');
const CLI = join(ROOT, 'node_modules/@gltf-transform/cli/bin/cli.js');
const BUDGET = { triangles: 200_000, drawCalls: 40, bytesEach: 3_000_000, bytesTotal: 20_000_000 };

const runCli = (args) => execFileSync(process.execPath, [CLI, ...args], { cwd: ROOT, stdio: 'pipe' });

async function buildOne(entry, builtFiles) {
  const srcPath = resolve(ROOT, entry.source);
  const outName = entry.outputFile ?? `${entry.id}.glb`;
  const outPath = join(OUT_DIR, outName);
  const before = inspectGlb(srcPath);

  if (!builtFiles.has(outName)) {
    const work = join(TMP_DIR, entry.id);
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    let cur = join(work, '0-copy.glb');
    if (entry.logoMask) {
      await applyLogoMasks(srcPath, cur, entry.logoMask, dirname(srcPath));
      if (entry.stripExternalTextures) stripExternalTextures(cur, cur);
    } else if (entry.stripExternalTextures) {
      stripExternalTextures(srcPath, cur);
    } else {
      runCli(['copy', srcPath, cur]);
    }
    const step = (name, cmd, opts = []) => {
      const next = join(work, `${name}.glb`);
      runCli([cmd, cur, next, ...opts]);
      cur = next;
    };
    if (entry.recomputeNormals || entry.maxTrisPerMat || entry.keepMaterials) {
      const next = join(work, '1-heavy.glb');
      await optimizeHeavyGlb(cur, next, entry);
      cur = next;
    } else {
      step('1-center', 'center', ['--pivot', 'center']);
      step('2-prune', 'prune');
      step('3-dedup', 'dedup');
      step('4-weld', 'weld');
      if (entry.palette) step('4b-palette', 'palette');
      if (entry.join) {
        step('5-flatten', 'flatten');
        step('6-join', 'join');
      }
      if ((entry.simplifyRatio ?? 1) < 1) {
        step('7-simplify', 'simplify', ['--ratio', String(entry.simplifyRatio), '--error', String(entry.simplifyError ?? 0.001)]);
      }
      step('8-reorder', 'reorder');
    }
    if (entry.maxTexturePx) {
      step('9-resize', 'resize', ['--width', String(entry.maxTexturePx), '--height', String(entry.maxTexturePx)]);
    }
    step('10-webp', 'webp', ['--quality', String(entry.webpQuality ?? 85)]);
    runCli(['meshopt', cur, outPath]);
    builtFiles.set(outName, inspectGlb(outPath));
  }

  const after = builtFiles.get(outName);
  return {
    key: entry.key,
    file: `/models/${outName}`,
    sourceUrl: entry.sourceUrl,
    licence: entry.licence,
    credit: entry.credit,
    ...(entry.sisterNote ? { sisterNote: entry.sisterNote } : {}),
    logo: entry.logo,
    realSizeM: entry.realSizeM,
    realSizeCitation: entry.realSizeCitation,
    nativeLongestM: after.nativeLongestM,
    poseAxis: entry.poseAxis,
    ...(entry.poseTarget ? { poseTarget: entry.poseTarget } : {}),
    trianglesBefore: before.triangles,
    trianglesAfter: after.triangles,
    drawCalls: after.drawCalls,
    bytesBefore: before.bytes,
    bytesAfter: after.bytes,
  };
}

function validate(manifest) {
  const errs = [];
  const seen = new Set();
  const seenFiles = new Set();
  let total = 0;
  for (const r of manifest.models) {
    const id = r.key.kind === 'norad' ? `norad ${r.key.norad}` : `spacecraft ${r.key.id}`;
    if (seen.has(id)) errs.push(`${id}: duplicate key`);
    seen.add(id);
    for (const f of ['file', 'sourceUrl', 'licence', 'credit', 'realSizeCitation']) {
      if (!r[f]?.trim()) errs.push(`${id}: empty ${f}`);
    }
    if (r.trianglesAfter > BUDGET.triangles) errs.push(`${id}: trianglesAfter ${r.trianglesAfter} > ${BUDGET.triangles}`);
    if (r.drawCalls > BUDGET.drawCalls) errs.push(`${id}: drawCalls ${r.drawCalls} > ${BUDGET.drawCalls}`);
    if (r.bytesAfter > BUDGET.bytesEach) errs.push(`${id}: bytesAfter ${r.bytesAfter} > ${BUDGET.bytesEach}`);
    if (!(r.nativeLongestM > 0) || !(r.realSizeM > 0)) errs.push(`${id}: non-positive size`);
    if (Math.abs(Math.hypot(...r.poseAxis) - 1) > 1e-6) errs.push(`${id}: non-unit poseAxis`);
    if (r.poseTarget !== undefined && r.poseTarget !== 'earth' && r.poseTarget !== 'sun') {
      errs.push(`${id}: invalid poseTarget ${String(r.poseTarget)}`);
    }
    if (!seenFiles.has(r.file)) {
      seenFiles.add(r.file);
      total += r.bytesAfter;
    }
  }
  if (total > BUDGET.bytesTotal) errs.push(`total unique bytesAfter ${total} > ${BUDGET.bytesTotal}`);
  return { errs, total };
}

const onlyIdx = process.argv.indexOf('--only');
const onlyId = onlyIdx !== -1 ? process.argv[onlyIdx + 1] : null;
const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8')).sort((a, b) => a.id.localeCompare(b.id));
const selected = onlyId ? config.filter((e) => e.id === onlyId) : config;
if (selected.length === 0) throw new Error(`No config entry matches --only ${onlyId}`);

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(TMP_DIR, { recursive: true });
const builtFiles = new Map();
const models = [];
for (const entry of selected) {
  const row = await buildOne(entry, builtFiles);
  models.push(row);
  console.log(
    `${entry.id.padEnd(20)} tris ${String(row.trianglesBefore).padStart(7)} -> ${String(row.trianglesAfter).padStart(7)} | calls ${String(row.drawCalls).padStart(2)} | ${(row.bytesBefore / 1024).toFixed(0).padStart(6)} KB -> ${(row.bytesAfter / 1024).toFixed(0).padStart(5)} KB | native=${row.nativeLongestM}`,
  );
}
rmSync(TMP_DIR, { recursive: true, force: true });

const manifest = { version: 1, models };
const { errs, total } = validate(manifest);
console.log(`\nBuilt ${models.length} rows (${builtFiles.size} unique GLBs, ${(total / 1024 / 1024).toFixed(2)} MB / 20.00 MB budget)`);
if (errs.length > 0) {
  console.error('MANIFEST VALIDATION FAILED:\n' + errs.join('\n'));
  process.exit(1);
}
if (!onlyId) {
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Wrote frontend/public/models/manifest.json');
}
