import { useEffect, useMemo, useRef, type MutableRefObject, type ReactElement } from 'react';
import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments } from 'three';
import { useFrame } from '@react-three/fiber';
import { sunPositionJ2000Km, WGS84_A_KM } from '@orcas/physics';
import type { FrameState } from '../../simulation/frame-state.js';
import { useOverlayStore } from '../../state/overlay-store.js';
import { readColorToken } from '../scene-colors.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';
import { buildAltitudeShellSegments, buildEclipticGridSegments, buildEquatorialGridSegments } from './reference-overlays-geometry.js';

interface Props {
  readonly frameStateRef: MutableRefObject<FrameState>;
}

interface OverlayRig {
  readonly eqLine: LineSegments;
  readonly eqMat: LineBasicMaterial;
  readonly shellsGroup: Group;
  readonly shellLines: readonly LineSegments[];
  readonly shellMaterials: readonly LineBasicMaterial[];
  readonly eclipticOrigin: Group;
  readonly eclipticLine: LineSegments;
  readonly eclipticMat: LineBasicMaterial;
}

const GRID_OPACITY = 0.22;
const SHELL_OPACITY = 0.26;
const EARTH_OVERLAY_RADIUS_KM = SATELLITE_LAYER_RADIUS_KM * 2.5;
const SOLAR_FADE_START_KM = 200_000;
const SOLAR_FADE_SPAN_KM = 800_000;

const ALTITUDE_SHELLS = [
  { radiusKm: WGS84_A_KM + 2_000, token: '--leo', fallback: '#4d9fff' },
  { radiusKm: WGS84_A_KM + 20_200, token: '--meo', fallback: '#3dd68c' },
  { radiusKm: 42_164, token: '--geo', fallback: '#ffb020' },
] as const;

function makeSegmentLines(positions: Float32Array, token: string, fallback: string, opacity: number) {
  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(positions, 3));
  const material = new LineBasicMaterial({ color: readColorToken(token, fallback), transparent: true, opacity, depthWrite: false });
  const line = new LineSegments(geom, material);
  line.frustumCulled = false;
  return { line, material };
}

/**
 * Toggleable 3D reference overlays: J2000 equatorial grid, LEO/MEO/GEO altitude
 * shells, and heliocentric ecliptic AU rings. Geometries are built once and
 * disposed on unmount; zero per-frame allocations inside `useFrame`.
 */
export function ReferenceOverlays3D({ frameStateRef }: Props): ReactElement {
  const rigRef = useRef<OverlayRig | null>(null);
  const scratchDateRef = useRef<Date>(new Date(0));
  const sunCacheRef = useRef({ epochMs: Number.NaN, x: 0, y: 0, z: 0 });

  const rig = useMemo<OverlayRig>(() => {
    const eq = makeSegmentLines(buildEquatorialGridSegments(), '--text-lo', '#6e7b8d', GRID_OPACITY);
    eq.line.visible = false;

    const shellsGroup = new Group();
    shellsGroup.visible = false;
    const shellLines: LineSegments[] = [];
    const shellMaterials: LineBasicMaterial[] = [];
    for (const spec of ALTITUDE_SHELLS) {
      const shell = makeSegmentLines(buildAltitudeShellSegments(spec.radiusKm), spec.token, spec.fallback, SHELL_OPACITY);
      shellsGroup.add(shell.line);
      shellLines.push(shell.line);
      shellMaterials.push(shell.material);
    }

    const eclipticOrigin = new Group();
    eclipticOrigin.visible = false;
    const ecliptic = makeSegmentLines(buildEclipticGridSegments(), '--text-lo', '#6e7b8d', GRID_OPACITY);
    eclipticOrigin.add(ecliptic.line);

    return {
      eqLine: eq.line, eqMat: eq.material, shellsGroup, shellLines, shellMaterials,
      eclipticOrigin, eclipticLine: ecliptic.line, eclipticMat: ecliptic.material,
    };
  }, []);

  useEffect(() => {
    rigRef.current = rig;
    return () => {
      rigRef.current = null;
      rig.eqLine.geometry.dispose();
      rig.eqMat.dispose();
      for (let i = 0; i < rig.shellLines.length; i++) {
        rig.shellLines[i]!.geometry.dispose();
        rig.shellMaterials[i]!.dispose();
      }
      rig.eclipticLine.geometry.dispose();
      rig.eclipticMat.dispose();
    };
  }, [rig]);

  useFrame(({ camera }) => {
    const r = rigRef.current;
    if (!r) return;
    const { equatorialGrid, eclipticGrid, altitudeShells } = useOverlayStore.getState();
    const camDistKm = camera.position.length();
    const earthFade = layerFade(EARTH_OVERLAY_RADIUS_KM, camDistKm);

    const showEq = equatorialGrid && earthFade > 0;
    r.eqLine.visible = showEq;
    if (showEq) r.eqMat.opacity = GRID_OPACITY * earthFade;

    const showShells = altitudeShells && earthFade > 0;
    r.shellsGroup.visible = showShells;
    if (showShells) {
      const op = SHELL_OPACITY * earthFade;
      for (let i = 0; i < r.shellMaterials.length; i++) r.shellMaterials[i]!.opacity = op;
    }

    const epochMs = frameStateRef.current.epochMs;
    const solarFade = Math.min(1, Math.max(0, (camDistKm - SOLAR_FADE_START_KM) / SOLAR_FADE_SPAN_KM));
    const showEcliptic = eclipticGrid && solarFade > 0 && epochMs > 0;
    r.eclipticOrigin.visible = showEcliptic;
    if (showEcliptic) {
      const cache = sunCacheRef.current;
      if (cache.epochMs !== epochMs) {
        scratchDateRef.current.setTime(epochMs);
        const sun = sunPositionJ2000Km(scratchDateRef.current);
        cache.epochMs = epochMs;
        cache.x = sun.x;
        cache.y = sun.y;
        cache.z = sun.z;
      }
      r.eclipticOrigin.position.copy(camera.position);
      r.eclipticLine.position.set(cache.x - camera.position.x, cache.y - camera.position.y, cache.z - camera.position.z);
      r.eclipticMat.opacity = GRID_OPACITY * solarFade;
    }
  });

  return <><primitive object={rig.eqLine} /><primitive object={rig.shellsGroup} /><primitive object={rig.eclipticOrigin} /></>;
}
