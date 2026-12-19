import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { center, dedup, flatten, join as joinMeshes, palette, prune, reorder, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';

let cachedIo = null;
async function getIo() {
  if (cachedIo) return cachedIo;
  await MeshoptSimplifier.ready;
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  cachedIo = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  return cachedIo;
}

/**
 * Compacts indexed primitives to drop unreferenced vertices after simplification and
 * computes smooth area-weighted vertex normals in place (preserving shared vertices
 * so meshopt achieves 4-5x better compression than flat unwelded normals).
 */
function compactAndSmoothNormals(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const idxAcc = p.getIndices();
      const posAcc = p.getAttribute('POSITION');
      if (!idxAcc || !posAcc) continue;
      const oldIdx = idxAcc.getArray();
      const oldCount = posAcc.getCount();
      const remap = new Int32Array(oldCount).fill(-1);
      const newIdx = new Uint32Array(oldIdx.length);
      let nextV = 0;
      for (let i = 0; i < oldIdx.length; i++) {
        const v = oldIdx[i];
        let nv = remap[v];
        if (nv === -1) { nv = nextV++; remap[v] = nv; }
        newIdx[i] = nv;
      }
      for (const sem of p.listSemantics()) {
        const acc = p.getAttribute(sem);
        if (!acc) continue;
        const elemSize = acc.getElementSize();
        const src = acc.getArray();
        const dst = new src.constructor(nextV * elemSize);
        for (let oldV = 0; oldV < oldCount; oldV++) {
          const nv = remap[oldV];
          if (nv === -1) continue;
          const sOff = oldV * elemSize;
          const dOff = nv * elemSize;
          for (let k = 0; k < elemSize; k++) dst[dOff + k] = src[sOff + k];
        }
        acc.setArray(dst);
      }
      idxAcc.setArray(nextV < 65536 ? new Uint16Array(newIdx) : newIdx);
      const pos = p.getAttribute('POSITION').getArray();
      const norm = new Float32Array(nextV * 3);
      for (let i = 0; i < newIdx.length; i += 3) {
        const a = newIdx[i] * 3, b = newIdx[i + 1] * 3, c = newIdx[i + 2] * 3;
        const abx = pos[b] - pos[a], aby = pos[b + 1] - pos[a + 1], abz = pos[b + 2] - pos[a + 2];
        const acx = pos[c] - pos[a], acy = pos[c + 1] - pos[a + 1], acz = pos[c + 2] - pos[a + 2];
        const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
        norm[a] += nx; norm[a + 1] += ny; norm[a + 2] += nz;
        norm[b] += nx; norm[b + 1] += ny; norm[b + 2] += nz;
        norm[c] += nx; norm[c + 1] += ny; norm[c + 2] += nz;
      }
      for (let v = 0; v < nextV; v++) {
        const o = v * 3;
        const m = Math.hypot(norm[o], norm[o + 1], norm[o + 2]) || 1;
        norm[o] /= m; norm[o + 1] /= m; norm[o + 2] /= m;
      }
      const normAcc = doc.createAccessor().setType('VEC3').setArray(norm).setBuffer(posAcc.getBuffer());
      p.setAttribute('NORMAL', normAcc);
    }
  }
}

/**
 * Reverses triangle winding on meshes referenced by negative-determinant world transforms
 * before `flatten()` / `join()` so mirrored CAD parts never render inside-out.
 */
function fixNegativeWinding(doc) {
  const posMeshes = new Set();
  const negNodes = [];
  for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const m = n.getWorldMatrix();
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    if (det < 0) negNodes.push(n);
    else posMeshes.add(mesh);
  }
  const flipped = new Map();
  for (const n of negNodes) {
    const orig = n.getMesh();
    if (!orig) continue;
    let target = flipped.get(orig);
    if (!target) {
      target = posMeshes.has(orig) ? orig.clone() : orig;
      for (const p of target.listPrimitives()) {
        const idxAcc = p.getIndices();
        if (idxAcc) {
          const arr = idxAcc.getArray().slice();
          for (let i = 0; i + 2 < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; }
          idxAcc.setArray(arr);
        }
      }
      flipped.set(orig, target);
    }
    if (target !== orig) n.setMesh(target);
  }
}

