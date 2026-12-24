import { describe, expect, it } from 'vitest';
import {
  createDeepSpaceProbeGeometry,
  SPACECRAFT_PROXY_SCALE_KM,
} from './spacecraft-proxy.js';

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
