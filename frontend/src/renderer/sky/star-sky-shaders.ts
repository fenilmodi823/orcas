/**
 * GLSL shaders for the Gaia DR3 background star sky.
 *
 * The vertex shader strips translation from the view matrix and pins `z = w`,
 * keeping every star at infinity across the full camera distance range.
 */
export const STAR_SKY_VERTEX_SHADER = /* glsl */ `
  attribute float aBrightness;   // 0 faintest .. 1 brightest, from the real magnitude
  attribute float aColourIndex;  // real bp_rp; < -900 marks "archive had none"

  uniform float uPixelRatio;
  // Kept as a uniform, fixed at 1 today: when the perf work of M1.8 tiers
  // the sky by device, this is the knob it turns.
  uniform float uSizeScale;

  varying float vBrightness;
  varying float vColourIndex;

  void main() {
    vBrightness = aBrightness;
    vColourIndex = aColourIndex;

    // mat3 drops the translation: the sky does not move when the camera
    // does, only when it turns. xyww pins z/w to 1 — the far plane.
    vec4 clip = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    gl_Position = clip.xyww;

    gl_PointSize = uSizeScale * uPixelRatio * mix(0.9, 3.4, pow(aBrightness, 1.5));
  }
`;

/**
 * Colour from the real BP-RP index. The ramp is an approximation of how
 * stellar colour indices look to the eye — bluish-white through white and
 * yellow to orange — not a calibrated spectral rendering. The index driving
 * it is Gaia's own measurement.
 */
export const STAR_SKY_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  varying float vBrightness;
  varying float vColourIndex;

  const vec3 BLUE_WHITE = vec3(0.74, 0.82, 1.00);
  const vec3 WHITE      = vec3(1.00, 0.99, 0.96);
  const vec3 AMBER      = vec3(1.00, 0.84, 0.65);
  const vec3 NEUTRAL    = vec3(0.90, 0.92, 0.95);

  void main() {
    // Round the sprite; a square star reads as a rendering artefact.
    vec2 d = gl_PointCoord - vec2(0.5);
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;

    vec3 tint;
    if (vColourIndex < -900.0) {
      tint = NEUTRAL; // no bp_rp in the archive for this source
    } else {
      float t = clamp(vColourIndex, -0.4, 3.0);
      tint = t < 0.8
        ? mix(BLUE_WHITE, WHITE, smoothstep(-0.4, 0.8, t))
        : mix(WHITE, AMBER, smoothstep(0.8, 3.0, t));
    }

    // Soft edge, and fainter stars sit further back in the mix.
    float falloff = 1.0 - smoothstep(0.06, 0.25, r2);
    float alpha = falloff * mix(0.22, 1.0, pow(vBrightness, 1.1));
    gl_FragColor = vec4(tint, alpha);
  }
`;
