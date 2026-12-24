import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { ObjType, OrbitClass, type ObjectMeta } from '../../data/catalog-types.js';

export const PROXY_SHAPE_IDS = [
  'constellation-flat',
  'geo-comms',
  'science-telescope',
  'rocket-body',
  'debris',
  'standard-payload',
] as const;

export type ProxyShapeId = (typeof PROXY_SHAPE_IDS)[number];

export const PROXY_SHAPE_INDEX: Readonly<Record<ProxyShapeId, number>> = {
  'constellation-flat': 0,
  'geo-comms': 1,
  'science-telescope': 2,
  'rocket-body': 3,
  debris: 4,
  'standard-payload': 5,
};

const TELESCOPE_NORADS = new Set<string>([
  '20580', // Hubble Space Telescope
  '25989', // XMM-Newton
  '27540', // INTEGRAL
  '33499', // Herschel
  '38358', // NuSTAR
  '44874', // CHEOPS
  '54754', // SWOT
]);

const TELESCOPE_NAME_RE =
  /\b(?:TELESCOPE|OBSERVATORY|HST|NUSTAR|XMM|INTEGRAL|CHEOPS|SWOT|ASTROSAT|XRISM|IXPE|EUCLID)\b/i;
const CONSTELLATION_NAME_RE = /^(?:STARLINK|ONEWEB|KUIPER|QIANFAN|G60)\b/i;
const DEBRIS_OR_RB_TAG_RE = /\b(?:DEB|R\/B)\b/i;

/**
 * Classify an Earth-orbiting catalogue object into one of 6 schematic
 * 3D proxy shapes (Lever B Part 1).
 */
export function classifyProxyShape(
  meta: Pick<ObjectMeta, 'name' | 'norad' | 'type' | 'orbitClass'>,
): ProxyShapeId {
  if (meta.type === ObjType.Debris) return 'debris';
  if (meta.type === ObjType.RocketBody) return 'rocket-body';
  if (TELESCOPE_NORADS.has(meta.norad) || TELESCOPE_NAME_RE.test(meta.name)) {
    return 'science-telescope';
  }
  if (
    (meta.type === ObjType.Payload || meta.type === ObjType.Unknown) &&
    !DEBRIS_OR_RB_TAG_RE.test(meta.name) &&
    CONSTELLATION_NAME_RE.test(meta.name)
  ) {
    return 'constellation-flat';
  }
  if (meta.type === ObjType.Payload && meta.orbitClass === OrbitClass.GEO) {
    return 'geo-comms';
  }
  return 'standard-payload';
}

type PartSpec =
  | {
      readonly kind: 'box';
      readonly size: readonly [number, number, number];
      readonly at: readonly [number, number, number];
      readonly rot?: readonly [number, number, number];
      readonly shear?: readonly [number, number];
    }
  | {
      readonly kind: 'cyl';
      readonly rTop: number;
      readonly rBot: number;
      readonly height: number;
      readonly segs: number;
      readonly at: readonly [number, number, number];
    };

