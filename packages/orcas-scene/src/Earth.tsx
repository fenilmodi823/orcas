import { useMemo } from 'react';
import { readSceneToken } from './scene-tokens.js';

/**
 * Placeholder Earth mesh. Scene units, not km — the real ScaleManager /
 * log-depth-buffer scale strategy is Phase 4 work (Architecture.md
 * "Scale strategy"). This proves R3F wiring end to end, nothing more.
 */
export function Earth() {
  const { color, emissive } = useMemo(
    () => ({
      color: readSceneToken('--deep'),
      emissive: readSceneToken('--orca-cyan'),
    }),
    [],
  );

  return (
    <mesh>
      <sphereGeometry args={[1, 64, 64]} />
      <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={0.05} roughness={0.85} />
    </mesh>
  );
}
