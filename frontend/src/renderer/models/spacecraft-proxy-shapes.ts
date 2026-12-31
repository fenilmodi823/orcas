import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry } from 'three';

function makeZAlignedCylinder(
  rTop: number,
  rBot: number,
  height: number,
  segs: number,
  z: number,
  x = 0,
): BufferGeometry {
  const geom = new CylinderGeometry(rTop, rBot, height, segs).toNonIndexed();
  geom.rotateX(Math.PI / 2);
  geom.translate(x, 0, z);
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

function makeSweptBlade(
  length: number,
  thickness: number,
  chord: number,
  radialOffset: number,
  z: number,
  angleZ: number,
): BufferGeometry {
  const geom = new BoxGeometry(length, thickness, chord).toNonIndexed();
  geom.translate(radialOffset, 0, z);
  geom.rotateZ(angleZ);
  return geom;
}

function normalizeUnitSphere(geom: BufferGeometry, positions: Float32Array): void {
  let maxNorm = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const r = Math.hypot(positions[i]!, positions[i + 1]!, positions[i + 2]!);
    if (r > maxNorm) maxNorm = r;
  }
  geom.computeBoundingSphere();
  const sphereRadius = geom.boundingSphere?.radius ?? 0;
  const worst = Math.max(maxNorm, sphereRadius);
  if (worst > 0) {
    const factor = 0.999 / worst;
    for (let i = 0; i < positions.length; i++) {
      positions[i]! *= factor;
    }
    geom.getAttribute('position').needsUpdate = true;
    geom.computeBoundingSphere();
  }
}

function mergeNormalizedParts(parts: BufferGeometry[]): BufferGeometry {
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
  normalizeUnitSphere(merged, positions);
  return merged;
}

/** Wide-span solar cruiser (Europa Clipper, JUICE, Psyche, BepiColombo). */
export function buildSolarCruiserGeometry(): BufferGeometry {
  return mergeNormalizedParts([
    // Rectangular central bus
    makeBoxPart(0.28, 0.24, 0.30, 0, 0, 0),
    // +Z parabolic HGA dish and feed horn
    makeZAlignedCylinder(0.32, 0.08, 0.08, 10, 0.20),
    makeZAlignedCylinder(0.015, 0.04, 0.10, 8, 0.29),
    // Inner solar array struts along +-X
    makeBoxPart(0.18, 0.03, 0.03, 0.22, 0, 0),
    makeBoxPart(0.18, 0.03, 0.03, -0.22, 0, 0),
    // Stepped 4-panel solar wings reaching +-0.96 along X
    makeBoxPart(0.32, 0.018, 0.24, 0.46, 0, 0),
    makeBoxPart(0.32, 0.016, 0.20, 0.80, 0, 0.01),
    makeBoxPart(0.32, 0.018, 0.24, -0.46, 0, 0),
    makeBoxPart(0.32, 0.016, 0.20, -0.80, 0, 0.01),
    // Aft magnetometer / instrument boom along -Z
    makeBoxPart(0.035, 0.035, 0.42, 0, 0, -0.35),
  ]);
}

/** Twin circular solar-fan probe (Lucy). */
export function buildLucyFanGeometry(): BufferGeometry {
  return mergeNormalizedParts([
    // Octagonal central bus
    makeZAlignedCylinder(0.20, 0.20, 0.26, 8, 0),
    // +Z HGA dish and feed horn
    makeZAlignedCylinder(0.28, 0.06, 0.08, 10, 0.18),
    makeZAlignedCylinder(0.015, 0.035, 0.09, 8, 0.27),
    // Twin 10-sided flat circular solar fan discs facing +Z/-Z
    makeZAlignedCylinder(0.42, 0.42, 0.018, 10, -0.02, 0.56),
    makeZAlignedCylinder(0.42, 0.42, 0.018, 10, -0.02, -0.56),
    // Thin mounting spars
    makeBoxPart(0.32, 0.03, 0.03, 0.28, 0, -0.02),
    makeBoxPart(0.32, 0.03, 0.03, -0.28, 0, -0.02),
    // Aft instrument cluster
    makeBoxPart(0.10, 0.10, 0.14, 0, 0, -0.18),
  ]);
}

/** Crew capsule + European Service Module with X-wing solar blades (Artemis Orion). */
export function buildOrionEsmGeometry(): BufferGeometry {
  const bladeAngles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  return mergeNormalizedParts([
    // Truncated conical crew module frustum along +Z
    makeZAlignedCylinder(0.08, 0.28, 0.22, 12, 0.26),
    // Cylindrical European Service Module
    makeZAlignedCylinder(0.24, 0.24, 0.30, 12, 0.0),
    // Aft OMS thruster nozzle cone
    makeZAlignedCylinder(0.06, 0.13, 0.16, 10, -0.22),
    // 4 swept X-wing solar blades rotated +-45 deg around Z
    ...bladeAngles.map((angle) => makeSweptBlade(0.56, 0.018, 0.16, 0.50, -0.04, angle)),
  ]);
}

/** Compact dish-led orbiter / outer-planets probe (New Horizons, Chandrayaan-2, Mangalyaan). */
export function buildCompactOrbiterGeometry(): BufferGeometry {
  return mergeNormalizedParts([
    // Compact octagonal bus along Z
    makeZAlignedCylinder(0.20, 0.20, 0.24, 8, 0),
    // Prominent +Z parabolic high-gain dish (r = 0.38) and feed horn
    makeZAlignedCylinder(0.38, 0.08, 0.09, 12, 0.19),
    makeZAlignedCylinder(0.015, 0.045, 0.11, 8, 0.295),
    // Asymmetric single solar wing along +X
    makeBoxPart(0.56, 0.02, 0.22, 0.62, 0, -0.02),
    // Opposite RTG / instrument boom along -X
    makeBoxPart(0.62, 0.045, 0.055, -0.58, 0, -0.02),
    // Aft instrument / magnetometer boom along -Z
    makeBoxPart(0.04, 0.04, 0.40, 0, 0, -0.32),
  ]);
}
