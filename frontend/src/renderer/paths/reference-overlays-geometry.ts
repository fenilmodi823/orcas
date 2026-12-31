import { OBLIQUITY_J2000_RAD } from '@orcas/physics';

export const AU_KM = 149_597_870.7;

const TWO_PI = Math.PI * 2;
const SPOKE_COUNT = 12;
const EQ_RING_RADII_KM = [10_000, 25_000, 42_164, 60_000] as const;
const EQ_SEGMENTS = 96;
const ECLIPTIC_RING_RADII_AU = [1.0, 1.524, 5.204, 9.582, 30.07] as const;
const ECLIPTIC_SEGMENTS = 128;
const SHELL_SEGMENTS = 96;

function writeCircleInto(
  out: Float32Array,
  offset: number,
  radiusKm: number,
  segments: number,
  tiltXRad: number,
): number {
  const cosT = tiltXRad === 0 ? 1 : Math.cos(tiltXRad);
  const sinT = tiltXRad === 0 ? 0 : Math.sin(tiltXRad);
  let c = offset;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * TWO_PI;
    const a1 = (((i + 1) % segments) / segments) * TWO_PI;
    const y0 = radiusKm * Math.sin(a0);
    const y1 = radiusKm * Math.sin(a1);
    out[c++] = radiusKm * Math.cos(a0);
    out[c++] = y0 * cosT;
    out[c++] = sinT === 0 ? 0 : y0 * sinT;
    out[c++] = radiusKm * Math.cos(a1);
    out[c++] = y1 * cosT;
    out[c++] = sinT === 0 ? 0 : y1 * sinT;
  }
  return c;
}

function writeSpokesInto(
  out: Float32Array,
  offset: number,
  innerKm: number,
  outerKm: number,
  tiltXRad: number,
): number {
  const cosT = tiltXRad === 0 ? 1 : Math.cos(tiltXRad);
  const sinT = tiltXRad === 0 ? 0 : Math.sin(tiltXRad);
  let c = offset;
  for (let k = 0; k < SPOKE_COUNT; k++) {
    const a = (k / SPOKE_COUNT) * TWO_PI;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const y0 = innerKm * sinA;
    const y1 = outerKm * sinA;
    out[c++] = innerKm * cosA;
    out[c++] = y0 * cosT;
    out[c++] = sinT === 0 ? 0 : y0 * sinT;
    out[c++] = outerKm * cosA;
    out[c++] = y1 * cosT;
    out[c++] = sinT === 0 ? 0 : y1 * sinT;
  }
  return c;
}

/** Line-segment pairs `[x0,y0,z0, x1,y1,z1]` for an XY circle rotated about `+X` by `+tiltXRad`. */
export function buildCircleSegments(radiusKm: number, segments = 128, tiltXRad = 0): Float32Array {
  const out = new Float32Array(segments * 6);
  writeCircleInto(out, 0, radiusKm, segments, tiltXRad);
  return out;
}

/** Concentric J2000 equatorial rings + 12 right-ascension spokes every 30°. */
export function buildEquatorialGridSegments(): Float32Array {
  const out = new Float32Array((EQ_RING_RADII_KM.length * EQ_SEGMENTS + SPOKE_COUNT) * 6);
  let c = 0;
  for (const r of EQ_RING_RADII_KM) c = writeCircleInto(out, c, r, EQ_SEGMENTS, 0);
  writeSpokesInto(out, c, 7_000, 60_000, 0);
  return out;
}

/** Concentric heliocentric ecliptic AU rings + 12 longitude spokes tilted by J2000 obliquity. */
export function buildEclipticGridSegments(): Float32Array {
  const out = new Float32Array((ECLIPTIC_RING_RADII_AU.length * ECLIPTIC_SEGMENTS + SPOKE_COUNT) * 6);
  let c = 0;
  for (const au of ECLIPTIC_RING_RADII_AU) c = writeCircleInto(out, c, au * AU_KM, ECLIPTIC_SEGMENTS, OBLIQUITY_J2000_RAD);
  writeSpokesInto(out, c, 0.39 * AU_KM, 30.07 * AU_KM, OBLIQUITY_J2000_RAD);
  return out;
}

/** Equatorial ring + 2 orthogonal polar meridian rings (90° apart) at `radiusKm`. */
export function buildAltitudeShellSegments(radiusKm: number): Float32Array {
  const out = new Float32Array(3 * SHELL_SEGMENTS * 6);
  let c = writeCircleInto(out, 0, radiusKm, SHELL_SEGMENTS, 0);
  c = writeCircleInto(out, c, radiusKm, SHELL_SEGMENTS, Math.PI / 2);
  for (let i = 0; i < SHELL_SEGMENTS; i++) {
    const a0 = (i / SHELL_SEGMENTS) * TWO_PI;
    const a1 = (((i + 1) % SHELL_SEGMENTS) / SHELL_SEGMENTS) * TWO_PI;
    out[c++] = 0;
    out[c++] = radiusKm * Math.cos(a0);
    out[c++] = radiusKm * Math.sin(a0);
    out[c++] = 0;
    out[c++] = radiusKm * Math.cos(a1);
    out[c++] = radiusKm * Math.sin(a1);
  }
  return out;
}
