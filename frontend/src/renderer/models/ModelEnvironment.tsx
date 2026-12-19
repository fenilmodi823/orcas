import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { attachOrbitalEnvironment } from './model-environment.js';

/**
 * Attaches a procedural PMREM space/earthshine reflection map to `scene.environment`
 * so PBR metallic spacecraft models (gold foil, mirrors, solar panels, trusses)
 * catch realistic specular reflections without any external HDRI or CDN fetch.
 * Custom ShaderMaterials (Earth, Moon, planets, stars, Tier 0 points) ignore it.
 */
export function ModelEnvironment(): null {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useEffect(() => attachOrbitalEnvironment(gl, scene), [gl, scene]);

  return null;
}
