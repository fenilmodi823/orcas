import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG_PATH = join(ROOT, 'scripts/models/models.config.json');
const OUT_DIR = join(ROOT, 'frontend/public/models');
const TMP_DIR = join(ROOT, 'data/models-src/.tmp');
const CLI = join(ROOT, 'node_modules/@gltf-transform/cli/bin/cli.js');
const BUDGET = { triangles: 200_000, drawCalls: 40, bytesEach: 3_000_000, bytesTotal: 20_000_000 };

const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const trs = (t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) => {
  const [x, y, z, w] = q;
  const m = [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1,
  ];
  for (let i = 0; i < 3; i++) { m[i] *= s[0]; m[4 + i] *= s[1]; m[8 + i] *= s[2]; }
  m[12] = t[0]; m[13] = t[1]; m[14] = t[2];
  return m;
};
const apply = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

function inspectGlb(filePath) {
  const buf = readFileSync(filePath);
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const acc = json.accessors ?? [];
  let triangles = 0;
  let drawCalls = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const walk = (ni, parent) => {
    const n = json.nodes[ni];
    const m = mul(parent, n.matrix ?? trs(n.translation, n.rotation, n.scale));
    if (n.mesh !== undefined) {
      for (const p of json.meshes[n.mesh].primitives ?? []) {
        drawCalls += 1;
        const mode = p.mode ?? 4;
        const cnt = p.indices !== undefined ? acc[p.indices].count : acc[p.attributes.POSITION].count;
        triangles += mode === 4 ? cnt / 3 : mode === 5 || mode === 6 ? Math.max(0, cnt - 2) : 0;
        const a = acc[p.attributes.POSITION];
        if (!a?.min || !a?.max) continue;
        const div = a.normalized
          ? (a.componentType === 5120 ? 127 : a.componentType === 5121 ? 255 : a.componentType === 5122 ? 32767 : a.componentType === 5123 ? 65535 : 1)
          : 1;
        for (const cx of [a.min[0] / div, a.max[0] / div]) for (const cy of [a.min[1] / div, a.max[1] / div]) for (const cz of [a.min[2] / div, a.max[2] / div]) {
          const w = apply(m, [cx, cy, cz]);
          for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], w[i]); max[i] = Math.max(max[i], w[i]); }
        }
      }
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const ni of json.scenes?.[json.scene ?? 0]?.nodes ?? []) walk(ni, I);
  const ext = max.map((v, i) => v - min[i]);
  return {
    triangles: Math.round(triangles),
    drawCalls,
    bytes: statSync(filePath).size,
    nativeLongestM: Number(Math.max(...ext).toFixed(6)),
  };
}

