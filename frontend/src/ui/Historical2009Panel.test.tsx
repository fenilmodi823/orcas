import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HISTORICAL_2009_COSMOS_NORAD, HISTORICAL_2009_IRIDIUM_NORAD, HISTORICAL_2009_TCA_MS } from '../data/historical-2009.js';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { Historical2009Panel } from './Historical2009Panel.js';

describe('Historical2009Panel', () => {
  function makeScene(epochMs: number, posI: [number, number, number], posC: [number, number, number]) {
    const scrubTo = vi.fn();
    const scene = {
      byNorad: {
        [HISTORICAL_2009_IRIDIUM_NORAD]: 0,
        [HISTORICAL_2009_COSMOS_NORAD]: 1,
      },
      loop: {
        startEpochMs: epochMs,
        frameStateRef: {
          current: {
            epochMs,
            generation: 1,
            count: 2,
            positions: new Float32Array([...posI, ...posC]),
          },
        },
        scrubTo,
      },
    } as unknown as LiveSceneState;
    return { scene, scrubTo };
  }

  it('displays live separation, countdown, honest pre-event facts, and jump/exit buttons', () => {
    const onExit = vi.fn();
    const { scene, scrubTo } = makeScene(HISTORICAL_2009_TCA_MS - 30_000, [7166, 0, 0], [7166, 0.698, 0]);
    render(<Historical2009Panel scene={scene} onExit={onExit} />);

    expect(screen.getByText(/10 Feb 2009 · Iridium 33 \/ Cosmos 2251/i)).toBeTruthy();
    expect(screen.getByText('698.0 m')).toBeTruthy();
    expect(screen.getByText('T−00:30')).toBeTruthy();
    expect(screen.getByText(/698\.0 m \(584 m published SOCRATES\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'At TCA' }));
    expect(scrubTo).toHaveBeenCalledWith(HISTORICAL_2009_TCA_MS);

    fireEvent.click(screen.getByRole('button', { name: 'T−30s' }));
    expect(scrubTo).toHaveBeenCalledWith(HISTORICAL_2009_TCA_MS - 30_000);

    fireEvent.click(screen.getByRole('button', { name: 'Exit replay' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
