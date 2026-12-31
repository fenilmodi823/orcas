import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSurfaceMaterial, selectEarthTextureUrls } from './earth-materials.js';

const PUBLIC_DIR = resolve(process.cwd(), 'public');

function assetPath(url: string): string {
  return resolve(PUBLIC_DIR, url.replace(/^\//, ''));
}

describe('selectEarthTextureUrls', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('returns 4K/3.6K/2K WebP maps for desktop (non-coarse pointer)', () => {
    const urls = selectEarthTextureUrls(false);
    expect(urls).toEqual({
      dayPreview: '/textures/earth-day-512.webp',
      day: '/textures/earth-day-4096.webp',
      night: '/textures/earth-night-3600.webp',
      clouds: '/textures/earth-clouds-2048.webp',
      moon: '/textures/moon-2048.webp',
    });
    for (const url of Object.values(urls)) {
      expect(existsSync(assetPath(url)), `missing texture on disk: ${url}`).toBe(true);
    }
  });

  it('returns 2K/1K WebP maps for mobile (coarse pointer)', () => {
    const urls = selectEarthTextureUrls(true);
    expect(urls).toEqual({
      dayPreview: '/textures/earth-day-512.webp',
      day: '/textures/earth-day-2048.webp',
      night: '/textures/earth-night-2048.webp',
      clouds: '/textures/earth-clouds-1024.webp',
      moon: '/textures/moon-1024.webp',
    });
    for (const url of Object.values(urls)) {
      expect(existsSync(assetPath(url)), `missing texture on disk: ${url}`).toBe(true);
    }
  });

  it('reads (pointer: coarse) from window.matchMedia when omitted', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(pointer: coarse)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    expect(selectEarthTextureUrls().day).toBe('/textures/earth-day-2048.webp');

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    expect(selectEarthTextureUrls().day).toBe('/textures/earth-day-4096.webp');
  });
});

describe('createSurfaceMaterial', () => {
  it('exposes uCamPos, uSunKm, uMoonKm uniforms and ocean glint, cloud shadow, and eclipse shader logic', () => {
    const material = createSurfaceMaterial();
    expect(material.uniforms.uCamPos?.value).toBeInstanceOf(Vector3);
    expect(material.uniforms.uSunKm?.value).toBeInstanceOf(Vector3);
    expect(material.uniforms.uMoonKm?.value).toBeInstanceOf(Vector3);
    expect(material.fragmentShader).toContain('solarEclipseFactor');
    expect(material.fragmentShader).toContain('oceanSpec');
    expect(material.fragmentShader).toContain('cloudShadow');
    expect(material.fragmentShader).toContain('cross(n, east)');
    expect(material.fragmentShader).toContain('fract(vUv.x + dot(uSunDir, east)');
    material.dispose();
  });
});
