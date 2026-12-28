import { Matrix4 } from 'three';
import {
  gmstRad,
  propagate,
  PropagationFailedError,
  temeToJ2000Matrix,
  WGS84_A_KM,
  WGS84_B_KM,
  type OmmRecord,
} from '@orcas/physics';
import type { SatRec } from 'satellite.js';
import { orbitalPeriodSec } from './orbit-path.js';

/**
 * Sampling one object's true rotating-Earth sub-satellite ground track on the
 * lifted WGS84 ellipsoid (brief §I M1.7, spec §4.5).
 *
 * Each sample is propagated in TEME (`km`), rotated into Earth-fixed ECEF
 * (`+X` Greenwich Prime Meridian, `+Y` `90° E`, `+Z` North Pole) using GMST
 * (`rad`) at that sample's UTC instant, and radially projected onto the lifted
 * WGS84 ellipsoid (`WGS84_A_KM + GROUND_TRACK_OFFSET_KM`,
 * `WGS84_B_KM + GROUND_TRACK_OFFSET_KM`). `GroundTracks.tsx` places the
 * rendered lines inside a group rotated every frame by
 * `groundTrackEarthToJ2000Matrix` (`ECEF → J2000`), locking every track
 * rigidly to the rotating Earth mesh so LEO tracks trace true sinusoidal
 * S-curves and geostationary tracks stay stationary over their longitude.
 *
 * `azimuthsRad` holds Earth-fixed longitude `atan2(ye, xe)` (`[-π, π]` rad) so
 * `ground-track-split.ts` breaks the track cleanly at the `±180°` Pacific
 * antimeridian instead of drawing a chord through the globe.
 *
 * ponytail: samples are spaced uniformly in TIME, matching orbit-path.ts's
 * own D-D precedent (`e < 0.01` for every M1.7b consumer, where time and
 * true-anomaly spacing are visually identical). Same upgrade trigger: a
 * high-eccentricity object.
 */

export const DEFAULT_GROUND_TRACK_SAMPLES = 180;
/** Lifts the rendered ground-track line clear of the WGS84 Earth surface (`km`). */
export const GROUND_TRACK_OFFSET_KM = 2;

const _precession = new Matrix4();
const _spin = new Matrix4();

/**
 * Rigid-body transform from Earth-fixed ECEF (`km`: `+X` Greenwich Prime
 * Meridian, `+Y` `90° E`, `+Z` North Pole) to approximate-J2000 (`km`) at UTC
 * instant `at`: `out = T_J2000(at) · R_z(gmstRad(at))`.
 *
 * Uses module-level scratch matrices (zero per-call allocation), matching
 * `earth-orientation.ts`.
 *
 * @param at UTC instant (`Date`, internally ms since Unix epoch).
 * @param out Destination `Matrix4` overwritten in place (`ECEF km → J2000 km`).
 * @returns `out`.
 */
export function groundTrackEarthToJ2000Matrix(at: Date, out: Matrix4): Matrix4 {
  const m = temeToJ2000Matrix(at).m;
  _precession.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
  _spin.makeRotationZ(gmstRad(at));
  return out.multiplyMatrices(_precession, _spin);
}

export class GroundTrackError extends Error {
  constructor(
    readonly noradId: string,
    readonly cause: unknown,
  ) {
    super(`could not sample a ground track for ${noradId}`);
    this.name = 'GroundTrackError';
  }
}

export interface SampleGroundTrackArgs {
  readonly satrec: SatRec;
  readonly record: OmmRecord;
  readonly noradId: string;
  /** Centre of the sampled span (`ms` since the Unix epoch, UTC). */
  readonly atMs: number;
  readonly samples?: number;
  /** Reused across calls to keep this allocation-free on the resample
   * cadence. Must hold `samples * 3` floats (`km`, ECEF). */
  readonly outPositions?: Float32Array;
  /** Must hold `samples` floats (`rad`, Earth-fixed longitude in `[-π, π]`). */
  readonly outAzimuthsRad?: Float32Array;
}

export interface GroundTrackSamples {
  /** Sub-satellite surface points (`km`, Earth-fixed ECEF on lifted WGS84). */
  readonly positions: Float32Array;
  /** Earth-fixed longitude per sample (`rad`, `[-π, π]`). */
  readonly azimuthsRad: Float32Array;
}

/**
 * Sample one full orbital period's sub-satellite track centred on `atMs` (`ms`,
 * UTC) by propagating SGP4 in `TEME` (`km`), rotating each sample by
 * `gmstRad(at)` (`rad`) into Earth-fixed `ECEF` (`km`), and radially
 * projecting onto the lifted WGS84 ellipsoid (`WGS84_A_KM + 2 km`,
 * `WGS84_B_KM + 2 km`). Writes Earth-fixed longitude `atan2(ye, xe)` (`rad`)
 * into `azimuthsRad`.
 *
 * Throws `GroundTrackError` if any sample fails to propagate — all-or-nothing,
 * same reasoning as `sampleOrbitPath`: a track silently missing its far half
 * looks like a real track that simply stops.
 */
export function sampleGroundTrack(args: SampleGroundTrackArgs): GroundTrackSamples {
  const { satrec, record, noradId, atMs } = args;
  const samples = args.samples ?? DEFAULT_GROUND_TRACK_SAMPLES;
  if (samples < 2) throw new RangeError(`a ground track needs at least 2 samples, got ${samples}`);

  const positions = args.outPositions ?? new Float32Array(samples * 3);
  if (positions.length < samples * 3) {
    throw new RangeError(`outPositions holds ${positions.length} floats, need ${samples * 3}`);
  }
  const azimuthsRad = args.outAzimuthsRad ?? new Float32Array(samples);
  if (azimuthsRad.length < samples) {
    throw new RangeError(`outAzimuthsRad holds ${azimuthsRad.length} floats, need ${samples}`);
  }

  const periodMs = orbitalPeriodSec(record) * 1000;
  const startMs = atMs - periodMs / 2;
  const stepMs = periodMs / (samples - 1);
  const aKm = WGS84_A_KM + GROUND_TRACK_OFFSET_KM;
  const bKm = WGS84_B_KM + GROUND_TRACK_OFFSET_KM;
  const invASq = 1 / (aKm * aKm);
  const invBSq = 1 / (bKm * bKm);

  for (let i = 0; i < samples; i++) {
    const at = new Date(startMs + i * stepMs);
    try {
      const p = propagate(satrec, at, noradId).positionEciKm;
      const theta = gmstRad(at);
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const xe = p.x * cosT + p.y * sinT;
      const ye = -p.x * sinT + p.y * cosT;
      const ze = p.z;
      const scale = 1 / Math.sqrt((xe * xe + ye * ye) * invASq + ze * ze * invBSq);
      positions[i * 3] = xe * scale;
      positions[i * 3 + 1] = ye * scale;
      positions[i * 3 + 2] = ze * scale;
      azimuthsRad[i] = Math.atan2(ye, xe);
    } catch (error) {
      if (error instanceof PropagationFailedError) throw new GroundTrackError(noradId, error);
      throw error;
    }
  }

  return { positions, azimuthsRad };
}
