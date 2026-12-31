import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Vector3 } from 'three';
import { Flag, type FrameState } from '../simulation/frame-state.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { useSelectionStore } from '../state/selection-store.js';
import { useToolboxStore } from '../state/toolbox-store.js';
import {
  AU_KM,
  formatDistanceKmAu,
  formatLightTime,
  resolveEntityPositionKm,
} from '../renderer/paths/entity-kinematics.js';
import {
  buildSilhouettePositionsKm,
  COMPARE_REFERENCES,
} from '../renderer/models/size-silhouettes.js';
import { CompareSizeBar } from './CompareSizeBar.js';
import { DistanceToolPopover } from './DistanceToolPopover.js';
import { TourExplorer } from './TourExplorer.js';

function makeFrame(coords: number[], epochMs = Date.UTC(2026, 5, 1)): FrameState {
  const count = coords.length / 3;
  return {
    positions: new Float32Array(coords),
    velocities: new Float32Array(coords.length),
    epochMs,
    count,
    generation: 1,
    flags: new Uint8Array(count).fill(Flag.None),
  } as unknown as FrameState;
}

function longestAxisSpanMeters(positionsKm: Float32Array): number {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < positionsKm.length; i += 3) {
    const x = positionsKm[i]!;
    const y = positionsKm[i + 1]!;
    const z = positionsKm[i + 2]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return Math.max(maxX - minX, maxY - minY, maxZ - minZ) * 1000;
}

