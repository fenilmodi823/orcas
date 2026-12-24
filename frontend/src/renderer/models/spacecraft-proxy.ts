import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry } from 'three';

/** Representative probe radius in km (8 m -> 16 m tip-to-tip span). */
export const SPACECRAFT_PROXY_SCALE_KM = 0.008;

function makeZAlignedCylinder(
  rTop: number,
  rBot: number,
  height: number,
  segs: number,
  z: number,
): BufferGeometry {
  const geom = new CylinderGeometry(rTop, rBot, height, segs).toNonIndexed();
  geom.rotateX(Math.PI / 2);
  geom.translate(0, 0, z);
  return geom;
}

function makeBoxPart(
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
): BufferGeometry {
  const geom = new BoxGeometry(sx, sy, sz).toNonIndexed();
  geom.translate(x, y, z);
  return geom;
}

function clampUnitSphere(geom: BufferGeometry, positions: Float32Array): void {
  let maxNorm = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const r = Math.hypot(positions[i]!, positions[i + 1]!, positions[i + 2]!);
    if (r > maxNorm) maxNorm = r;
  }
  geom.computeBoundingSphere();
  const sphereRadius = geom.boundingSphere?.radius ?? 0;
  const worst = Math.max(maxNorm, sphereRadius);
  if (worst > 1.0) {
    const factor = 0.999 / worst;
    for (let i = 0; i < positions.length; i++) {
      positions[i]! *= factor;
    }
    geom.getAttribute('position').needsUpdate = true;
    geom.computeBoundingSphere();
  }
}

/**
 * Build a low-poly, non-indexed, unit-sphere-bounded procedural 3D deep-space
 * probe silhouette (`+Z` = Earth-pointing high-gain dish, `±X` = solar wings,
 * `-Z` = magnetometer / instrument boom). Caller owns and must `.dispose()`.
 */
export function createDeepSpaceProbeGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    // Octagonal spacecraft bus along Z
    makeZAlignedCylinder(0.22, 0.22, 0.26, 8, 0),
    // Parabolic high-gain dish opening toward +Z and feed horn cone
    makeZAlignedCylinder(0.34, 0.08, 0.09, 12, 0.20),
    makeZAlignedCylinder(0.015, 0.045, 0.10, 8, 0.30),
    // Twin solar wings along +-X
    makeBoxPart(0.54, 0.02, 0.22, 0.62, 0, -0.02),
    makeBoxPart(0.54, 0.02, 0.22, -0.62, 0, -0.02),
    // Aft instrument / magnetometer boom along -Z
    makeBoxPart(0.04, 0.04, 0.42, 0, 0, -0.34),
  ];

  const vertexCount = parts.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);

  let offset = 0;
  for (const part of parts) {
    positions.set(part.getAttribute('position').array as Float32Array, offset);
    normals.set(part.getAttribute('normal').array as Float32Array, offset);
    offset += part.getAttribute('position').count * 3;
    part.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute('position', new BufferAttribute(positions, 3));
  merged.setAttribute('normal', new BufferAttribute(normals, 3));
  clampUnitSphere(merged, positions);
  return merged;
}