const SHAPE_PARTS: Readonly<Record<ProxyShapeId, readonly PartSpec[]>> = {
  'constellation-flat': [
    { kind: 'box', size: [0.44, 0.08, 0.3], at: [0, 0, 0] },
    { kind: 'box', size: [0.72, 0.02, 0.34], at: [0.56, -0.02, 0] },
    { kind: 'box', size: [0.24, 0.04, 0.2], at: [0, 0.06, 0] },
  ],
  'geo-comms': [
    { kind: 'box', size: [0.28, 0.3, 0.28], at: [0, 0, 0] },
    { kind: 'box', size: [0.64, 0.02, 0.26], at: [0.64, 0, 0] },
    { kind: 'box', size: [0.64, 0.02, 0.26], at: [-0.64, 0, 0] },
    { kind: 'cyl', rTop: 0.14, rBot: 0.04, height: 0.05, segs: 8, at: [0.16, 0.18, 0.04] },
    { kind: 'cyl', rTop: 0.14, rBot: 0.04, height: 0.05, segs: 8, at: [-0.16, 0.18, 0.04] },
  ],
  'science-telescope': [
    { kind: 'cyl', rTop: 0.16, rBot: 0.16, height: 0.72, segs: 12, at: [0, 0, 0] },
    { kind: 'cyl', rTop: 0.2, rBot: 0.2, height: 0.2, segs: 12, at: [0, 0.26, 0] },
    { kind: 'box', size: [0.24, 0.06, 0.24], at: [0, -0.38, 0.04], rot: [0.32, 0, 0] },
    { kind: 'box', size: [0.54, 0.02, 0.22], at: [0.52, 0.06, 0] },
    { kind: 'box', size: [0.54, 0.02, 0.22], at: [-0.52, 0.06, 0] },
  ],
  'rocket-body': [
    { kind: 'cyl', rTop: 0.16, rBot: 0.16, height: 0.72, segs: 12, at: [0, -0.08, 0] },
    { kind: 'cyl', rTop: 0.12, rBot: 0.16, height: 0.12, segs: 12, at: [0, -0.5, 0] },
    { kind: 'cyl', rTop: 0.06, rBot: 0.15, height: 0.22, segs: 12, at: [0, 0.38, 0] },
  ],
  debris: [
    { kind: 'box', size: [0.64, 0.03, 0.36], at: [-0.08, 0.04, 0.02], rot: [0.35, 0.25, -0.42], shear: [0.3, 0] },
    { kind: 'box', size: [0.48, 0.03, 0.28], at: [0.12, -0.06, -0.05], rot: [-0.55, 0.8, 0.3], shear: [-0.25, 0.15] },
    { kind: 'box', size: [0.22, 0.16, 0.14], at: [-0.18, 0.14, 0.1], rot: [0.4, -0.6, 0.5] },
  ],
  'standard-payload': [
    { kind: 'box', size: [0.28, 0.48, 0.28], at: [0, 0, 0] },
    { kind: 'box', size: [0.14, 0.16, 0.14], at: [0, 0.3, 0] },
    { kind: 'box', size: [0.6, 0.02, 0.32], at: [0.64, 0, 0] },
    { kind: 'box', size: [0.6, 0.02, 0.32], at: [-0.64, 0, 0] },
  ],
};

function buildPartGeometry(spec: PartSpec): BufferGeometry {
  const mat = new Matrix4();
  if (spec.kind === 'cyl') {
    const geom = new CylinderGeometry(spec.rTop, spec.rBot, spec.height, spec.segs).toNonIndexed();
    geom.applyMatrix4(mat.makeTranslation(spec.at[0], spec.at[1], spec.at[2]));
    return geom;
  }
  const geom = new BoxGeometry(spec.size[0], spec.size[1], spec.size[2]).toNonIndexed();
  if (spec.shear) {
    mat.makeShear(spec.shear[0], 0, spec.shear[1], 0, 0, 0);
    geom.applyMatrix4(mat);
  }
  const pos = new Vector3(spec.at[0], spec.at[1], spec.at[2]);
  const quat = spec.rot
    ? new Quaternion().setFromEuler(new Euler(spec.rot[0], spec.rot[1], spec.rot[2]))
    : new Quaternion();
  mat.compose(pos, quat, new Vector3(1, 1, 1));
  geom.applyMatrix4(mat);
  if (spec.shear || spec.rot) {
    geom.computeVertexNormals();
  }
  return geom;
}

function clampUnitSphere(geom: BufferGeometry, positions: Float32Array): void {
  let maxNorm = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const r = Math.hypot(positions[i], positions[i + 1], positions[i + 2]);
    if (r > maxNorm) maxNorm = r;
  }
  geom.computeBoundingSphere();
  const sphereRadius = geom.boundingSphere?.radius ?? 0;
  const worst = Math.max(maxNorm, sphereRadius);
  if (worst > 1.0) {
    const factor = 0.999 / worst;
    for (let i = 0; i < positions.length; i++) {
      positions[i] *= factor;
    }
    geom.getAttribute('position').needsUpdate = true;
    geom.computeBoundingSphere();
  }
}

/**
 * Build a low-poly, non-indexed, unit-sphere-bounded procedural 3D
 * silhouette for the given satellite proxy class (`+Y` = nadir).
 * Caller owns the returned geometry and must call `.dispose()`.
 */
export function createProxyGeometry(shape: ProxyShapeId): BufferGeometry {
  const parts = SHAPE_PARTS[shape].map(buildPartGeometry);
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
