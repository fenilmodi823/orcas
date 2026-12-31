import { afterEach, describe, expect, it } from 'vitest';
import { OBLIQUITY_J2000_RAD } from '@orcas/physics';
import { useOverlayStore } from '../../state/overlay-store.js';
import {
  AU_KM,
  buildAltitudeShellSegments,
  buildCircleSegments,
  buildEclipticGridSegments,
  buildEquatorialGridSegments,
} from './reference-overlays-geometry.js';

function assertValidSegmentBuffer(buf: Float32Array): void {
  expect(buf).toBeInstanceOf(Float32Array);
  expect(buf.length).toBeGreaterThan(0);
  expect(buf.length % 6).toBe(0);
  for (let i = 0; i < buf.length; i++) {
    expect(Number.isFinite(buf[i])).toBe(true);
  }
}

describe('useOverlayStore', () => {
  afterEach(() => {
    useOverlayStore.setState({
      equatorialGrid: false,
      eclipticGrid: false,
      altitudeShells: false,
    });
  });

  it('defaults all three 3D reference overlays to false', () => {
    const state = useOverlayStore.getState();
    expect(state.equatorialGrid).toBe(false);
    expect(state.eclipticGrid).toBe(false);
    expect(state.altitudeShells).toBe(false);
  });

  it('toggles each overlay independently', () => {
    const { toggleOverlay } = useOverlayStore.getState();

    toggleOverlay('equatorialGrid');
    expect(useOverlayStore.getState().equatorialGrid).toBe(true);
    expect(useOverlayStore.getState().eclipticGrid).toBe(false);
    expect(useOverlayStore.getState().altitudeShells).toBe(false);

    toggleOverlay('eclipticGrid');
    expect(useOverlayStore.getState().equatorialGrid).toBe(true);
    expect(useOverlayStore.getState().eclipticGrid).toBe(true);
    expect(useOverlayStore.getState().altitudeShells).toBe(false);

    toggleOverlay('altitudeShells');
    expect(useOverlayStore.getState().altitudeShells).toBe(true);

    toggleOverlay('equatorialGrid');
    expect(useOverlayStore.getState().equatorialGrid).toBe(false);
    expect(useOverlayStore.getState().eclipticGrid).toBe(true);
    expect(useOverlayStore.getState().altitudeShells).toBe(true);
  });
});

describe('reference-overlays-geometry', () => {
  it('builds a tilted circle at AU_KM with expected length, radius, and obliquity Z extent', () => {
    const segments = 64;
    const buf = buildCircleSegments(AU_KM, segments, OBLIQUITY_J2000_RAD);
    assertValidSegmentBuffer(buf);
    expect(buf.length).toBe(segments * 6);

    let maxAbsZ = 0;
    for (let i = 0; i < buf.length; i += 3) {
      const x = buf[i]!;
      const y = buf[i + 1]!;
      const z = buf[i + 2]!;
      const r = Math.hypot(x, y, z);
      expect(Math.abs(r - AU_KM) / AU_KM).toBeLessThan(1e-5);
      maxAbsZ = Math.max(maxAbsZ, Math.abs(z));
    }

    const expectedMaxZ = AU_KM * Math.sin(OBLIQUITY_J2000_RAD);
    expect(Math.abs(maxAbsZ - expectedMaxZ) / expectedMaxZ).toBeLessThan(1e-4);
  });

  it('defaults buildCircleSegments to 128 segments in the XY plane', () => {
    const buf = buildCircleSegments(10_000);
    assertValidSegmentBuffer(buf);
    expect(buf.length).toBe(128 * 6);
    for (let i = 2; i < buf.length; i += 3) {
      expect(buf[i]).toBe(0);
    }
  });

  it('builds valid non-empty finite buffers for equatorial, ecliptic, and altitude shell grids', () => {
    const eq = buildEquatorialGridSegments();
    const ecl = buildEclipticGridSegments();
    const geo = buildAltitudeShellSegments(42_164);

    assertValidSegmentBuffer(eq);
    assertValidSegmentBuffer(ecl);
    assertValidSegmentBuffer(geo);

    // Equatorial grid: 4 rings * 96 segments + 12 RA spokes, all in z = 0
    expect(eq.length).toBe((4 * 96 + 12) * 6);
    for (let i = 2; i < eq.length; i += 3) {
      expect(eq[i]).toBe(0);
    }

    // Ecliptic grid: 5 AU rings * 128 segments + 12 longitude spokes
    expect(ecl.length).toBe((5 * 128 + 12) * 6);
    let maxEclRadius = 0;
    for (let i = 0; i < ecl.length; i += 3) {
      maxEclRadius = Math.max(maxEclRadius, Math.hypot(ecl[i]!, ecl[i + 1]!, ecl[i + 2]!));
    }
    expect(Math.abs(maxEclRadius - 30.07 * AU_KM) / (30.07 * AU_KM)).toBeLessThan(1e-5);

    // Altitude shell: equatorial ring + 2 orthogonal polar meridians, all on sphere r = 42_164 km
    let maxX = 0;
    let maxY = 0;
    let maxZ = 0;
    for (let i = 0; i < geo.length; i += 3) {
      const x = geo[i]!;
      const y = geo[i + 1]!;
      const z = geo[i + 2]!;
      expect(Math.abs(Math.hypot(x, y, z) - 42_164)).toBeLessThan(0.1);
      maxX = Math.max(maxX, Math.abs(x));
      maxY = Math.max(maxY, Math.abs(y));
      maxZ = Math.max(maxZ, Math.abs(z));
    }
    expect(maxX).toBeGreaterThan(42_000);
    expect(maxY).toBeGreaterThan(42_000);
    expect(maxZ).toBeGreaterThan(42_000);
  });
});