describe('NASA Eyes Toolbox — Distance Ruler & Compare Size', () => {
  beforeEach(() => {
    useToolboxStore.setState({
      rulerOpen: false,
      targetA: { kind: 'body', id: 'earth' },
      targetB: { kind: 'body', id: 'moon' },
      compareRef: 'none',
    });
    useSelectionStore.getState().clearSelection();
  });

  afterEach(() => {
    cleanup();
  });

  describe('formatLightTime', () => {
    it('formats millisecond, second, minute, and hour one-way light travel times', () => {
      expect(formatLightTime(299.792458)).toBe('1.00 ms');
      expect(formatLightTime(384_400)).toBe('1.28 s');
      expect(formatLightTime(149_597_870.7)).toBe('8.32 min');
      expect(formatLightTime(2.5e10)).toBe('23.16 hr');
    });
  });

  describe('formatDistanceKmAu', () => {
    it('omits AU below 100,000 km and includes AU at planetary scales', () => {
      const leo = formatDistanceKmAu(420.5);
      expect(leo.primary).toContain('km');
      expect(leo.secondary).toBeNull();

      const oneAu = formatDistanceKmAu(AU_KM);
      expect(oneAu.primary).toContain('km');
      expect(oneAu.secondary).toContain('1.000');
      expect(oneAu.secondary).toContain('AU');
    });
  });

  describe('buildSilhouettePositionsKm', () => {
    it.each(['astronaut', 'bus', 'pitch'] as const)(
      'builds %s wireframe with >= 24 floats and exact real-world span',
      (key) => {
        const positions = buildSilhouettePositionsKm(key);
        expect(positions.length).toBeGreaterThanOrEqual(24);
        expect(positions.length % 6).toBe(0);
        expect(longestAxisSpanMeters(positions)).toBeCloseTo(COMPARE_REFERENCES[key].spanM, 2);
      },
    );
  });

  describe('resolveEntityPositionKm', () => {
    it('resolves Earth, Moon, and catalogued satellites from FrameState', () => {
      const frame = makeFrame([6778.5, -120.25, 410.75]);
      const byNorad = { '25544': 0 };
      const out = new Vector3();

      expect(resolveEntityPositionKm({ kind: 'body', id: 'earth' }, frame, byNorad, null, out)).toBe(true);
      expect(out.x).toBe(0);
      expect(out.y).toBe(0);
      expect(out.z).toBe(0);

      expect(resolveEntityPositionKm({ kind: 'body', id: 'moon' }, frame, byNorad, null, out)).toBe(true);
      expect(Number.isFinite(out.x)).toBe(true);
      const moonDistKm = out.length();
      expect(moonDistKm).toBeGreaterThan(350_000);
      expect(moonDistKm).toBeLessThan(410_000);

      expect(resolveEntityPositionKm({ kind: 'norad', norad: '25544' }, frame, byNorad, null, out)).toBe(true);
      expect(out.x).toBeCloseTo(6778.5, 2);
      expect(out.y).toBeCloseTo(-120.25, 2);
      expect(out.z).toBeCloseTo(410.75, 2);
    });
  });

  describe('CompareSizeBar', () => {
    it('toggles compareRef between bus and none on click', () => {
      render(<CompareSizeBar objectSpanM={109} />);
      const busBtn = screen.getByRole('button', { name: /Bus \(12 m\)/i });
      expect(busBtn.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(busBtn);
      expect(useToolboxStore.getState().compareRef).toBe('bus');
      expect(busBtn.getAttribute('aria-pressed')).toBe('true');

      fireEvent.click(busBtn);
      expect(useToolboxStore.getState().compareRef).toBe('none');
      expect(busBtn.getAttribute('aria-pressed')).toBe('false');
    });
  });

  describe('DistanceToolPopover', () => {
    it('opens dialog, measures Earth to Moon, swaps targets, and closes on Escape', () => {
      const frame = makeFrame([6778, 0, 0]);
      const scene = {
        objects: [],
        byNorad: { '25544': 0 },
        featuredNames: [],
        featuredNorads: [],
        selectedObjectMeta: null,
        loop: { frameStateRef: { current: frame } },
      } as unknown as LiveSceneState;

      render(<DistanceToolPopover scene={scene} />);
      const trigger = screen.getByRole('button', { name: /Measure distance between two objects/i });
      expect(trigger.getAttribute('aria-expanded')).toBe('false');

      fireEvent.click(trigger);
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      expect(screen.getByRole('dialog', { name: /Distance measurement tool/i })).toBeTruthy();
      expect(screen.getByText(/Light time/i)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /Swap targets/i }));
      expect(useToolboxStore.getState().targetA).toEqual({ kind: 'body', id: 'moon' });
      expect(useToolboxStore.getState().targetB).toEqual({ kind: 'body', id: 'earth' });

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(useToolboxStore.getState().rulerOpen).toBe(false);
    });

    it('consumes Escape in capture phase so bubble listeners and an active tour stay intact', () => {
      const frame = makeFrame([6778, 0, 0]);
      const scene = {
        objects: [],
        byNorad: { '25544': 0 },
        featuredNames: [],
        featuredNorads: [],
        selectedObjectMeta: null,
        loop: { frameStateRef: { current: frame } },
      } as unknown as LiveSceneState;

      render(
        <>
          <DistanceToolPopover scene={scene} />
          <TourExplorer />
        </>,
      );

      // Activate a guided tour, then open the Measure popover.
      fireEvent.click(screen.getByRole('button', { name: /explore guided tours/i }));
      fireEvent.click(screen.getByRole('menuitem', { name: /International Space Station/i }));
      expect(screen.getByText('Tour 1 / 12')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /Measure distance between two objects/i }));
      expect(useToolboxStore.getState().rulerOpen).toBe(true);

      const bubbleSpy = vi.fn();
      window.addEventListener('keydown', bubbleSpy);
      try {
        const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        document.body.dispatchEvent(event);

        expect(useToolboxStore.getState().rulerOpen).toBe(false);
        expect(event.defaultPrevented).toBe(true);
        expect(bubbleSpy).not.toHaveBeenCalled();
        expect(screen.getByText('Tour 1 / 12')).toBeTruthy();
      } finally {
        window.removeEventListener('keydown', bubbleSpy);
      }
    });
  });
});
