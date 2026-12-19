import {
  BackSide,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { readColorToken } from '../scene-colors.js';

export interface ProceduralEnvironment {
  readonly texture: Texture;
  dispose(): void;
}

function scaled(color: Color, intensity: number): Color {
  return color.clone().multiplyScalar(intensity);
}

/**
 * Builds an offscreen procedural space-and-earthshine scene and bakes it into a
 * PMREM cube map for physically based spacecraft materials (metallic gold Kapton
 * foil, solar panels, anodized trusses). Zero external files or CDN requests;
 * every colour comes from `tokens.css`.
 */
export function buildOrbitalEnvironmentScene(): { scene: Scene; dispose(): void } {
  const envScene = new Scene();
  const geometries: { dispose(): void }[] = [];
  const materials: { dispose(): void }[] = [];

  const voidColor = readColorToken('--void', '#04070f');
  const sunColor = readColorToken('--text-hi', '#eaf0fa');
  const warmColor = readColorToken('--moon', '#e6dcc6');
  const earthColor = readColorToken('--earth', '#5fb0c8');
  const fillColor = readColorToken('--text-mid', '#a6b2c6');

  // Deep-space dome floor so shadowed metallic faces never read pitch-zero.
  const domeGeo = new SphereGeometry(12, 16, 12);
  const domeMat = new MeshBasicMaterial({ color: scaled(voidColor, 1.4), side: BackSide });
  envScene.add(new Mesh(domeGeo, domeMat));
  geometries.push(domeGeo);
  materials.push(domeMat);

  const panels: ReadonlyArray<{
    readonly pos: readonly [number, number, number];
    readonly size: readonly [number, number];
    readonly color: Color;
  }> = [
    // Primary crisp solar reflection lobe (drives specular glints on gold foil & mirrors)
    { pos: [6, 5, 6], size: [5.5, 5.5], color: scaled(sunColor, 3.2) },
    // Secondary warm metallic fill so curved trusses & dishes read cleanly from side angles
    { pos: [-6, 4, 3], size: [7, 6], color: scaled(warmColor, 1.15) },
    // Cool Earth-albedo hemisphere bounce below the orbital plane
    { pos: [0, -7, 0], size: [14, 14], color: scaled(earthColor, 0.95) },
    // Subtle opposing rim panel so dark-side silhouettes retain edge definition
    { pos: [0, 3, -7], size: [9, 6], color: scaled(fillColor, 0.7) },
  ];

  for (const p of panels) {
    const geo = new PlaneGeometry(p.size[0], p.size[1]);
    const mat = new MeshBasicMaterial({ color: p.color, side: 2 });
    const mesh = new Mesh(geo, mat);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    geometries.push(geo);
    materials.push(mat);
  }

  return {
    scene: envScene,
    dispose() {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}

/**
 * Generates a prefiltered PMREM environment map on the active WebGLRenderer.
 * Returns null if WebGL PMREM generation is unavailable (e.g. headless stub).
 */
export function createOrbitalEnvironment(renderer: WebGLRenderer): ProceduralEnvironment | null {
  let pmrem: PMREMGenerator | null = null;
  let target: WebGLRenderTarget | null = null;
  const built = buildOrbitalEnvironmentScene();
  try {
    pmrem = new PMREMGenerator(renderer);
    target = pmrem.fromScene(built.scene, 0.04);
    pmrem.dispose();
    pmrem = null;
    built.dispose();
    return {
      texture: target.texture,
      dispose() {
        target?.dispose();
        target = null;
      },
    };
  } catch {
    pmrem?.dispose();
    target?.dispose();
    built.dispose();
    return null;
  }
}

/**
 * Generates and binds the procedural environment texture onto `targetScene.environment`,
 * returning a cleanup callback that restores the previous environment and disposes GPU memory.
 */
export function attachOrbitalEnvironment(renderer: WebGLRenderer, targetScene: Scene): () => void {
  const env = createOrbitalEnvironment(renderer);
  if (!env) return () => {};
  const previous = targetScene.environment;
  targetScene.environment = env.texture;
  return () => {
    if (targetScene.environment === env.texture) {
      targetScene.environment = previous;
    }
    env.dispose();
  };
}
