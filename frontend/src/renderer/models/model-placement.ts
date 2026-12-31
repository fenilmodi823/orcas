import { Quaternion, Vector3 } from 'three';
import type { ModelRow, PoseAxis } from '../../data/model-manifest.js';
import { refUpForObjectLvlh } from '../camera/look-rotation.js';

const _from = new Vector3();
const _to = new Vector3();
const _nadir = new Vector3();
const _fwdLocal = new Vector3();
const _fwdWorld = new Vector3();
const _velHoriz = new Vector3();
const _cross = new Vector3();
const _qNadir = new Quaternion();
const _qTwist = new Quaternion();

/** Scale from the model's own units to km at real size. */
export function modelScaleKm(row: Pick<ModelRow, 'realSizeM' | 'nativeLongestM'>): number {
  return row.realSizeM / row.nativeLongestM / 1000;
}

/** The radius the camera frames and clamps to: half the real longest extent, km. */
export function modelFrameRadiusKm(row: Pick<ModelRow, 'realSizeM'>): number {
  return row.realSizeM / 2000;
}

/** Earth orbiters: the pose axis points at Earth's centre (posKm is J2000). */
export function nadirPose(posKm: Vector3, poseAxis: PoseAxis, out: Quaternion): Quaternion {
  _from.set(poseAxis[0], poseAxis[1], poseAxis[2]).normalize();
  refUpForObjectLvlh(posKm, _to);
  _to.multiplyScalar(-1);
  return out.setFromUnitVectors(_from, _to);
}

/**
 * 3-axis velocity-stabilized LVLH attitude for Earth orbiters:
 * aligns `poseAxis` to nadir (-posKm) and twists about nadir so a canonical
 * body-forward axis tracks the horizontal velocity component. Zero allocations.
 */
export function lvlhModelPose(
  posKm: Vector3,
  velKmS: Vector3 | null,
  poseAxis: PoseAxis,
  out: Quaternion,
): Quaternion {
  _from.set(poseAxis[0], poseAxis[1], poseAxis[2]).normalize();
  refUpForObjectLvlh(posKm, _nadir);
  _nadir.multiplyScalar(-1);
  _qNadir.setFromUnitVectors(_from, _nadir);

  if (!velKmS || !Number.isFinite(velKmS.x + velKmS.y + velKmS.z) || velKmS.lengthSq() < 1e-12) {
    return out.copy(_qNadir);
  }

  _velHoriz.copy(velKmS).addScaledVector(_nadir, -velKmS.dot(_nadir));
  if (_velHoriz.lengthSq() < 1e-12) {
    return out.copy(_qNadir);
  }
  _velHoriz.normalize();

  if (Math.abs(_from.x) < 0.9) _fwdLocal.set(1, 0, 0);
  else _fwdLocal.set(0, 1, 0);
  _fwdLocal.addScaledVector(_from, -_fwdLocal.dot(_from)).normalize();
  _fwdWorld.copy(_fwdLocal).applyQuaternion(_qNadir);

  const cosA = Math.max(-1, Math.min(1, _fwdWorld.dot(_velHoriz)));
  const sinA = _cross.crossVectors(_fwdWorld, _velHoriz).dot(_nadir);
  _qTwist.setFromAxisAngle(_nadir, Math.atan2(sinA, cosA));
  return out.multiplyQuaternions(_qTwist, _qNadir);
}

/** Probes: the pose axis points from the craft to Earth (both geocentric km). */
export function antennaToEarthPose(craftKm: Vector3, poseAxis: PoseAxis, out: Quaternion): Quaternion {
  _from.set(poseAxis[0], poseAxis[1], poseAxis[2]).normalize();
  if (craftKm.lengthSq() === 0) return out.identity();
  _to.copy(craftKm).negate().normalize();
  return out.setFromUnitVectors(_from, _to);
}

/** Sun-shielded probes: the pose axis points from the craft to the Sun (both geocentric J2000 km). */
export function sunPointingPose(craftKm: Vector3, sunKm: Vector3, poseAxis: PoseAxis, out: Quaternion): Quaternion {
  _from.set(poseAxis[0], poseAxis[1], poseAxis[2]).normalize();
  _to.subVectors(sunKm, craftKm);
  if (_to.lengthSq() === 0) return out.identity();
  _to.normalize();
  return out.setFromUnitVectors(_from, _to);
}

/** Camera-relative offset written to the group each frame; big numbers never reach float32. */
export function cameraRelative(objKm: Vector3, camKm: Vector3, out: Vector3): Vector3 {
  return out.set(objKm.x - camKm.x, objKm.y - camKm.y, objKm.z - camKm.z);
}
