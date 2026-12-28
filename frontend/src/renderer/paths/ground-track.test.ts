import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import {
  satrecFromOmm,
  propagate,
  temeToJ2000Matrix,
  applyMat3,
  WGS84_A_KM,
  WGS84_B_KM,
  type OmmRecord,
} from '@orcas/physics';
import {
  DEFAULT_GROUND_TRACK_SAMPLES,
  GROUND_TRACK_OFFSET_KM,
  GroundTrackError,
  groundTrackEarthToJ2000Matrix,
  sampleGroundTrack,
} from './ground-track.js';

/** Same ISS-like fixture shape orbit-path.test.ts uses. */
function issLikeRecord(overrides: Partial<OmmRecord> = {}): OmmRecord {
  return {
    OBJECT_NAME: 'ISS (ZARYA)',
    OBJECT_ID: '1998-067A',
    EPOCH: '2026-08-13T20:35:52.287648+00:00',
    MEAN_MOTION: 15.49433609,
    ECCENTRICITY: 0.00074948,
    INCLINATION: 51.6326,
    RA_OF_ASC_NODE: 14.6698,
    ARG_OF_PERICENTER: 43.6909,
    MEAN_ANOMALY: 316.4672,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: '25544',
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 58069,
    BSTAR: 0.000085019655,
    MEAN_MOTION_DOT: 0.00004307,
    MEAN_MOTION_DDOT: 0,
    ...overrides,
  };
}

const EPOCH_MS = Date.parse('2026-08-13T20:35:52.287Z');
const TWO_PI = 2 * Math.PI;

