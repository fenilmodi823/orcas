import type { BufferGeometry } from 'three';
import {
  buildCompactOrbiterGeometry,
  buildLucyFanGeometry,
  buildOrionEsmGeometry,
  buildSolarCruiserGeometry,
} from './spacecraft-proxy-shapes.js';

/** Representative probe radius in km (8 m -> 16 m tip-to-tip span). */
export const SPACECRAFT_PROXY_SCALE_KM = 0.008;

/** Procedural 3D silhouette classes for unmodelled Horizons deep-space missions. */
export type DeepSpaceProxyClass =
  | 'solar-cruiser'
  | 'lucy-fan'
  | 'orion-esm'
  | 'compact-orbiter';

const SPACECRAFT_CLASS_MAP: Readonly<Record<string, DeepSpaceProxyClass>> = {
  'europa-clipper': 'solar-cruiser',
  juice: 'solar-cruiser',
  psyche: 'solar-cruiser',
  bepicolombo: 'solar-cruiser',
  lucy: 'lucy-fan',
  'artemis-1': 'orion-esm',
  'artemis-2': 'orion-esm',
  'new-horizons': 'compact-orbiter',
  'chandrayaan-2': 'compact-orbiter',
  mangalyaan: 'compact-orbiter',
};

/**
 * Map a Horizons spacecraft identifier to its mission-representative
 * procedural 3D silhouette class (defaulting to `'compact-orbiter'`).
 */
export function classifyDeepSpaceProxy(spacecraftId: string): DeepSpaceProxyClass {
  return SPACECRAFT_CLASS_MAP[spacecraftId] ?? 'compact-orbiter';
}

/**
 * Build a low-poly, non-indexed, unit-sphere-normalized procedural 3D
 * silhouette for the given mission class (`+Z` = Earth-pointing high-gain
 * dish or Orion nose). Caller owns and must `.dispose()`.
 */
export function createDeepSpaceProxyGeometry(cls: DeepSpaceProxyClass): BufferGeometry {
  switch (cls) {
    case 'solar-cruiser':
      return buildSolarCruiserGeometry();
    case 'lucy-fan':
      return buildLucyFanGeometry();
    case 'orion-esm':
      return buildOrionEsmGeometry();
    case 'compact-orbiter':
      return buildCompactOrbiterGeometry();
  }
}

/**
 * Backwards-compatible alias building the `'compact-orbiter'` procedural 3D
 * deep-space probe silhouette. Caller owns and must `.dispose()`.
 */
export function createDeepSpaceProbeGeometry(): BufferGeometry {
  return createDeepSpaceProxyGeometry('compact-orbiter');
}
