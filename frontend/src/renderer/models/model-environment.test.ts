import { describe, expect, it } from 'vitest';
import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { buildOrbitalEnvironmentScene } from './model-environment.js';
import { applyModelEclipse, prepareModelClone } from './model-lifecycle.js';

describe('buildOrbitalEnvironmentScene', () => {
  it('constructs a space-and-earthshine reflection rig with clean disposal', () => {
    const { scene, dispose } = buildOrbitalEnvironmentScene();
    const meshes = scene.children.filter((c): c is Mesh => c instanceof Mesh);
    expect(meshes.length).toBe(5);
    for (const mesh of meshes) {
      expect(mesh.material).toBeInstanceOf(MeshBasicMaterial);
    }
    expect(() => dispose()).not.toThrow();
  });
});

describe('applyModelEclipse envMapIntensity scaling', () => {
  it('dims and restores PBR envMapIntensity proportionally with eclipse shade', () => {
    const src = new Group();
    const mat = new MeshStandardMaterial({ color: new Color(1, 1, 1), metalness: 0.9, roughness: 0.3 });
    mat.envMapIntensity = 1.2;
    src.add(new Mesh(new BoxGeometry(1, 1, 1), mat));

    const prepared = prepareModelClone(src, '/models/test.glb', 0.01, new Color('#a6b2c6'), true);
    const cloned = prepared.materials[0]!.material as MeshStandardMaterial;

    applyModelEclipse(prepared.materials, 0.25);
    expect(cloned.envMapIntensity).toBeCloseTo(0.3, 6);

    applyModelEclipse(prepared.materials, 1);
    expect(cloned.envMapIntensity).toBeCloseTo(1.2, 6);
  });
});