function wrapAngleRad(delta: number): number {
  return ((((delta + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI) - Math.PI;
}

describe('sampleGroundTrack', () => {
  const record = issLikeRecord();
  const satrec = satrecFromOmm(record);
  const EXPECTED_OFFSET_KM = 2;

  it('fills the requested number of samples with finite values', () => {
    const { positions, azimuthsRad } = sampleGroundTrack({ satrec, record, noradId: '25544', atMs: EPOCH_MS });
    expect(positions.length).toBe(DEFAULT_GROUND_TRACK_SAMPLES * 3);
    expect(azimuthsRad.length).toBe(DEFAULT_GROUND_TRACK_SAMPLES);
    expect([...positions].every(Number.isFinite)).toBe(true);
    expect([...azimuthsRad].every(Number.isFinite)).toBe(true);
  });

  it('exports the 2 km ground-track surface offset', () => {
    expect(GROUND_TRACK_OFFSET_KM).toBe(EXPECTED_OFFSET_KM);
  });

  // Every sample must sit on the lifted WGS84 ellipsoid (a = 6380.137 km,
  // b = 6358.7523142 km) so equatorial tracks never bury inside the Earth mesh.
  it('places every sample on the lifted WGS84 ellipsoid', () => {
    const { positions } = sampleGroundTrack({ satrec, record, noradId: '25544', atMs: EPOCH_MS });
    const aKm = WGS84_A_KM + EXPECTED_OFFSET_KM;
    const bKm = WGS84_B_KM + EXPECTED_OFFSET_KM;
    for (let i = 0; i < DEFAULT_GROUND_TRACK_SAMPLES; i++) {
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];
      const normEllipsoid = Math.sqrt((x * x + y * y) / (aKm * aKm) + (z * z) / (bKm * bKm));
      expect(normEllipsoid).toBeCloseTo(1, 5);
    }
  });

  // With odd samples = 181, midpoint i = 90 lands on exact EPOCH_MS. Rotating
  // that ECEF sample back to J2000 with groundTrackEarthToJ2000Matrix must
  // align collinearly with the satellite's J2000 position at EPOCH_MS.
  it('aligns the midpoint sample collinearly with the satellite J2000 ray at EPOCH_MS', () => {
    const samples = 181;
    const mid = 90;
    const { positions } = sampleGroundTrack({ satrec, record, noradId: '25544', atMs: EPOCH_MS, samples });
    const at = new Date(EPOCH_MS);
    const out = new Matrix4();
    const returned = groundTrackEarthToJ2000Matrix(at, out);
    expect(returned).toBe(out);

    const groundJ2000 = new Vector3(
      positions[mid * 3],
      positions[mid * 3 + 1],
      positions[mid * 3 + 2],
    ).applyMatrix4(returned);
    const sat = applyMat3(temeToJ2000Matrix(at), propagate(satrec, at, '25544').positionEciKm);
    const satVec = new Vector3(sat.x, sat.y, sat.z);
    const cosAngle = groundJ2000.dot(satVec) / (groundJ2000.length() * satVec.length());
    expect(cosAngle).toBeCloseTo(1, 6);
  });

  // A geostationary satellite revolves once per sidereal day, so in rotating
  // Earth-fixed ECEF its sub-satellite track stays localized (< 2° longitude
  // spread) instead of sweeping 360° around the globe.
  it('keeps a geostationary satellite localized in Earth-fixed longitude over one orbit', () => {
    const geoRecord = issLikeRecord({
      OBJECT_NAME: 'GEO TEST',
      NORAD_CAT_ID: '99990',
      MEAN_MOTION: 1.00273791,
      INCLINATION: 0.02,
      ECCENTRICITY: 0.0001,
      BSTAR: 0,
      MEAN_MOTION_DOT: 0,
      MEAN_MOTION_DDOT: 0,
    });
    const geoSatrec = satrecFromOmm(geoRecord);
    const { positions, azimuthsRad } = sampleGroundTrack({
      satrec: geoSatrec,
      record: geoRecord,
      noradId: '99990',
      atMs: EPOCH_MS,
    });

    const refAz = azimuthsRad[0];
    let minDiff = 0;
    let maxDiff = 0;
    for (let i = 0; i < azimuthsRad.length; i++) {
      const diff = wrapAngleRad(azimuthsRad[i] - refAz);
      if (diff < minDiff) minDiff = diff;
      if (diff > maxDiff) maxDiff = diff;
    }
    const lonSpreadDeg = ((maxDiff - minDiff) * 180) / Math.PI;
    expect(lonSpreadDeg).toBeLessThan(2.0);

    // Equatorial GEO sample should sit at WGS84_A_KM + 2 = 6380.137 km (not 6373 km).
    const eqRadiusKm = Math.hypot(positions[0], positions[1], positions[2]);
    expect(eqRadiusKm).toBeCloseTo(WGS84_A_KM + EXPECTED_OFFSET_KM, 2);
  });

  it('matches atan2(y, x) of each projected sample', () => {
    const { positions, azimuthsRad } = sampleGroundTrack({ satrec, record, noradId: '25544', atMs: EPOCH_MS });
    for (let i = 0; i < DEFAULT_GROUND_TRACK_SAMPLES; i += 17) {
      expect(azimuthsRad[i]).toBeCloseTo(Math.atan2(positions[i * 3 + 1], positions[i * 3]), 5);
    }
  });

  it('reuses caller-owned buffers, allocating nothing on the resample cadence', () => {
    const outPositions = new Float32Array(DEFAULT_GROUND_TRACK_SAMPLES * 3);
    const outAzimuthsRad = new Float32Array(DEFAULT_GROUND_TRACK_SAMPLES);
    const result = sampleGroundTrack({
      satrec,
      record,
      noradId: '25544',
      atMs: EPOCH_MS,
      outPositions,
      outAzimuthsRad,
    });
    expect(result.positions).toBe(outPositions);
    expect(result.azimuthsRad).toBe(outAzimuthsRad);
  });

  it('refuses a positions buffer too small to hold the track', () => {
    expect(() =>
      sampleGroundTrack({
        satrec,
        record,
        noradId: '25544',
        atMs: EPOCH_MS,
        outPositions: new Float32Array(9),
      }),
    ).toThrow(RangeError);
  });

  it('refuses an azimuths buffer too small to hold the track', () => {
    expect(() =>
      sampleGroundTrack({
        satrec,
        record,
        noradId: '25544',
        atMs: EPOCH_MS,
        outAzimuthsRad: new Float32Array(3),
      }),
    ).toThrow(RangeError);
  });

  it('needs at least two samples to be a line', () => {
    expect(() => sampleGroundTrack({ satrec, record, noradId: '25544', atMs: EPOCH_MS, samples: 1 })).toThrow(
      RangeError,
    );
  });

  // All-or-nothing: half a track drawn without complaint looks like a
  // track that really does stop there.
  it('throws rather than returning a partial track when propagation fails', () => {
    const decayed = issLikeRecord({ MEAN_MOTION: 20.5, BSTAR: 0.9 });
    expect(() =>
      sampleGroundTrack({
        satrec: satrecFromOmm(decayed),
        record: decayed,
        noradId: '99999',
        atMs: EPOCH_MS + 400 * 86_400_000,
      }),
    ).toThrow(GroundTrackError);
  });
});
