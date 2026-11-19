import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Tab follows document order, so render SimulationView and read it off the DOM. The WebGL scene and
// every panel but the two under test are stubbed to a marked element.
const mark = (name: string) => () => <button data-part={name} />;
vi.mock('../data/use-catalog.js', () => ({
  useCatalog: () => ({
    snapshot: { objects: [{}], byNorad: {} }, origin: 'live', loading: false, error: null,
    replayAtMs: null, replayError: null, startReplay: vi.fn(), endReplay: vi.fn(),
  }),
}));
vi.mock('../data/use-provenance.js', () => ({ useProvenance: () => ({ nowMs: 0 }) }));
vi.mock('../data/catalog-provenance.js', () => ({ formatCreditLine: () => '', formatShortCredit: () => '', isStale: () => false }));
vi.mock('../renderer/live/use-live-scene.js', () => ({
  useLiveScene: () => ({ objects: [], byNorad: {}, selectedObjectMeta: null, loop: {} }),
}));
vi.mock('../renderer/live/LiveScene.js', () => ({ LiveScene: () => null }));
vi.mock('./use-simulation-clock.js', () => ({ useSimulationClock: () => new Date(0) }));
vi.mock('./use-view-url.js', () => ({ useApplyInitialView: () => {}, useWriteViewUrl: () => {} }));
vi.mock('./SimulationHeader.js', () => ({ SimulationHeader: mark('header') }));
vi.mock('./SimulationPanels.js', () => ({ SimulationPanels: mark('panels') }));
vi.mock('./SimulationWarning.js', () => ({ SimulationWarning: () => null }));
vi.mock('./SimulationSearch.js', () => ({ SimulationSearch: () => null }));
vi.mock('./CreditLine.js', () => ({ CreditLine: () => null }));
vi.mock('../ui/TimeDock.js', () => ({ TimeDock: () => null }));
vi.mock('../ui/OrbitClassLegend.js', () => ({ OrbitClassLegend: () => null }));
const { SimulationView } = await import('./SimulationView.js');

describe('Tab order (Stage B plan, Step 6)', () => {
  it('renders the header before the panel', () => {
    const { container } = render(<SimulationView />);
    const order = Array.from(container.querySelectorAll('[data-part]')).map((el) => el.getAttribute('data-part'));
    expect(order).toEqual(['header', 'panels']);
  });
});
