import { PerspectiveCamera, ShaderMaterial, type Vector4 } from 'three';
import type { BufferAttribute, Camera, InterleavedBufferAttribute, Points } from 'three';
import { useCameraTunables } from '../camera/camera-tunables.js';
import { MODEL_VOLUME_STRIDE } from '../models/model-registry.js';
import { layerFade, SATELLITE_LAYER_RADIUS_KM } from '../scale-fade.js';
import { epochToCoverageHours } from './coverage-mask.js';

/**
 * The whole of Tier 0's per-frame GPU-side work in one place: re-flag the
 * buffers M1.2 already wrote so they re-upload, then refresh the uniforms
 * that depend on the camera or on the dev panel.
 *
 * Zero-allocation by construction — every write lands in an existing
 * buffer or an existing uniform object. Returns the material so the
 * caller can keep writing the uniforms that need its own local state.
 */
export function writePerFrameUniforms(
  points: Points,
  positionAttribute: BufferAttribute | InterleavedBufferAttribute,
  camera: Camera,
  viewportHeightPx: number,
  hiddenVolumes?: Float64Array,
  epochMs = 0,
  hideExtrapolated = false,
): ShaderMaterial {
  positionAttribute.needsUpdate = true;

  const staleAttribute = points.geometry.getAttribute('aStale');
  if (staleAttribute) staleAttribute.needsUpdate = true;

  const material = points.material as ShaderMaterial;
  if (camera instanceof PerspectiveCamera) {
    const verticalFovRad = (camera.fov * Math.PI) / 180;
    material.uniforms.uPixelsPerRadian.value = viewportHeightPx / verticalFovRad;
  }
  material.uniforms.uCamPos.value.copy(camera.position);
  // S4 (B.21): the shell fades as it shrinks onto the Earth's pixel. Invisible
  // once gone, which also takes it out of the pick pass.
  const fade = layerFade(SATELLITE_LAYER_RADIUS_KM, camera.position.length());
  material.uniforms.uLayerFade.value = fade;
  points.visible = fade > 0;

  // The LOD band is a dev-panel tunable (M1.7a Task 11). Tier 1 reads the
  // same two values from the same store in the same frame, so the two
  // alphas keep summing to one at whatever band the reviewer dials in.
  const band = useCameraTunables.getState();
  material.uniforms.uLodLoPx.value = band.lodLoPx;
  material.uniforms.uLodHiPx.value = band.lodHiPx;

  const volumes = material.uniforms.uModelVolumes?.value as Vector4[] | undefined;
  if (volumes) {
    for (let m = 0; m < volumes.length; m++) {
      const base = m * MODEL_VOLUME_STRIDE;
      if (hiddenVolumes && base + 3 < hiddenVolumes.length) {
        volumes[m]?.set(hiddenVolumes[base] ?? 0, hiddenVolumes[base + 1] ?? 0, hiddenVolumes[base + 2] ?? 0, hiddenVolumes[base + 3] ?? 0);
      } else {
        volumes[m]?.set(0, 0, 0, 0);
      }
    }
  }

  if (material.uniforms.uHideExtrapolated && material.uniforms.uCoverageHours) {
    const originMs = (points.geometry.userData.coverageOriginMs as number | undefined) ?? 0;
    material.uniforms.uHideExtrapolated.value = hideExtrapolated && epochMs > 0 ? 1.0 : 0.0;
    material.uniforms.uCoverageHours.value = epochMs > 0 ? epochToCoverageHours(epochMs, originMs) : 0.0;
  }

  return material;
}
