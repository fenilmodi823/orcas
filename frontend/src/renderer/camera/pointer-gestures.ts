import { dragToManualInput, type ManualInput } from './manual-input.js';

/** Maximum absolute log-radius step per pointer move so rapid pinches stay smooth. */
export const MAX_PINCH_DLN_RADIUS = 0.35;

interface PointerSample {
  x: number;
  y: number;
}

export interface PointerEventLike {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly button?: number;
  readonly buttons?: number;
  readonly pointerType?: string;
}

export interface PointerGestureTracker {
  onDown(event: PointerEventLike): void;
  onMove(event: PointerEventLike, dragRadPerPx: number): ManualInput | null;
  onUp(pointerId: number): void;
  clear(): void;
  readonly activeCount: number;
}

function pairSpan(a: PointerSample, b: PointerSample): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Pure multi-pointer state machine for the 3D viewport:
 * - 1 active pointer: screen-space orbit drag (`dragToManualInput`).
 * - 2 active pointers: two-finger pinch-to-zoom (`dLnRadius = clamp(ln(prev/next))`).
 * - Clean pointer-lift handoff and `pointercancel` cleanup so releasing one
 *   finger never causes a sudden camera jump.
 */
export function createPointerGestureTracker(): PointerGestureTracker {
  const pointers = new Map<number, PointerSample>();
  let prevPinchSpan = 0;

  return {
    get activeCount() {
      return pointers.size;
    },

    onDown(event) {
      // For mouse pointers, only primary button starts an orbit drag.
      const isMouse = event.pointerType === 'mouse' || event.pointerType === undefined;
      if (isMouse && event.button !== undefined && event.button !== 0) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        prevPinchSpan = a && b ? pairSpan(a, b) : 0;
      }
    },

    onMove(event, dragRadPerPx) {
      const existing = pointers.get(event.pointerId);
      if (!existing) return null;
      const isMouse = event.pointerType === 'mouse' || event.pointerType === undefined;
      if (isMouse && event.buttons !== undefined && (event.buttons & 1) === 0) {
        pointers.delete(event.pointerId);
        prevPinchSpan = 0;
        return null;
      }

      const dx = event.clientX - existing.x;
      const dy = event.clientY - existing.y;
      existing.x = event.clientX;
      existing.y = event.clientY;

      if (pointers.size === 1) {
        if (dx === 0 && dy === 0) return null;
        return dragToManualInput(dx, dy, dragRadPerPx);
      }

      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (!a || !b) return null;
        const nextSpan = pairSpan(a, b);
        const oldSpan = prevPinchSpan;
        prevPinchSpan = nextSpan;
        if (oldSpan < 1 || nextSpan < 1) return null;
        const raw = Math.log(oldSpan / nextSpan);
        const dLnRadius = Math.max(-MAX_PINCH_DLN_RADIUS, Math.min(MAX_PINCH_DLN_RADIUS, raw));
        if (dLnRadius === 0) return null;
        return { dScreenYawRad: 0, dScreenPitchRad: 0, dLnRadius };
      }

      return null;
    },

    onUp(pointerId) {
      pointers.delete(pointerId);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        prevPinchSpan = a && b ? pairSpan(a, b) : 0;
      } else {
        prevPinchSpan = 0;
      }
    },

    clear() {
      pointers.clear();
      prevPinchSpan = 0;
    },
  };
}
