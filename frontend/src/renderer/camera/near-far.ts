import { AU_KM, WGS84_A_KM } from '@orcas/physics';

const R_GEO_KM = 42164;
const NEAR_FLOOR_KM = 0.001; // 1 m
const FAR_MULT = 2.2;
/** The farthest thing drawn from the Earth: Voyager 1 at its export end, 267.8 AU (measured 2026-11-06), rounded
 * up to 300 AU. Covers the Moon (M1.11), the Sun, every planet and orbit line, and every spacecraft (S6c1). */
const SOLAR_SYSTEM_REACH_KM = 300 * AU_KM;

/**
 * Per-frame near/far for a SINGLE render pass — the reduction of brief §C.7.
 *
 * §C.7 has three variants: reversed-Z single-pass, a 3-band multi-camera
 * fallback, and a per-frame MID-band formula whose near term is
 * `max(nearFloor, (dCam − R_earth)·0.5)`. That MID-band term assumes the
 * focused object is drawn in a SEPARATE NEAR band; without the band split
 * it would clip a satellite the camera is 0.45 km from. M1.6 is single
 * pass, so the near plane is driven purely by the nearest thing actually
 * being rendered. The full banded / reversed-Z pipeline is deferred with
 * the rest of §C.7 — at /points scale the only depth-adjacent pair is
 * Earth (far) vs. points / the focused object (near), which never z-fight.
 *
 *   near = max(1 m, 0.5 · nearest rendered surface)
 *   far  = max((camDist + R_earth, R_GEO) · 2.2,  camDist + 300 AU)
 *
 * The Solar System term (S4; the Moon's in M1.11) makes far vastly larger,
 * which costs almost nothing: depth precision is set by near, and the Canvas
 * uses a reversed float depth buffer where the hardware supports it (P7.D2).
 * Planets nearer than the Earth pull near in (`solar/near-clamp.ts`).
 *
 * Recompute every frame AFTER the camera is final and BEFORE anything is
 * uploaded. Never recompute it after picking — a mismatch between the pick
 * pass's projection and the render pass's projection produces off-by-a-few-
 * pixels hover errors that are maddening to track down (brief §C.7).
 */
export function computeNearFarKm(
  nearestRenderedSurfaceKm: number,
  camDistToEarthCentreKm: number,
  nearFloorKm = NEAR_FLOOR_KM,
): { nearKm: number; farKm: number } {
  const nearKm = Math.max(nearFloorKm, 0.5 * nearestRenderedSurfaceKm);
  const farKm = Math.max(
    Math.max(camDistToEarthCentreKm + WGS84_A_KM, R_GEO_KM) * FAR_MULT,
    camDistToEarthCentreKm + SOLAR_SYSTEM_REACH_KM,
  );
  return { nearKm, farKm };
}
