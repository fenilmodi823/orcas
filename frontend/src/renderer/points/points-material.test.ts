import { describe, expect, it } from 'vitest';
import { POINTS_VERTEX_SHADER } from './points-shader-core.js';
import { createPointsMaterial, FLOOR_CORE_BRIGHTNESS, FLOOR_CORE_RADIUS_PX } from './points-material.js';
import { createPickMaterial } from './points-pick-material.js';

describe('the Tier 0 display material', () => {
  it('converts its output to the screen colour space, like every other scene material', () => {
    expect(createPointsMaterial().fragmentShader).toContain('#include <colorspace_fragment>');
  });
  it('passes the core values as uniforms, never literals in the GLSL', () => {
    const m = createPointsMaterial();
    expect(m.uniforms.uFloorCoreBrightness?.value).toBe(FLOOR_CORE_BRIGHTNESS);
    expect(m.uniforms.uFloorCoreRadiusPx?.value).toBe(FLOOR_CORE_RADIUS_PX);
    expect(m.fragmentShader).not.toMatch(/(^|[^\d])0?\.75\b/);
  });
  it('lets the lit core only raise the halo alpha, never lower it', () => {
    expect(createPointsMaterial().fragmentShader).toContain('alpha = max(alpha, lit);');
  });
  it('fades the core brightness with the shared LOD fades', () => {
    expect(POINTS_VERTEX_SHADER).toMatch(/vCoreBrightness = floored \* uFloorCoreBrightness \* fades;/);
  });
  it('keeps the lit core at least FLOOR_CORE_RADIUS_PX device px at any zoom without shader precision mismatch', () => {
    const m = createPointsMaterial();
    expect(m.fragmentShader).toContain('uniform float uDpr;');
    expect(m.fragmentShader).not.toContain('precision mediump float;');
    expect(m.fragmentShader).toContain('precision highp float;');
    expect(m.fragmentShader).toMatch(/max\(uFloorCoreRadiusPx, uFloorCoreRadiusPx \/ uDpr\)/);
  });
  it('never converts the pick pass, whose RGB is an entity id', () => {
    expect(createPickMaterial().fragmentShader).not.toContain('colorspace_fragment');
  });
});
