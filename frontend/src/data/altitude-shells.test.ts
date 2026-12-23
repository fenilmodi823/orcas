import { describe, expect, it } from 'vitest';
import { ObjType, OrbitClass, type ObjectMeta } from './catalog-types.js';
import { computeAltitudeShells, LEO_BIN_COUNT, meanAltitudeKm } from './altitude-shells.js';

function obj(norad: string, meanMotion: number, type: ObjType, orbitClass = OrbitClass.LEO): ObjectMeta {
  return {
    norad: norad as ObjectMeta['norad'],
    name: `SAT-${norad}`,
    objectId: '2026-001A',
    type,
    orbitClass,
    isActive: true,
    sourceType: 'real',
    source: 'spacetrack-gp',
    epochMs: Date.UTC(2026, 11, 21),
    owner: null,
    launchDate: null,
    launchSite: null,
    opsStatusCode: null,
    rcsM2: null,
    record: { MEAN_MOTION: meanMotion, ECCENTRICITY: 0.001, INCLINATION: 53 } as ObjectMeta['record'],
  };
}

describe('altitude-shells', () => {
  it('bins LEO objects accurately into 50 km shells and identifies the peak shell', () => {
    // ~550 km circular orbit => mean motion ~15.06 rev/day; ~800 km => ~14.27 rev/day
    const alt550 = meanAltitudeKm(15.06);
    expect(alt550).toBeGreaterThan(540);
    expect(alt550).toBeLessThan(560);

    const summary = computeAltitudeShells([
      obj('1', 15.06, ObjType.Payload),
      obj('2', 15.06, ObjType.Payload),
      obj('3', 14.27, ObjType.Debris),
      obj('4', 1.0027, ObjType.Payload, OrbitClass.GEO),
    ]);
    expect(summary.leoBins).toHaveLength(LEO_BIN_COUNT);
    expect(summary.peakBin?.minKm).toBe(500);
    expect(summary.peakBin?.maxKm).toBe(550);
    expect(summary.peakBin?.payloads).toBe(2);
    expect(summary.regimes.leo).toBe(3);
    expect(summary.regimes.geo).toBe(1);
    const bin800 = summary.leoBins.find((b) => b.minKm === 800);
    expect(bin800?.debris).toBe(1);
  });
});
