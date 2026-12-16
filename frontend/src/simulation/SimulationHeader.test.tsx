import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { LiveSceneState } from '../renderer/live/use-live-scene.js';
import { useCameraStatus } from '../renderer/camera/camera-status.js';
import { useSelectionStore } from '../state/selection-store.js';
import { SimulationHeader } from './SimulationHeader.js';

const scene = { selectedObjectMeta: null } as unknown as LiveSceneState;

function crumbLabels(): string[] {
  return screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
}

afterEach(() => {
  useCameraStatus.getState().setScene('earth');
  useSelectionStore.getState().setSelectedBody(null);
});

describe('SimulationHeader trail (Stage A review I-1)', () => {
  it('does not repeat the scene button as the first crumb: Moon at the Solar System', () => {
    useCameraStatus.getState().setScene('solar');
    useSelectionStore.getState().setSelectedBody('moon');
    render(<SimulationHeader scene={scene} />);
    expect(screen.getByRole('button', { name: 'Earth' })).toBeTruthy();
    expect(crumbLabels()).toEqual(['Moon']);
    expect(screen.getAllByText('Earth')).toHaveLength(1);
  });

  it('keeps the planet crumb for a planet moon: Io', () => {
    useCameraStatus.getState().setScene('solar');
    useSelectionStore.getState().setSelectedBody('io');
    render(<SimulationHeader scene={scene} />);
    expect(crumbLabels()).toEqual(['Jupiter', 'Io']);
  });

  it('leaves the trail alone at the Earth, where the button reads Solar System', () => {
    useSelectionStore.getState().setSelectedBody('moon');
    render(<SimulationHeader scene={scene} />);
    expect(screen.getByRole('button', { name: 'Solar System' })).toBeTruthy();
    expect(crumbLabels()).toEqual(['Earth', 'Moon']);
  });
});

describe('SimulationHeader right end', () => {
  it('no longer holds the epoch: the status window does (Fix 3)', () => {
    const { container } = render(<SimulationHeader scene={scene} />);
    expect(container.querySelector('.status-pill')).toBeNull();
    expect(container.querySelector('[data-slot="search"]')).not.toBeNull();
  });
});
