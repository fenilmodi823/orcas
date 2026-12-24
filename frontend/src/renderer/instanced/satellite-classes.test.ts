import { describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type NoradId, type ObjectMeta } from '../../data/catalog-types.js';
import {
  classifyProxyShape,
  createProxyGeometry,
  PROXY_SHAPE_IDS,
  type ProxyShapeId,
} from './satellite-classes.js';

function makeMeta(
  overrides: Partial<Pick<ObjectMeta, 'name' | 'norad' | 'type' | 'orbitClass'>> = {},
): Pick<ObjectMeta, 'name' | 'norad' | 'type' | 'orbitClass'> {
  return {
    name: 'GENERIC SAT',
    norad: '99999' as NoradId,
    type: ObjType.Payload,
    orbitClass: OrbitClass.LEO,
    ...overrides,
  };
}

describe('classifyProxyShape', () => {
  it('classifies Debris and RocketBody regardless of name or NORAD', () => {
    expect(classifyProxyShape(makeMeta({ type: ObjType.Debris, name: 'STARLINK-1000 DEB' }))).toBe('debris');
    expect(classifyProxyShape(makeMeta({ type: ObjType.Debris, norad: '20580' as NoradId, name: 'HST DEB' }))).toBe(
      'debris',
    );
    expect(classifyProxyShape(makeMeta({ type: ObjType.RocketBody, name: 'STARLINK R/B' }))).toBe('rocket-body');
    expect(classifyProxyShape(makeMeta({ type: ObjType.RocketBody, orbitClass: OrbitClass.GEO }))).toBe('rocket-body');
  });

  it('classifies known unmodelled observatories by NORAD and telescope payload names', () => {
    for (const norad of ['20580', '38358', '54754', '25989', '27540', '44874', '33499']) {
      expect(classifyProxyShape(makeMeta({ norad: norad as NoradId, name: 'UNKNOWN' }))).toBe('science-telescope');
    }
    for (const name of ['EUCLID', 'XRISM', 'IXPE', 'ASTROSAT', 'HUBBLE SPACE TELESCOPE', 'CHANDRA X-RAY OBSERVATORY', 'HST']) {
      expect(classifyProxyShape(makeMeta({ name }))).toBe('science-telescope');
    }
  });

  it('classifies flat-panel LEO broadband constellations for Payload and Unknown only when not DEB or R/B', () => {
    for (const name of ['STARLINK-31000', 'ONEWEB-0412', 'KUIPER-PROTO-1', 'QIANFAN-12', 'G60-05']) {
      expect(classifyProxyShape(makeMeta({ name, type: ObjType.Payload }))).toBe('constellation-flat');
      expect(classifyProxyShape(makeMeta({ name, type: ObjType.Unknown }))).toBe('constellation-flat');
    }
    expect(classifyProxyShape(makeMeta({ name: 'STARLINK-1234 DEB', type: ObjType.Payload }))).toBe('standard-payload');
    expect(classifyProxyShape(makeMeta({ name: 'ONEWEB-01 R/B', type: ObjType.Unknown }))).toBe('standard-payload');
  });

  it('classifies GEO payloads as geo-comms and everything else as standard-payload', () => {
    expect(classifyProxyShape(makeMeta({ name: 'INTELSAT 901', orbitClass: OrbitClass.GEO, type: ObjType.Payload }))).toBe(
      'geo-comms',
    );
    expect(classifyProxyShape(makeMeta({ name: 'UNKNOWN GEO', orbitClass: OrbitClass.GEO, type: ObjType.Unknown }))).toBe(
      'standard-payload',
    );
    expect(classifyProxyShape(makeMeta({ name: 'GPS BIIR-2', orbitClass: OrbitClass.MEO }))).toBe('standard-payload');
    expect(classifyProxyShape(makeMeta({ name: 'MOLNIYA 1-91', orbitClass: OrbitClass.HEO }))).toBe('standard-payload');
  });
});

describe('createProxyGeometry', () => {
  it('exposes all 6 expected proxy shape IDs', () => {
    expect(PROXY_SHAPE_IDS).toEqual([
      'constellation-flat',
      'geo-comms',
      'science-telescope',
      'rocket-body',
      'debris',
      'standard-payload',
    ]);
  });

  it.each(PROXY_SHAPE_IDS)('%s is non-indexed, has normals, <= 180 tris, and fits strictly inside the unit sphere', (shape: ProxyShapeId) => {
    const geom = createProxyGeometry(shape);
    expect(geom.index).toBeNull();
    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    expect(pos).toBeDefined();
    expect(norm).toBeDefined();
    expect(norm.count).toBe(pos.count);

    const tris = pos.count / 3;
    expect(tris).toBeGreaterThan(0);
    expect(tris).toBeLessThanOrEqual(shape === 'debris' ? 48 : 180);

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

  it('produces 6 distinct silhouettes with nadir asymmetry on oriented craft', () => {
    const signatures = new Set<string>();
    for (const shape of PROXY_SHAPE_IDS) {
      const geom = createProxyGeometry(shape);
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
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      if (shape !== 'debris') {
        expect(Math.abs(maxY + minY)).toBeGreaterThan(0.02);
      }
      signatures.add(
        `${pos.count}:${minX.toFixed(2)}:${maxX.toFixed(2)}:${minY.toFixed(2)}:${maxY.toFixed(2)}:${minZ.toFixed(2)}:${maxZ.toFixed(2)}`,
      );
      geom.dispose();
    }
    expect(signatures.size).toBe(PROXY_SHAPE_IDS.length);
  });
});
