import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';
import { useViewStore } from './state/view-store.js';

vi.mock('./landing/LandingSequence.js', () => ({ LandingSequence: () => null }));
vi.mock('./simulation/SimulationView.js', () => ({ SimulationView: () => null }));

function osReduces(reduces: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: reduces,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

describe('the data-motion root attribute', () => {
  afterEach(() => {
    useViewStore.setState({ reducedMotionOverride: null });
    delete document.documentElement.dataset.motion;
  });

  it("is 'full' when the in-app choice is Motion on, even while the OS reduces", () => {
    osReduces(true);
    useViewStore.setState({ reducedMotionOverride: false });
    render(<App />);
    expect(document.documentElement.dataset.motion).toBe('full');
  });

  it("is 'reduce' when the OS reduces and the app has no override", () => {
    osReduces(true);
    render(<App />);
    expect(document.documentElement.dataset.motion).toBe('reduce');
  });
});