async function applyLogoMask(inGlb, outGlb, mask, verifyOutPath) {
  const buf = readFileSync(inGlb);
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const binChunkOff = 20 + jlen;
  const binLen = buf.readUInt32LE(binChunkOff);
  const binBuf = buf.subarray(binChunkOff + 8, binChunkOff + 8 + binLen);
  const pieces = [];
  let cursor = 0;
  const newViews = json.bufferViews.map((v) => ({ ...v }));
  const maskedSet = new Set(mask.indices);

  for (let i = 0; i < json.bufferViews.length; i++) {
    const bv = json.bufferViews[i];
    const start = bv.byteOffset ?? 0;
    let slice = binBuf.subarray(start, start + bv.byteLength);
    const imgIdx = (json.images ?? []).findIndex((im) => im.bufferView === i);
    if (imgIdx !== -1 && maskedSet.has(imgIdx)) {
      const { data, info } = await sharp(slice).raw().toBuffer({ resolveWithObject: true });
      const si = (mask.sampleY * info.width + mask.sampleX) * info.channels;
      const bg = { r: data[si], g: data[si + 1], b: data[si + 2], alpha: 1 };
      const patch = await sharp({ create: { width: mask.w, height: mask.h, channels: 4, background: bg } }).png().toBuffer();
      slice = await sharp(slice).composite([{ input: patch, left: mask.x, top: mask.y }]).png().toBuffer();
      if (imgIdx === mask.indices[0] && verifyOutPath) writeFileSync(verifyOutPath, slice);
    }
    const pad = (4 - (cursor % 4)) % 4;
    if (pad) { pieces.push(Buffer.alloc(pad)); cursor += pad; }
    newViews[i].byteOffset = cursor;
    newViews[i].byteLength = slice.length;
    pieces.push(slice);
    cursor += slice.length;
  }
  const endPad = (4 - (cursor % 4)) % 4;
  if (endPad) { pieces.push(Buffer.alloc(endPad)); cursor += endPad; }
  json.bufferViews = newViews;
  json.buffers[0].byteLength = cursor;
  let jBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jPad = (4 - (jBuf.length % 4)) % 4;
  if (jPad) jBuf = Buffer.concat([jBuf, Buffer.alloc(jPad, 0x20)]);
  const bBuf = Buffer.concat(pieces);
  const hdr = Buffer.alloc(12);
  hdr.writeUInt32LE(0x46546c67, 0);
  hdr.writeUInt32LE(2, 4);
  hdr.writeUInt32LE(12 + 8 + jBuf.length + 8 + bBuf.length, 8);
  const jHdr = Buffer.alloc(8);
  jHdr.writeUInt32LE(jBuf.length, 0);
  jHdr.writeUInt32LE(0x4e4f534a, 4);
  const bHdr = Buffer.alloc(8);
  bHdr.writeUInt32LE(bBuf.length, 0);
  bHdr.writeUInt32LE(0x004e4942, 4);
  writeFileSync(outGlb, Buffer.concat([hdr, jHdr, jBuf, bHdr, bBuf]));
}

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
      await applyLogoMask(srcPath, cur, entry.logoMask, join(dirname(srcPath), 'logo-removed-check.png'));
    } else {
      runCli(['copy', srcPath, cur]);
    }
    const step = (name, cmd, opts = []) => {
      const next = join(work, `${name}.glb`);
      runCli([cmd, cur, next, ...opts]);
      cur = next;
    };
    step('1-center', 'center', ['--pivot', 'center']);
    step('2-prune', 'prune');
    step('3-dedup', 'dedup');
    step('4-weld', 'weld');
    if (entry.palette) {
      step('4b-palette', 'palette');
    }
    if (entry.join) {
      step('5-flatten', 'flatten');
      step('6-join', 'join');
    }
    if ((entry.simplifyRatio ?? 1) < 1) {
      step('7-simplify', 'simplify', ['--ratio', String(entry.simplifyRatio), '--error', '0.001']);
    }
    step('8-reorder', 'reorder');
    if (entry.maxTexturePx) {
      step('9-resize', 'resize', ['--width', String(entry.maxTexturePx), '--height', String(entry.maxTexturePx)]);
    }
    step('10-webp', 'webp', ['--quality', '85']);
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
    logo: entry.logo,
    realSizeM: entry.realSizeM,
    realSizeCitation: entry.realSizeCitation,
    nativeLongestM: after.nativeLongestM,
    poseAxis: entry.poseAxis,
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
    total += r.bytesAfter;
  }
  if (total > BUDGET.bytesTotal) errs.push(`total bytesAfter ${total} > ${BUDGET.bytesTotal}`);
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
const uniqueBytes = [...builtFiles.values()].reduce((s, v) => s + v.bytes, 0);
console.log(`\nBuilt ${models.length} rows (${builtFiles.size} unique GLBs, ${(uniqueBytes / 1024 / 1024).toFixed(2)} MB on disk; manifest sum ${(total / 1024 / 1024).toFixed(2)} MB / 20.00 MB budget)`);
if (errs.length > 0) {
  console.error('MANIFEST VALIDATION FAILED:\n' + errs.join('\n'));
  process.exit(1);
}
if (!onlyId) {
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Wrote frontend/public/models/manifest.json');
}
