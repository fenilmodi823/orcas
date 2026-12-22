import { describe, expect, it } from 'vitest';
import { createPointerGestureTracker, MAX_PINCH_DLN_RADIUS } from './pointer-gestures.js';

describe('createPointerGestureTracker', () => {
  it('orbits on single-pointer drag and ignores non-primary mouse buttons', () => {
    const tracker = createPointerGestureTracker();
    tracker.onDown({ pointerId: 1, clientX: 100, clientY: 100, button: 2, pointerType: 'mouse' });
    expect(tracker.activeCount).toBe(0);

    tracker.onDown({ pointerId: 1, clientX: 100, clientY: 100, button: 0, pointerType: 'mouse' });
    const move = tracker.onMove({ pointerId: 1, clientX: 120, clientY: 90, buttons: 1, pointerType: 'mouse' }, 0.01);
    expect(move).toEqual({ dScreenYawRad: -0.2, dScreenPitchRad: 0.1, dLnRadius: 0 });
    tracker.onUp(1);
    expect(tracker.activeCount).toBe(0);
  });

  it('computes clamped pinch-to-zoom dLnRadius for two touch pointers and hands back smoothly', () => {
    const tracker = createPointerGestureTracker();
    tracker.onDown({ pointerId: 1, clientX: 0, clientY: 0, pointerType: 'touch' });
    tracker.onDown({ pointerId: 2, clientX: 100, clientY: 0, pointerType: 'touch' });

    // Fingers spread from 100 px -> 125 px => zoom IN (negative dLnRadius = ln(100/125))
    const spread = tracker.onMove({ pointerId: 2, clientX: 125, clientY: 0, pointerType: 'touch' }, 0.01);
    expect(spread?.dScreenYawRad).toBe(0);
    expect(spread?.dScreenPitchRad).toBe(0);
    expect(spread?.dLnRadius).toBeCloseTo(Math.log(100 / 125), 6);

    // Extreme single-frame pinch clamps cleanly to MAX_PINCH_DLN_RADIUS
    const extreme = tracker.onMove({ pointerId: 2, clientX: 1000, clientY: 0, pointerType: 'touch' }, 0.01);
    expect(extreme?.dLnRadius).toBe(-MAX_PINCH_DLN_RADIUS);

    // Lift one finger — remaining finger resumes 1-finger orbit without jumping
    tracker.onUp(2);
    expect(tracker.activeCount).toBe(1);
    const orbitAfter = tracker.onMove({ pointerId: 1, clientX: 10, clientY: 0, pointerType: 'touch' }, 0.01);
    expect(orbitAfter?.dScreenYawRad).toBeCloseTo(-0.1, 6);
    expect(orbitAfter?.dScreenPitchRad).toBeCloseTo(0, 6);
    expect(orbitAfter?.dLnRadius).toBe(0);
  });
});
