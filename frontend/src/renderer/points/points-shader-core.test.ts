import { describe, expect, it } from 'vitest';
import { POINTS_VERTEX_SHADER, PICK_LAYER } from './points-shader-core.js';

describe('POINTS_VERTEX_SHADER', () => {
  it('declares and writes vEntityId, so the pick fragment shader can read it', () => {
    expect(POINTS_VERTEX_SHADER).toContain('varying float vEntityId;');
    expect(POINTS_VERTEX_SHADER).toContain('vEntityId = aEntityId;');
  });

  it('is a single non-empty string (sanity check against an empty extraction mistake)', () => {
    expect(typeof POINTS_VERTEX_SHADER).toBe('string');
    expect(POINTS_VERTEX_SHADER.length).toBeGreaterThan(100);
  });
});

describe('PICK_LAYER', () => {
  it('is a layer index other than the default layer 0', () => {
    expect(PICK_LAYER).toBeGreaterThan(0);
  });
});

describe('Tier 0 orbit-class colour at rest (P4.D23/24)', () => {
  it('declares the orbit-class colour lookup and the selection accent', () => {
    expect(POINTS_VERTEX_SHADER).toContain('uniform vec3 uOrbitClassColors[5];');
    expect(POINTS_VERTEX_SHADER).toContain('uniform vec3 uSelectedColor;');
  });

  it('declares and writes vTint, so the display fragment shader can read it', () => {
    expect(POINTS_VERTEX_SHADER).toContain('varying vec3 vTint;');
    expect(POINTS_VERTEX_SHADER).toContain('vTint = mix(uOrbitClassColors[int(aOrbitClass)], uSelectedColor, isSelected);');
  });
});

describe('Tier 0 cross-fade', () => {
  it('declares the band uniforms', () => {
    expect(POINTS_VERTEX_SHADER).toContain('uniform float uLodLoPx;');
    expect(POINTS_VERTEX_SHADER).toContain('uniform float uLodHiPx;');
  });

  it('fades brightness out across the band using truePx', () => {
    expect(POINTS_VERTEX_SHADER).toContain('1.0 - smoothstep(uLodLoPx, uLodHiPx, truePx)');
  });

  // Brief §F.7: the constants must reach the shader as uniforms. A literal
  // 3.0 or 6.0 in the GLSL is exactly the drift this milestone prevents.
  it('never hard-codes the band values into the shader source', () => {
    expect(POINTS_VERTEX_SHADER).not.toContain('smoothstep(3.0');
    expect(POINTS_VERTEX_SHADER).not.toContain('smoothstep(6.0');
  });
});

describe('the floored core (Stage B §5.9)', () => {
  it('declares the core uniforms and varyings', () => {
    expect(POINTS_VERTEX_SHADER).toContain('uniform float uFloorCoreBrightness;');
    expect(POINTS_VERTEX_SHADER).toContain('varying float vDrawPx;');
    expect(POINTS_VERTEX_SHADER).toContain('varying float vCoreBrightness;');
  });
  it('lights the core only for floored dots', () => {
    expect(POINTS_VERTEX_SHADER).toContain('float floored = 1.0 - step(uMinPointPx, truePx);');
  });

  it('declares uModelVolumes to cross-fade Tier 0 halos behind ready 3D models', () => {
    expect(POINTS_VERTEX_SHADER).toContain('uniform vec4 uModelVolumes[3];');
    expect(POINTS_VERTEX_SHADER).toContain('length(position - uModelVolumes[m].xyz) <= r');
  });
});
