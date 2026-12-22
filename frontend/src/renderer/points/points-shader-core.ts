/** Objects on this THREE.Layers bit are rendered by the pick pass;
 * objects that stay off it — Earth's plain sphereGeometry, which has
 * none of the custom attributes this vertex shader reads — are
 * excluded. `scene.overrideMaterial` applies scene-wide, and the pick
 * material only declares the point geometry's custom attributes
 * (aEntityId etc.), so rendering Earth through it would be a real
 * attribute-mismatch bug, not a hypothetical one. */
export const PICK_LAYER = 1;

/**
 * The Tier 0 vertex shader (brief §B.3, §F.5, §I) — shared, byte-
 * identical, between the display material (TierZeroPoints.tsx) and the
 * pick material (points-pick-material.ts). The brief's own warning: "If
 * they drift, you get objects you can see but cannot click... the worst
 * possible bug because it is intermittent." This is the ONE place this
 * source exists — never copy it.
 */
export const POINTS_VERTEX_SHADER = /* glsl */ `
attribute float aEntityId;
attribute float aOrbitClass;
attribute float aRadius;
attribute float aFlags;
attribute float aStale;
attribute vec2 aCoverageHours;

uniform float uPixelsPerRadian;
uniform float uMinPointPx;
uniform float uDpr;
uniform float uBaseBrightness;
uniform float uFloorBrightness;
uniform float uFloorCoreBrightness;
uniform float uDimFactor;
uniform float uLayerFade; // S4: 0 once the camera is so far out the shell is one pixel
uniform float uLodLoPx;
uniform float uLodHiPx;
uniform float uFocusActive;
uniform float uSelectedEntityId;
uniform float uCoverageHours;
uniform float uHideExtrapolated;
uniform vec3 uCamPos;
uniform vec3 uEarthRadii;
// Ready 3D model volumes (xyz = world position km, w = radius km, 0 = unused)
// so Tier 0 point halos fade out once a loaded 3D model covers the object and
// any co-located docked entries inside its radius.
uniform vec4 uModelVolumes[3];
// P4.D23/24: every object renders in its orbit-class colour at rest,
// indexed by the OrbitClass enum (LEO=0, MEO=1, GEO=2, HEO=3, Unknown=4).
// Selection still overrides to uSelectedColor — orbit-class colour is never
// the interactive accent.
uniform vec3 uOrbitClassColors[5];
uniform vec3 uSelectedColor;

varying float vBrightness;
varying float vEntityId;
varying vec3 vTint;
varying float vDrawPx;
varying float vCoreBrightness;

void main() {
  vEntityId = aEntityId;

  if (aFlags < 0.5) {
    // Filtered-out objects are moved off clip space in the shader, not
    // culled on the CPU (brief §B.3).
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vBrightness = 0.0;
    vTint = vec3(0.0);
    vDrawPx = 1.0;
    vCoreBrightness = 0.0;
    return;
  }

  float isSelected = step(abs(aEntityId - uSelectedEntityId), 0.5);
  if (uHideExtrapolated > 0.5 && isSelected < 0.5 && (uCoverageHours < aCoverageHours.x || uCoverageHours > aCoverageHours.y)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vBrightness = 0.0;
    vTint = vec3(0.0);
    vDrawPx = 1.0;
    vCoreBrightness = 0.0;
    return;
  }

  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float dist = max(length(mvPosition.xyz), 1e-6);

  // Earth occlusion (brief §F.5): segment from camera to this object versus
  // the Earth ellipsoid, in ellipsoid-normalised space so one sphere test
  // is exact. Analytic, per-vertex, zero CPU cost. Fully hidden behind the
  // Earth, no residual ghost (B.14 — NASA Eyes draws nothing a body hides).
  vec3 c = uCamPos / uEarthRadii;
  vec3 p = position / uEarthRadii;
  vec3 d = p - c;
  float t = clamp(dot(-c, d) / dot(d, d), 0.0, 1.0);
  float closest = length(c + t * d);
  float occlusionFade = smoothstep(0.995, 1.02, closest);

  // 1. apparent size, with a floor that does NOT flatten brightness.
  float truePx = aRadius * uPixelsPerRadian / dist;
  float drawPx = max(truePx, uMinPointPx);
  gl_PointSize = drawPx * uDpr;
  vDrawPx = drawPx;

  // Every fade both the body and the floored core share: occlusion, stale
  // (brief §I, 40%), focus dim, the layer fade and the Tier 0 / Tier 1
  // cross-fade (brief §B.6, the band from lod-band.ts as uniforms, §F.7).
  float fades = occlusionFade
    * mix(1.0, 0.4, aStale)
    * mix(1.0, mix(uDimFactor, 1.0, isSelected), uFocusActive)
    * uLayerFade
    * (1.0 - smoothstep(uLodLoPx, uLodHiPx, truePx));

  for (int m = 0; m < 3; m++) {
    float r = uModelVolumes[m].w;
    if (r > 0.0 && length(position - uModelVolumes[m].xyz) <= r) {
      float modelPx = r * uPixelsPerRadian / dist;
      fades *= (1.0 - smoothstep(uLodLoPx, uLodHiPx, modelPx));
    }
  }

  // 2. compensate: an object drawn larger than reality is dimmed by the
  //    area ratio, so distant debris stays visible but recedes.
  float brightness = uBaseBrightness * min(1.0, (truePx * truePx) / (drawPx * drawPx));
  brightness = max(brightness, uFloorBrightness);
  vBrightness = brightness * fades;

  // Stage B §5.9: a floored dot's central 1.5 px is lit at least this much,
  // so one pixel centre always shows it whatever the sub-pixel position.
  float floored = 1.0 - step(uMinPointPx, truePx);
  vCoreBrightness = floored * uFloorCoreBrightness * fades;

  // Orbit-class colour at rest, overridden to the selection accent — the same
  // isSelected already computed above, no second comparison.
  vTint = mix(uOrbitClassColors[int(aOrbitClass)], uSelectedColor, isSelected);
  gl_Position = projectionMatrix * mvPosition;
}
`;
