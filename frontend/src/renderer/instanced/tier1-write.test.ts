import { describe, expect, it } from 'vitest';
import { Color, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { TIER1_DIM_FACTOR, TIER1_ECLIPSE_FLOOR, writeTier1ClassInstances, writeTier1Instances } from './tier1-write.js';
import { createSatelliteProxyGeometry } from './satellite-proxy.js';
import { createProxyGeometry, PROXY_SHAPE_IDS } from './satellite-classes.js';
import { LOD_BAND_PX } from '../lod/lod-band.js';
import { ObjType, OrbitClass, type ObjectMeta } from '../../data/catalog-types.js';

const PX_PER_RAD = 1188;

/** White for every orbit class and the selection accent — preserves this
 * file's pre-P4.D23 assertions, which read `.r` as a direct stand-in for
 * brightness/dim, unaffected by which orbit class a fake object carries. */
const WHITE_ORBIT_CLASS_COLORS: readonly Color[] = [1, 1, 1, 1, 1].map(() => new Color(1, 1, 1));
const WHITE_SELECTED_COLOR = new Color(1, 1, 1);

function fakeObjects(count: number): ObjectMeta[] {
  return Array.from({ length: count }, (_, i) => ({
    norad: String(i) as ObjectMeta['norad'],
    name: String(i),
    objectId: String(i),
    type: ObjType.Payload,
    orbitClass: OrbitClass.LEO,
    isActive: true,
    sourceType: 'live',
    source: 'celestrak',
    epochMs: 0,
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record: {} as ObjectMeta['record'],
  }));
}

describe('writeTier1Instances — camera-relative origin', () => {
  function harness(objectKm: [number, number, number], camKm: [number, number, number]) {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    const frame = {
      positions: new Float32Array(objectKm),
      velocities: new Float32Array([0, 7.6, 0]),
      epochMs: 0,
      count: 1,
      generation: 0,
      flags: new Uint8Array(1),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];
    const camPosKm = new Vector3(...camKm);
    writeTier1Instances({
      mesh,
      frame,
      members: new Uint32Array([0]),
      memberCount: 1,
      camPosKm,
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(1),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
    });
    const local = new Matrix4();
    mesh.getMatrixAt(0, local);
    return { mesh, camPosKm, translation: new Vector3().setFromMatrixPosition(local) };
  }

  // The M1.7a review's defect (b). A LEO object sits ~7,000 km from the
  // origin; float32 quantises that to ~0.4 m, which is ~6 px of shimmer at
  // the 82 m the fly-to arrives at. Writing offsets instead keeps every
  // float32 value near zero.
  it('writes small offsets, never absolute world positions', () => {
    const { translation } = harness([2745.3, -5986.5, 1672.3], [2745.35, -5986.5, 1672.3]);
    expect(translation.length()).toBeLessThan(1);
  });

  it('still places the instance at its true world position', () => {
    const { mesh, camPosKm, translation } = harness([2745.3, -5986.5, 1672.3], [2745.35, -5986.5, 1672.3]);
    const world = translation.clone().add(mesh.position);
    expect(mesh.position).toEqual(camPosKm);
    expect(world.x).toBeCloseTo(2745.3, 2);
    expect(world.y).toBeCloseTo(-5986.5, 2);
    expect(world.z).toBeCloseTo(1672.3, 2);
  });

  // Nadir points at Earth's centre, so it must come from the absolute
  // position. Deriving it from the camera-relative one would aim the proxy
  // at the camera instead.
  it('keeps the nadir pose referenced to Earth, not to the camera', () => {
    const near = harness([7000, 0, 0], [7000.1, 0, 0]);
    const far = harness([7000, 0, 0], [0, 0, 42164]);
    const a = new Matrix4();
    const b = new Matrix4();
    near.mesh.getMatrixAt(0, a);
    far.mesh.getMatrixAt(0, b);
    const qa = new Quaternion();
    const qb = new Quaternion();
    a.decompose(new Vector3(), qa, new Vector3()); // decompose, not
    b.decompose(new Vector3(), qb, new Vector3()); // setFromRotationMatrix: the matrix carries scale
    expect(Math.abs(qa.dot(qb))).toBeCloseTo(1, 6);
  });
});

describe('writeTier1Instances — P4.D27 focus dim', () => {
  function frameOf(positions: number[]): Parameters<typeof writeTier1Instances>[0]['frame'] {
    return {
      positions: new Float32Array(positions),
      velocities: new Float32Array(positions.length).fill(0),
      epochMs: 0,
      count: positions.length / 3,
      generation: 0,
      flags: new Uint8Array(positions.length / 3),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];
  }

  // Close enough that instanceBrightness saturates to 1 for both members —
  // isolates the dim factor from the distance-based brightness curve.
  const CLOSE_CAM: [number, number, number] = [7000.01, 0, 0];

  it('dims every non-selected instance to TIER1_DIM_FACTOR while a selection is active', () => {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    writeTier1Instances({
      mesh,
      frame: frameOf([7000, 0, 0, 7000, 0, 0.01]),
      members: new Uint32Array([0, 1]),
      memberCount: 2,
      camPosKm: new Vector3(...CLOSE_CAM),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(2),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
      selectedIndex: 0,
    });
    const selected = new Color();
    const other = new Color();
    mesh.getColorAt(0, selected);
    mesh.getColorAt(1, other);
    expect(selected.r).toBeCloseTo(1, 3);
    expect(other.r).toBeCloseTo(TIER1_DIM_FACTOR, 3);
  });

  it('dims nothing when no selection is active', () => {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    writeTier1Instances({
      mesh,
      frame: frameOf([7000, 0, 0, 7000, 0, 0.01]),
      members: new Uint32Array([0, 1]),
      memberCount: 2,
      camPosKm: new Vector3(...CLOSE_CAM),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(2),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
      // selectedIndex omitted — pre-M1.7b callers keep their old behaviour.
    });
    const a = new Color();
    const b = new Color();
    mesh.getColorAt(0, a);
    mesh.getColorAt(1, b);
    expect(a.r).toBeCloseTo(1, 3);
    expect(b.r).toBeCloseTo(1, 3);
  });
});

describe('writeTier1Instances — P4.D23/24 orbit-class colour', () => {
  const CLOSE_CAM: [number, number, number] = [7000.01, 0, 0];
  const ORBIT_CLASS_COLORS: readonly Color[] = [
    new Color(1, 0, 0), // LEO
    new Color(0, 1, 0), // MEO
    new Color(0, 0, 1), // GEO
    new Color(1, 1, 0), // HEO
    new Color(1, 0, 1), // Unknown
  ];
  const SELECTED_COLOR = new Color(0, 1, 1);

  function frameOf(positions: number[]): Parameters<typeof writeTier1Instances>[0]['frame'] {
    return {
      positions: new Float32Array(positions),
      velocities: new Float32Array(positions.length).fill(0),
      epochMs: 0,
      count: positions.length / 3,
      generation: 0,
      flags: new Uint8Array(positions.length / 3),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];
  }

  it("a non-selected instance is coloured by its own object's orbit class", () => {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    const objects = fakeObjects(2);
    objects[1] = { ...objects[1], orbitClass: OrbitClass.MEO };
    writeTier1Instances({
      mesh,
      frame: frameOf([7000, 0, 0, 7000, 0, 0.01]),
      members: new Uint32Array([0, 1]),
      memberCount: 2,
      camPosKm: new Vector3(...CLOSE_CAM),
      pixelsPerRadian: PX_PER_RAD,
      objects,
      orbitClassColors: ORBIT_CLASS_COLORS,
      selectedColor: SELECTED_COLOR,
      band: LOD_BAND_PX,
    });
    const leo = new Color();
    const meo = new Color();
    mesh.getColorAt(0, leo);
    mesh.getColorAt(1, meo);
    expect(leo.g).toBeCloseTo(0, 3); // LEO is red, not green
    expect(meo.g).toBeCloseTo(1, 3); // MEO is green
  });

  it('a selected instance is coloured by the selection accent, not its orbit class', () => {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    writeTier1Instances({
      mesh,
      frame: frameOf([7000, 0, 0]),
      members: new Uint32Array([0]),
      memberCount: 1,
      camPosKm: new Vector3(...CLOSE_CAM),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(1),
      orbitClassColors: ORBIT_CLASS_COLORS,
      selectedColor: SELECTED_COLOR,
      band: LOD_BAND_PX,
      selectedIndex: 0,
    });
    const color = new Color();
    mesh.getColorAt(0, color);
    expect(color.r).toBeCloseTo(0, 3); // not LEO's red
    expect(color.g).toBeCloseTo(1, 3); // the selection accent's cyan
    expect(color.b).toBeCloseTo(1, 3);
  });
});

describe('writeTier1Instances — Earth shadow', () => {
  function red(objectKm: [number, number, number], sunKm?: [number, number, number]): number {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    const frame = {
      positions: new Float32Array(objectKm),
      velocities: new Float32Array([0, 7.6, 0]),
      epochMs: 0,
      count: 1,
      generation: 0,
      flags: new Uint8Array(1),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];
    writeTier1Instances({
      mesh,
      frame,
      members: new Uint32Array([0]),
      memberCount: 1,
      // 50 m away: the body fills the view, so Tier 1 carries all of the intensity.
      camPosKm: new Vector3(objectKm[0], objectKm[1] + 0.05, objectKm[2]),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(1),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
      sunJ2000Km: sunKm ? new Vector3(...sunKm) : undefined,
    });
    const colour = new Color();
    mesh.getColorAt(0, colour);
    return colour.r;
  }
  const SUN: [number, number, number] = [149_597_870.7, 0, 0];

  it('leaves a sunlit body at full brightness', () => {
    expect(red([7000, 0, 0], SUN)).toBeCloseTo(1, 6);
  });

  it('dims a body in the umbra to the legibility floor, never to black', () => {
    expect(red([-7000, 0, 0], SUN)).toBeCloseTo(TIER1_ECLIPSE_FLOOR, 6);
    expect(TIER1_ECLIPSE_FLOOR).toBeGreaterThan(0);
  });

  it('changes nothing when no Sun position is supplied', () => {
    expect(red([-7000, 0, 0])).toBeCloseTo(1, 6);
  });
});

describe('writeTier1Instances — hiddenIndices for 3D models', () => {
  it('hides only the modelled proxy', () => {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    const frame = {
      positions: new Float32Array([7000, 0, 0, 7000, 0, 0.02, 7000, 0, 0.04]),
      velocities: new Float32Array(9),
      epochMs: 0,
      count: 3,
      generation: 0,
      flags: new Uint8Array(3),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];
    writeTier1Instances({
      mesh,
      frame,
      members: new Uint32Array([0, 1, 2]),
      memberCount: 3,
      camPosKm: new Vector3(7000.05, 0, 0),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(3),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
      hiddenIndices: new Int32Array([1, -1, -1]),
    });
    const m0 = new Matrix4();
    const m1 = new Matrix4();
    const m2 = new Matrix4();
    const col = new Vector3();
    mesh.getMatrixAt(0, m0);
    mesh.getMatrixAt(1, m1);
    mesh.getMatrixAt(2, m2);
    expect(col.setFromMatrixColumn(m0, 0).length()).toBeGreaterThan(0);
    expect(col.setFromMatrixColumn(m1, 0).length()).toBe(0);
    expect(col.setFromMatrixColumn(m1, 1).length()).toBe(0);
    expect(col.setFromMatrixColumn(m1, 2).length()).toBe(0);
    expect(col.setFromMatrixColumn(m2, 0).length()).toBeGreaterThan(0);
  });

  it('also collapses co-located docked proxies inside a ready 3D model volume while keeping separate satellites visible', () => {
    const mesh = new InstancedMesh(createSatelliteProxyGeometry(), new MeshStandardMaterial(), 4);
    // 0 = ISS (25544), 1 = docked ISS (UNITY) at identical coords, 2 = separate craft 500 m away
    const frame = {
      positions: new Float32Array([7000, 0, 0, 7000, 0, 0, 7000.5, 0, 0]),
      velocities: new Float32Array(9),
      epochMs: 0,
      count: 3,
      generation: 0,
      flags: new Uint8Array(3),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];
    const hiddenVolumes = new Float64Array([7000, 0, 0, 0.0545, 0, 0, 0, 0, 0, 0, 0, 0]);
    writeTier1Instances({
      mesh,
      frame,
      members: new Uint32Array([0, 1, 2]),
      memberCount: 3,
      camPosKm: new Vector3(7000.2, 0, 0),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(3),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
      hiddenIndices: new Int32Array([0, -1, -1]),
      hiddenVolumes,
    });
    const m0 = new Matrix4();
    const m1 = new Matrix4();
    const m2 = new Matrix4();
    const col = new Vector3();
    mesh.getMatrixAt(0, m0);
    mesh.getMatrixAt(1, m1);
    mesh.getMatrixAt(2, m2);
    expect(col.setFromMatrixColumn(m0, 0).length()).toBe(0);
    expect(col.setFromMatrixColumn(m1, 0).length()).toBe(0);
    expect(col.setFromMatrixColumn(m2, 0).length()).toBeGreaterThan(0);
  });
});

describe('writeTier1ClassInstances', () => {
  it('routes members into their class buckets, sets mesh counts, and returns total written', () => {
    const mat = new MeshStandardMaterial();
    const meshes = PROXY_SHAPE_IDS.map((id) => new InstancedMesh(createProxyGeometry(id), mat, 8));
    const counts = new Int32Array(PROXY_SHAPE_IDS.length);
    const shapeByIndex = new Uint8Array([0, 3, 4, 0, 5]);
    const frame = {
      positions: new Float32Array([
        7000, 0, 0,
        7000, 0, 0.02,
        7000, 0, 0.04,
        7000, 0, 0.06,
        7000, 0, 0.08,
      ]),
      velocities: new Float32Array(15),
      epochMs: 0,
      count: 5,
      generation: 0,
      flags: new Uint8Array(5),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];

    const total = writeTier1ClassInstances({
      meshes,
      counts,
      shapeByIndex,
      frame,
      members: new Uint32Array([0, 1, 2, 3, 4]),
      memberCount: 5,
      camPosKm: new Vector3(7000.05, 0, 0),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(5),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
    });

    expect(total).toBe(5);
    expect(meshes[0].count).toBe(2); // bucket 0 (constellation-flat): members 0 and 3
    expect(meshes[1].count).toBe(0);
    expect(meshes[2].count).toBe(0);
    expect(meshes[3].count).toBe(1); // bucket 3 (rocket-body): member 1
    expect(meshes[4].count).toBe(1); // bucket 4 (debris): member 2
    expect(meshes[5].count).toBe(1); // bucket 5 (standard-payload): member 4

    // Reusing the same counts array on a subsequent frame with fewer members resets old counts
    const total2 = writeTier1ClassInstances({
      meshes,
      counts,
      shapeByIndex,
      frame,
      members: new Uint32Array([2]),
      memberCount: 1,
      camPosKm: new Vector3(7000.05, 0, 0),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(5),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
    });
    expect(total2).toBe(1);
    expect(meshes[0].count).toBe(0);
    expect(meshes[4].count).toBe(1);
  });

  it('skips null mesh slots cleanly and preserves camera-relative origin + hiddenIndices', () => {
    const mat = new MeshStandardMaterial();
    const m0 = new InstancedMesh(createProxyGeometry('constellation-flat'), mat, 4);
    const meshes: (InstancedMesh | null)[] = [m0, null, null, null, null, null];
    const counts = new Int32Array(PROXY_SHAPE_IDS.length);
    const shapeByIndex = new Uint8Array([0, 2, 0]);
    const frame = {
      positions: new Float32Array([7000, 0, 0, 7000, 0, 0.02, 7000, 0, 0.04]),
      velocities: new Float32Array(9),
      epochMs: 0,
      count: 3,
      generation: 0,
      flags: new Uint8Array(3),
    } as unknown as Parameters<typeof writeTier1Instances>[0]['frame'];

    const total = writeTier1ClassInstances({
      meshes,
      counts,
      shapeByIndex,
      frame,
      members: new Uint32Array([0, 1, 2]),
      memberCount: 3,
      camPosKm: new Vector3(7000.05, 0, 0),
      pixelsPerRadian: PX_PER_RAD,
      objects: fakeObjects(3),
      orbitClassColors: WHITE_ORBIT_CLASS_COLORS,
      selectedColor: WHITE_SELECTED_COLOR,
      band: LOD_BAND_PX,
      hiddenIndices: new Int32Array([2, -1, -1]),
    });

    expect(total).toBe(2);
    expect(m0.count).toBe(2);
    expect(m0.position).toEqual(new Vector3(7000.05, 0, 0));

    const mat0 = new Matrix4();
    const mat1 = new Matrix4();
    const col = new Vector3();
    m0.getMatrixAt(0, mat0);
    m0.getMatrixAt(1, mat1);
    expect(col.setFromMatrixColumn(mat0, 0).length()).toBeGreaterThan(0);
    expect(col.setFromMatrixColumn(mat1, 0).length()).toBe(0);
  });
});
