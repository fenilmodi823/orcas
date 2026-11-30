import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./SimulationObjectPanel.js', () => ({ SimulationObjectPanel: () => <div className="object-panel">object</div> }));
vi.mock('./SimulationBodyPanel.js', () => ({ SimulationBodyPanel: () => <div>body</div> }));
vi.mock('./use-selected-body.js', () => ({ useSelectedBody: () => null }));
const { SimulationPanels } = await import('./SimulationPanels.js');

const scene = (norad: string) => ({ selectedObjectMeta: { norad, name: 'X' } }) as never;

describe('the panel on every tier (Stage B.2)', () => {
  it('sits inside one sheet wrapper, the same node across tiers', () => {
    const { container, rerender } = render(<SimulationPanels scene={scene('25544')} provenance={{} as never} />);
    const sheet = container.querySelector('.sheet');
    expect(sheet?.querySelector('.object-panel')).not.toBeNull();
    // A re-render with the same selection keeps the node (CSS switches the tier, not React).
    rerender(<SimulationPanels scene={scene('25544')} provenance={{} as never} />);
    expect(container.querySelector('.sheet')).toBe(sheet);
  });
  it('starts a new selection at peek', () => {
    const { container, rerender } = render(<SimulationPanels scene={scene('25544')} provenance={{} as never} />);
    container.querySelector<HTMLButtonElement>('.sheet__handle')?.click();
    rerender(<SimulationPanels scene={scene('41866')} provenance={{} as never} />);
    expect(container.querySelector('.sheet')?.getAttribute('data-snap')).toBe('peek');
  });
});
