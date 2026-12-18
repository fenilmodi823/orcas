import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import type { FrameState } from '../../simulation/frame-state.js';
import { clamp } from './easing.js';
import { createRig, deriveAzElRadius, rigCameraPosition, syncTargetAngles, type CameraRig } from './camera-rig.js';
import { ECI_UP } from './look-rotation.js';
import { applyNearFar, projectToScreen, writeCameraFromRig } from './camera-output.js';
import { CancelledError } from './errors.js';
import type { FlightEndpoint } from './flight-path.js';
import { FlightController } from './flight-controller.js';
import { applyImmediateArrival, buildFlightEndpoints, targetPositionAt } from './flight-setup.js';
import { accumulateManualInput, type ManualInput } from './manual-input.js';
import { makeDeferred, type Deferred, type FlyOpts } from './flight.js';
import { INITIAL_CAMERA_STATE, reduceCameraState, type CameraEvent, type CameraState } from './camera-state-machine.js';
import type { CameraSystem, CameraSystemOpts } from './camera-system-types.js';
import { BodyCamera, EARTH_TARGET, type BodyFlyOpts, type BodyTarget } from './body-camera.js';
import { FREE_ORBIT_MIN_RADIUS_KM, OBJECT_MIN_RADIUS_KM, objectMinRadiusKm, reexpressOnGrab, updateFreeOrbitRig, updateObjectRig } from './camera-rig-updates.js';

const DT_CLAMP_SEC = 0.1;
const EXIT_DURATION_SEC = 1.2;

export { CancelledError, type CameraSystem, type CameraSystemOpts };

const _tp = new Vector3();

// flight endpoint scratch — filled by buildFlightEndpoints, copied out by FlightController.begin
const ep = (): FlightEndpoint => ({ dir: new Vector3(0, 0, 1), radiusKm: 1, pivotKm: new Vector3(), refUp: new Vector3(0, 0, 1) });
const _from = ep();
const _to = ep();

class CameraSystemImpl implements CameraSystem {
  private _state: CameraState = INITIAL_CAMERA_STATE;
  private readonly rig: CameraRig = createRig();
  private readonly targetRig: CameraRig = createRig(); // manual input writes here; rig damps toward it
  private readonly prevUp = new Vector3().copy(ECI_UP);
  private readonly refUp = new Vector3().copy(ECI_UP);
  private _nearFar = { nearKm: 1, farKm: 1e6 };
  private _targetDistanceKm = 0;
  private frameRef!: FrameState;

