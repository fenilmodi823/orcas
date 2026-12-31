import { describe, expect, it } from 'vitest';
import {
  classifyDeepSpaceProxy,
  createDeepSpaceProbeGeometry,
  createDeepSpaceProxyGeometry,
  type DeepSpaceProxyClass,
  SPACECRAFT_PROXY_SCALE_KM,
} from './spacecraft-proxy.js';

const ALL_CLASSES: readonly DeepSpaceProxyClass[] = [
  'solar-cruiser',
  'lucy-fan',
  'orion-esm',
  'compact-orbiter',
];

describe('createDeepSpaceProbeGeometry', () => {
  it('exposes the 8 m representative probe radius in km', () => {
    expect(SPACECRAFT_PROXY_SCALE_KM).toBe(0.008);
  });

  it('builds a non-indexed, unit-sphere-bounded mesh with normals and <= 180 tris', () => {
    const geom = createDeepSpaceProbeGeometry();
    expect(geom.index).toBeNull();

    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    expect(pos).toBeDefined();
    expect(norm).toBeDefined();
    expect(norm.count).toBe(pos.count);

    const tris = pos.count / 3;
    expect(tris).toBeGreaterThan(0);
    expect(tris).toBeLessThanOrEqual(180);

    let maxRadius = 0;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (r > maxRadius) maxRadius = r;
    }
    expect(maxRadius).toBeLessThanOrEqual(1.000001);
    expect(geom.boundingSphere).not.toBeNull();
    expect(geom.boundingSphere!.radius).toBeLessThanOrEqual(1.000001);

    geom.dispose();
  });

  it('orients the wide parabolic high-gain dish along +Z, solar wings along +-X, and boom along -Z', () => {
    const geom = createDeepSpaceProbeGeometry();
    const pos = geom.getAttribute('position');

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let dishRadialMax = 0;
    let aftRadialMax = 0;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const radial = Math.hypot(x, y);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      if (z > 0.14 && radial > dishRadialMax) dishRadialMax = radial;
      if (z < -0.15 && radial > aftRadialMax) aftRadialMax = radial;
    }

    expect(maxZ).toBeGreaterThanOrEqual(0.3);
    expect(dishRadialMax).toBeGreaterThanOrEqual(0.3);
    expect(minZ).toBeLessThanOrEqual(-0.45);
    expect(aftRadialMax).toBeLessThan(0.1);
    expect(maxX).toBeGreaterThanOrEqual(0.75);
    expect(minX).toBeLessThanOrEqual(-0.75);

    geom.dispose();
  });
});

describe('classifyDeepSpaceProxy', () => {
  it.each<[string, DeepSpaceProxyClass]>([
    ['europa-clipper', 'solar-cruiser'],
    ['juice', 'solar-cruiser'],
    ['psyche', 'solar-cruiser'],
    ['bepicolombo', 'solar-cruiser'],
    ['lucy', 'lucy-fan'],
    ['artemis-1', 'orion-esm'],
    ['artemis-2', 'orion-esm'],
    ['new-horizons', 'compact-orbiter'],
    ['chandrayaan-2', 'compact-orbiter'],
    ['mangalyaan', 'compact-orbiter'],
    ['unknown-probe', 'compact-orbiter'],
  ])('maps %s to %s', (spacecraftId, expectedClass) => {
    expect(classifyDeepSpaceProxy(spacecraftId)).toBe(expectedClass);
  });
});

describe('createDeepSpaceProxyGeometry', () => {
  it.each(ALL_CLASSES)(
    'builds valid unit-sphere-normalized geometry for %s',
    (cls) => {
      const geom = createDeepSpaceProxyGeometry(cls);
      expect(geom.index).toBeNull();

      const pos = geom.getAttribute('position');
      const norm = geom.getAttribute('normal');
      expect(pos).toBeDefined();
      expect(norm).toBeDefined();
      expect(pos.count).toBeGreaterThan(20);
      expect(norm.count).toBe(pos.count);

      const tris = pos.count / 3;
      expect(tris).toBeLessThanOrEqual(240);

      let maxR = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        expect(Number.isFinite(x)).toBe(true);
        expect(Number.isFinite(y)).toBe(true);
        expect(Number.isFinite(z)).toBe(true);
        expect(Number.isFinite(norm.getX(i))).toBe(true);
        expect(Number.isFinite(norm.getY(i))).toBe(true);
        expect(Number.isFinite(norm.getZ(i))).toBe(true);
        const r = Math.hypot(x, y, z);
        if (r > maxR) maxR = r;
      }

      expect(maxR).toBeGreaterThan(0.85);
      expect(maxR).toBeLessThanOrEqual(1.05);
      expect(geom.boundingSphere).not.toBeNull();
      expect(geom.boundingSphere!.radius).toBeLessThanOrEqual(1.05);

      geom.dispose();
    },
  );

  it('produces distinct vertex counts or bounding extents across all 4 classes', () => {
    const signatures = ALL_CLASSES.map((cls) => {
      const geom = createDeepSpaceProxyGeometry(cls);
      const pos = geom.getAttribute('position');
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const sig = `${pos.count}:${(maxX - minX).toFixed(2)}:${(maxY - minY).toFixed(2)}:${(maxZ - minZ).toFixed(2)}`;
      geom.dispose();
      return sig;
    });

    expect(new Set(signatures).size).toBe(ALL_CLASSES.length);
  });
});
