import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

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

export function inspectGlb(filePath) {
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

function writeGlb(outGlb, json, bBuf) {
  let jBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jPad = (4 - (jBuf.length % 4)) % 4;
  if (jPad) jBuf = Buffer.concat([jBuf, Buffer.alloc(jPad, 0x20)]);
  const bPad = bBuf ? (4 - (bBuf.length % 4)) % 4 : 0;
  const bin = bBuf ? (bPad ? Buffer.concat([bBuf, Buffer.alloc(bPad)]) : bBuf) : null;
  const totalLen = 12 + 8 + jBuf.length + (bin ? 8 + bin.length : 0);
  const hdr = Buffer.alloc(12);
  hdr.writeUInt32LE(0x46546c67, 0);
  hdr.writeUInt32LE(2, 4);
  hdr.writeUInt32LE(totalLen, 8);
  const jHdr = Buffer.alloc(8);
  jHdr.writeUInt32LE(jBuf.length, 0);
  jHdr.writeUInt32LE(0x4e4f534a, 4);
  if (!bin) {
    writeFileSync(outGlb, Buffer.concat([hdr, jHdr, jBuf]));
    return;
  }
  const bHdr = Buffer.alloc(8);
  bHdr.writeUInt32LE(bin.length, 0);
  bHdr.writeUInt32LE(0x004e4942, 4);
  writeFileSync(outGlb, Buffer.concat([hdr, jHdr, jBuf, bHdr, bin]));
}

/** Remove external image URIs and dangling texture references while keeping PBR factor colours. */
export function stripExternalTextures(inGlb, outGlb) {
  const buf = readFileSync(inGlb);
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const binChunkOff = 20 + jlen;
  const bBuf = binChunkOff < buf.length
    ? buf.subarray(binChunkOff + 8, binChunkOff + 8 + buf.readUInt32LE(binChunkOff))
    : null;

  const imgMap = new Map();
  const keptImages = [];
  for (let i = 0; i < (json.images ?? []).length; i++) {
    const im = json.images[i];
    if (typeof im.uri === 'string' && !im.uri.startsWith('data:')) continue;
    imgMap.set(i, keptImages.length);
    keptImages.push(im);
  }
  if (keptImages.length > 0) json.images = keptImages;
  else delete json.images;

  const texMap = new Map();
  const keptTextures = [];
  for (let i = 0; i < (json.textures ?? []).length; i++) {
    const t = json.textures[i];
    if (t.source !== undefined && !imgMap.has(t.source)) continue;
    texMap.set(i, keptTextures.length);
    keptTextures.push(t.source !== undefined ? { ...t, source: imgMap.get(t.source) } : t);
  }
  if (keptTextures.length > 0) json.textures = keptTextures;
  else {
    delete json.textures;
    delete json.samplers;
  }

  const patchSlot = (obj, key) => {
    if (!obj || obj[key] === undefined) return;
    const mapped = texMap.get(obj[key].index);
    if (mapped === undefined) delete obj[key];
    else obj[key].index = mapped;
  };
  for (const mat of json.materials ?? []) {
    patchSlot(mat.pbrMetallicRoughness, 'baseColorTexture');
    patchSlot(mat.pbrMetallicRoughness, 'metallicRoughnessTexture');
    patchSlot(mat, 'normalTexture');
    patchSlot(mat, 'occlusionTexture');
    patchSlot(mat, 'emissiveTexture');
  }
  writeGlb(outGlb, json, bBuf);
}

/** Mask restricted agency logos on one or more embedded GLB textures. */
export async function applyLogoMasks(inGlb, outGlb, maskSpec, verifyDir) {
  const masks = Array.isArray(maskSpec)
    ? maskSpec
    : maskSpec.indices.map((index) => ({ ...maskSpec, index }));
  const byImg = new Map();
  for (const m of masks) {
    const list = byImg.get(m.index) ?? [];
    list.push(m);
    byImg.set(m.index, list);
  }
  const buf = readFileSync(inGlb);
  const jlen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jlen).toString('utf8'));
  const binChunkOff = 20 + jlen;
  const binLen = buf.readUInt32LE(binChunkOff);
  const binBuf = buf.subarray(binChunkOff + 8, binChunkOff + 8 + binLen);
  const pieces = [];
  let cursor = 0;
  const newViews = json.bufferViews.map((v) => ({ ...v }));

  for (let i = 0; i < json.bufferViews.length; i++) {
    const bv = json.bufferViews[i];
    const start = bv.byteOffset ?? 0;
    let slice = binBuf.subarray(start, start + bv.byteLength);
    const imgIdx = (json.images ?? []).findIndex((im) => im.bufferView === i);
    const rects = imgIdx !== -1 ? byImg.get(imgIdx) : undefined;
    if (rects) {
      const { data, info } = await sharp(slice).raw().toBuffer({ resolveWithObject: true });
      const comps = [];
      for (const r of rects) {
        const si = (r.sampleY * info.width + r.sampleX) * info.channels;
        const bg = { r: data[si], g: data[si + 1], b: data[si + 2], alpha: 1 };
        const patch = await sharp({ create: { width: r.w, height: r.h, channels: 4, background: bg } }).png().toBuffer();
        comps.push({ input: patch, left: r.x, top: r.y });
      }
      slice = await sharp(slice).composite(comps).png().toBuffer();
      if (verifyDir) writeFileSync(join(verifyDir, `logo-removed-${imgIdx}.png`), slice);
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
  writeGlb(outGlb, json, Buffer.concat(pieces));
}
