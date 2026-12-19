import { Color, Mesh, Texture, type Material, type MeshStandardMaterial, type Object3D } from 'three';

/** Fallback fade duration matching `--motion-label-in: 250ms` in styles/tokens.css. */
export const MODEL_FADE_MS = 250;

/**
 * Matches Tier1Objects.tsx's shadow-side legibility floor: a subtle `--text-mid`
 * self-tint so an orbiter in Earth's shadow stays readable as a silhouette rather
 * than vanishing pitch black against space. Legibility choice, not earthshine.
 */
export const MODEL_EMISSIVE_INTENSITY = 0.12;

const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
] as const;

export interface PreparedMaterial {
  readonly material: Material;
  readonly baseColor: Color | null;
  readonly baseOpacity: number;
  readonly baseTransparent: boolean;
  readonly baseEnvMapIntensity: number;
}

export interface PreparedModel {
  readonly root: Object3D;
  readonly source: Object3D;
  readonly file: string;
  readonly materials: readonly PreparedMaterial[];
}

const activeFileCounts = new Map<string, number>();

export function resetActiveModelFilesForTest(): void {
  activeFileCounts.clear();
}

export function activeModelFileCountForTest(file: string): number {
  return activeFileCounts.get(file) ?? 0;
}

export function readDurationMs(name: string, fallbackMs: number): number {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return fallbackMs;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const match = /^([\d.]+)\s*(ms|s)$/.exec(raw);
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return fallbackMs;
  return match[2] === 's' ? value * 1000 : value;
}

function isStandardLike(mat: Material): mat is MeshStandardMaterial {
  return 'emissive' in mat && 'emissiveIntensity' in mat;
}

function hasColor(mat: Material): mat is Material & { color: Color } {
  return 'color' in mat && (mat as { color?: unknown }).color instanceof Color;
}

function cloneMaterial(mat: Material, emissiveFloor: Color, startOpaque: boolean): PreparedMaterial {
  const cloned = mat.clone();
  const baseOpacity = cloned.opacity;
  const baseTransparent = cloned.transparent;
  const baseColor = hasColor(cloned) ? cloned.color.clone() : null;
  let baseEnvMapIntensity = 1;

  if (isStandardLike(cloned)) {
    baseEnvMapIntensity = Number.isFinite(cloned.envMapIntensity) ? cloned.envMapIntensity : 1;
    // Only apply the silhouette legibility tint to materials that have no emissive of their own.
    const ownSum = cloned.emissive.r + cloned.emissive.g + cloned.emissive.b;
    if (ownSum < 1e-4 && !cloned.emissiveMap) {
      cloned.emissive.copy(emissiveFloor);
      cloned.emissiveIntensity = MODEL_EMISSIVE_INTENSITY;
    }
  }

  if (startOpaque) {
    cloned.opacity = baseOpacity;
    cloned.transparent = baseTransparent;
  } else {
    cloned.opacity = 0;
    cloned.transparent = true;
  }

  return { material: cloned, baseColor, baseOpacity, baseTransparent, baseEnvMapIntensity };
}

/**
 * Clone a loaded GLTF scene for one mounted instance.
 * Geometries are shared read-only with the source scene (no VRAM duplication);
 * materials are cloned so fade-in and eclipse shading are isolated per instance.
 */
export function prepareModelClone(
  source: Object3D,
  file: string,
  scaleKm: number,
  emissiveFloor: Color,
  startOpaque: boolean,
): PreparedModel {
  const root = source.clone(true);
  root.scale.setScalar(scaleKm);
  const materials: PreparedMaterial[] = [];

  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (Array.isArray(node.material)) {
      node.material = node.material.map((m) => {
        const entry = cloneMaterial(m, emissiveFloor, startOpaque);
        materials.push(entry);
        return entry.material;
      });
    } else if (node.material) {
      const entry = cloneMaterial(node.material, emissiveFloor, startOpaque);
      materials.push(entry);
      node.material = entry.material;
    }
  });

  return { root, source, file, materials };
}

export function applyModelFade(materials: readonly PreparedMaterial[], alpha: number): void {
  const clamped = Math.max(0, Math.min(1, alpha));
  const done = clamped >= 1;
  for (const entry of materials) {
    entry.material.opacity = entry.baseOpacity * clamped;
    const nextTransparent = done ? entry.baseTransparent : true;
    if (entry.material.transparent !== nextTransparent) {
      entry.material.transparent = nextTransparent;
      entry.material.needsUpdate = true;
    }
  }
}

export function applyModelEclipse(materials: readonly PreparedMaterial[], shade: number): void {
  for (const entry of materials) {
    if (entry.baseColor && hasColor(entry.material)) {
      entry.material.color.copy(entry.baseColor).multiplyScalar(shade);
    }
    if (isStandardLike(entry.material)) {
      entry.material.envMapIntensity = entry.baseEnvMapIntensity * shade;
    }
  }
}

export function retainModelFile(file: string): void {
  activeFileCounts.set(file, (activeFileCounts.get(file) ?? 0) + 1);
}

function collectMaterialTextures(mat: Material, out: Set<Texture>): void {
  const record = mat as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const val = record[key];
    if (val instanceof Texture) out.add(val);
  }
}

/**
 * Dispose cloned materials immediately. Decrements the file refcount synchronously,
 * then defers source geometry/material/texture disposal and loader cache eviction
 * to a microtask so React StrictMode double-mounts and direct sibling swaps
 * (e.g. voyager-1 -> voyager-2 sharing voyager.glb) within the same commit flush
 * re-retain the file before its shared GPU buffers are freed.
 */
export function releasePreparedModel(prepared: PreparedModel, clearCache: (file: string) => void): void {
  for (const entry of prepared.materials) entry.material.dispose();

  const remaining = Math.max(0, (activeFileCounts.get(prepared.file) ?? 1) - 1);
  if (remaining > 0) {
    activeFileCounts.set(prepared.file, remaining);
    return;
  }
  activeFileCounts.delete(prepared.file);

  const { file, source } = prepared;
  queueMicrotask(() => {
    if ((activeFileCounts.get(file) ?? 0) > 0) return;

    const textures = new Set<Texture>();
    const geometries = new Set<{ dispose: () => void }>();
    const sourceMaterials = new Set<Material>();

    source.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      if (node.geometry) geometries.add(node.geometry);
      const list = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
      for (const mat of list) {
        sourceMaterials.add(mat);
        collectMaterialTextures(mat, textures);
      }
    });

    for (const tex of textures) tex.dispose();
    for (const mat of sourceMaterials) mat.dispose();
    for (const geo of geometries) geo.dispose();
    clearCache(file);
  });
}