  private readonly flights = new FlightController();
  private readonly bodies = new BodyCamera();
  private targetIndex = -1;
  private objectMinRadius = OBJECT_MIN_RADIUS_KM;
  private objectExtentKm = 0;
  private readonly preFocusDir = new Vector3(1, 0, 0);
  private preFocusRadiusKm = 42164;
  private pendingArrival: Deferred | null = null; // an un-consumed reduced-motion jump

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly opts: CameraSystemOpts = {},
  ) {
    this.camera.fov = this.rig.fovDeg;
  }

  get state(): Readonly<CameraState> { return this._state; }
  get radiusKm(): number { return this.rig.radiusKm; }
  get targetDistanceKm(): number { return this._targetDistanceKm; }
  get reducedMotion(): boolean { return this.opts.reducedMotion ?? false; }
  set reducedMotion(value: boolean) { this.opts.reducedMotion = value; }
  /** True when the camera is out at the planets rather than about the Earth. */
  get farFromEarth(): boolean { return this.bodies.isFar(this.rig); }
  get approachBlend(): number { return this.flights.approachBlend; }
  set approachBlend(p: number) { this.flights.approachBlend = p; }
  get nearFarKm(): Readonly<{ nearKm: number; farKm: number }> { return this._nearFar; }

  private dispatch(event: CameraEvent): void {
    this._state = reduceCameraState(this._state, event);
  }

  applyManualInput(input: ManualInput): void {
    if (this._state.kind === 'focusFlight' || this._state.kind === 'exit') this.grab();
    this.bodies.stopSpin();
    const floor = this._state.kind !== 'object' ? FREE_ORBIT_MIN_RADIUS_KM : this.bodies.target ? this.bodies.minRadiusKm : this.objectMinRadius;
    accumulateManualInput(this.targetRig, input, floor, this.refUp);
  }

  private grab(): void {
    const sat = this._state.kind === 'focusFlight' && this.targetIndex >= 0 && !this.bodies.flying ? targetPositionAt(this.frameRef, this.targetIndex, this.frameRef.epochMs, _tp) : null;
    this.flights.cancel();
    this.bodies.cancel();
    this.dispatch({ type: 'grabInput', keepTarget: reexpressOnGrab(this.rig, this.targetRig, this.camera.position, sat, this.refUp, this.objectMinRadius) });
  }

  flyTo(targetIndex: number, opts?: FlyOpts): Promise<void> {
    if (this.bodies.isFar(this.rig)) {
      return this.flyToBody(EARTH_TARGET, { swing: false, spin: false }).then(() => this.flyTo(targetIndex, opts));
    }
    this.bodies.cancel();
    this.targetIndex = targetIndex;
    this.objectExtentKm = opts?.objectRadiusKm ?? 0;
    this.objectMinRadius = objectMinRadiusKm(opts?.objectRadiusKm);
    this.capturePreFocus();
    this.dispatch({ type: 'select', target: targetIndex });
    return this.beginFlight(opts, false);
  }

  flyToEarth(opts?: FlyOpts): Promise<void> {
    const far = this.bodies.isFar(this.rig);
    if (this._state.kind === 'object') this.dispatch({ type: 'deselect' });
    else this._state = { kind: 'exit' };
    this.targetIndex = -1;
    this.objectExtentKm = 0;
    this.objectMinRadius = OBJECT_MIN_RADIUS_KM;
    if (!far) {
      this.bodies.cancel();
      return this.beginFlight(opts, true, EXIT_DURATION_SEC);
    }
    const home = { arrivalOffsetKm: this.preFocusDir.clone().multiplyScalar(this.preFocusRadiusKm), refUp: ECI_UP, spin: false };
    return this.startBodyFlight(EARTH_TARGET, home);
  }

  /** The opening view (Q44): the boot rig's pose about the Earth, whatever pose the user left. */
  flyToEarthHome(): Promise<void> {
    const boot = createRig();
    this.preFocusDir.copy(rigCameraPosition(boot, _tp)).normalize();
    this.preFocusRadiusKm = boot.radiusKm;
    return this.flyToEarth();
  }

  flyToBody(target: BodyTarget, opts?: BodyFlyOpts): Promise<void> {
    this.capturePreFocus();
    this.dispatch({ type: 'select', target: target.key });
    this.flights.cancel();
    this.targetIndex = -1;
    return this.startBodyFlight(target, opts);
  }

  private startBodyFlight(target: BodyTarget, opts?: BodyFlyOpts): Promise<void> {
    const { rig, targetRig, refUp, reducedMotion } = this;
    const start = { rig, targetRig, refUp, epochMs: this.frameRef.epochMs, reducedMotion, onCrossFade: this.opts.onCrossFade };
    return this.bodies.begin(target, start, opts) ?? Promise.resolve();
  }

  private capturePreFocus(): void {
    if (this._state.kind !== 'freeOrbit') return;
    this.preFocusDir.copy(this.camera.position).sub(this.rig.pivotKm).normalize();
    this.preFocusRadiusKm = this.rig.radiusKm;
  }

  exitToFree(): Promise<void> { return this.flyToEarth(); }

  private beginFlight(opts: FlyOpts | undefined, toEarth: boolean, forcedDurationSec?: number): Promise<void> {
    const { camDist0Km, camDist1Km } = buildFlightEndpoints({
      rig: this.rig,
      refUp: this.refUp,
      toEarth,
      frame: this.frameRef,
      targetIndex: this.targetIndex,
      preFocusDir: this.preFocusDir,
      preFocusRadiusKm: this.preFocusRadiusKm,
      framingScale: opts?.framingScale,
      radiusKm: opts?.radiusKm,
      objectRadiusKm: opts?.objectRadiusKm,
      from: _from,
      to: _to,
    });

    if (this.opts.reducedMotion) return this.jumpTo();

    return this.flights.begin({
      from: _from,
      to: _to,
      camDist0Km,
      camDist1Km,
      targetIndex: toEarth ? -1 : this.targetIndex,
      durationSec: forcedDurationSec ?? opts?.duration,
      extraSwellGain: opts?.swell,
    }).promise;
  }

  private jumpTo(): Promise<void> {
    this.flights.cancel();
    applyImmediateArrival(this.rig, this.targetRig, this.refUp, _to, this.opts.onCrossFade);
    this.pendingArrival?.resolve(); // supersede an un-consumed jump
    this.pendingArrival = makeDeferred();
    return this.pendingArrival.promise;
  }

  update(dtSec: number, frame: FrameState): void {
    const dt = clamp(dtSec, 0, DT_CLAMP_SEC); // a tab-switch delivers a 3 s dt (brief §C.12)
    this.frameRef = frame;

    if (this.pendingArrival) {
      const d = this.pendingArrival;
      this.pendingArrival = null;
      this.dispatch({ type: 'flightArrived' });
      d.resolve();
    }

    switch (this._state.kind) {
      case 'freeOrbit':
        updateFreeOrbitRig(this.rig, this.targetRig, this.refUp, dt);
        break;
      case 'focusFlight':
      case 'exit':
        this.updateFlight(dt);
        break;
      case 'object': {
        if (this.bodies.target) {
          this.bodies.follow(this.rig, this.targetRig, this.refUp, this.frameRef.epochMs, dt, this.reducedMotion);
          break;
        }
        const target = this.targetIndex >= 0 ? targetPositionAt(this.frameRef, this.targetIndex, this.frameRef.epochMs, _tp) : null;
        updateObjectRig(this.rig, this.targetRig, this.refUp, target, dt, this.objectMinRadius);
        break;
      }
    }
    writeCameraFromRig(this.camera, this.rig, this.refUp, this.prevUp);
    const focusedExtent = this._state.kind === 'object' ? (this.bodies.target?.equatorialRadiusKm ?? this.objectExtentKm) : 0;
    this._nearFar = applyNearFar(this.camera, this.rig.radiusKm, focusedExtent);
    // Measured AFTER the pose is final, against the object's position NOW, not the flight's pivot.
    if (this.targetIndex >= 0) {
      targetPositionAt(this.frameRef, this.targetIndex, this.frameRef.epochMs, _tp);
      this._targetDistanceKm = this.camera.position.distanceTo(_tp);
    } else if (this.bodies.target?.positionKm(this.frameRef.epochMs, _tp)) {
      this._targetDistanceKm = this.camera.position.distanceTo(_tp);
    } else this._targetDistanceKm = 0;
  }

  private updateFlight(dt: number): void {
    if (this.bodies.flying) {
      if (!this.bodies.tick(dt, this.frameRef.epochMs, this.rig, this.targetRig, this.refUp)) return;
      this.bodies.finish();
      if (this._state.kind === 'exit') this.bodies.target = null; // home: free orbit about the Earth
      this.dispatch({ type: 'flightArrived' });
      return;
    }
    const tick = this.flights.tick(dt, this.frameRef.epochMs, (t, o) => targetPositionAt(this.frameRef, this.targetIndex, t, o));
    if (!tick) return;
    this.rig.pivotKm.copy(tick.sample.pivotKm);
    deriveAzElRadius(this.rig, tick.sample.positionKm);
    this.targetRig.pivotKm.copy(tick.sample.pivotKm);
    syncTargetAngles(this.targetRig, this.rig);
    this.refUp.copy(tick.sample.refUp);
    if (tick.done) {
      this.flights.finish();
      this.dispatch({ type: 'flightArrived' });
    }
  }

  projectToScreen(posKm: Vector3, out: Vector2): boolean { return projectToScreen(this.camera, posKm, out); }
  dispose(): void { this.flights.cancel(); this.bodies.cancel(); }
}

export function createCameraSystem(camera: PerspectiveCamera, opts?: CameraSystemOpts): CameraSystem {
  return new CameraSystemImpl(camera, opts ?? {});
}