/**
 * High-poly CAD optimizer for multi-hundred-thousand / multi-million triangle NASA models:
 * strips split CAD normals so `weld` reconnects faces, simplifies (uniformly or per-material),
 * compacts dead vertices and computes smooth shared normals for maximum meshopt compression.
 */
export async function optimizeHeavyGlb(inGlb, outGlb, entry) {
  const io = await getIo();
  const doc = await io.read(inGlb);
  if (entry.keepRootNodes) {
    const allowed = new Set(entry.keepRootNodes);
    const scene = doc.getRoot().getDefaultScene();
    if (scene) {
      for (const child of [...scene.listChildren()]) {
        if (!allowed.has(child.getName())) child.dispose();
      }
    }
  }
  fixNegativeWinding(doc);
  if (entry.doubleSided) {
    let mat = doc.getRoot().listMaterials()[0];
    if (!mat) {
      mat = doc.createMaterial('Spacecraft_Foil').setBaseColorFactor([0.82, 0.84, 0.88, 1]).setMetallicFactor(0.75).setRoughnessFactor(0.35);
      for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) if (!p.getMaterial()) p.setMaterial(mat);
    }
    for (const m of doc.getRoot().listMaterials()) m.setDoubleSided(true);
  }
  if (entry.keepMaterials) {
    const keep = new Set(entry.keepMaterials);
    const fallback = doc.createMaterial('Hardware_Neutral')
      .setBaseColorFactor([0.76, 0.76, 0.78, 1])
      .setMetallicFactor(0.55)
      .setRoughnessFactor(0.45);
    for (const mat of doc.getRoot().listMaterials()) {
      if (mat === fallback) continue;
      mat.setNormalTexture(null);
      mat.setOcclusionTexture(null);
      mat.setMetallicRoughnessTexture(null);
      if (!mat.getBaseColorTexture() || !keep.has(mat.getName())) {
        for (const mesh of doc.getRoot().listMeshes()) {
          for (const p of mesh.listPrimitives()) if (p.getMaterial() === mat) p.setMaterial(fallback);
        }
      } else {
        mat.setMetallicFactor(Math.min(0.6, mat.getMetallicFactor()));
        mat.setRoughnessFactor(Math.max(0.35, mat.getRoughnessFactor()));
      }
    }
  }
  if (entry.recomputeNormals) {
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) {
        p.setAttribute('NORMAL', null);
        p.setAttribute('TANGENT', null);
      }
    }
  }
  await doc.transform(
    center({ pivot: 'center' }),
    prune(),
    dedup(),
    ...(entry.palette ? [palette()] : []),
    flatten(),
    joinMeshes(),
    weld(),
  );
  if (entry.maxTrisPerMat) {
    const caps = entry.maxTrisPerMat;
    const defCap = caps['*'] ?? 10_000;
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) {
        const idxAcc = p.getIndices();
        const posAcc = p.getAttribute('POSITION');
        if (!idxAcc || !posAcc) continue;
        const indices = idxAcc.getArray();
        const pos = posAcc.getArray();
        const capTris = caps[p.getMaterial()?.getName() ?? ''] ?? defCap;
        if (indices.length / 3 <= capTris) continue;
        const targetIdx = Math.floor(capTris) * 3;
        let [outIdx] = MeshoptSimplifier.simplify(new Uint32Array(indices), new Float32Array(pos), 3, targetIdx, 0.05);
        if (outIdx.length / 3 > capTris * 1.25) {
          [outIdx] = MeshoptSimplifier.simplifySloppy(new Uint32Array(indices), new Float32Array(pos), 3, null, targetIdx, 0.15);
        }
        idxAcc.setArray(outIdx);
      }
    }
    compactAndSmoothNormals(doc);
    await doc.transform(prune(), reorder({ encoder: MeshoptEncoder }));
  } else {
    const ratio = entry.simplifyRatio ?? 1;
    const error = entry.simplifyError ?? 0.02;
    await doc.transform(...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error, lockBorder: false })] : []));
    if (entry.recomputeNormals) compactAndSmoothNormals(doc);
    await doc.transform(prune(), reorder({ encoder: MeshoptEncoder }));
  }
  await io.write(outGlb, doc);
}
