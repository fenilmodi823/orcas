import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSelectionStore } from '../state/selection-store.js';
import { RelatedBlock } from './RelatedBlock.js';

describe('RelatedBlock (S6c2 Task 3)', () => {
  afterEach(() => {
    useSelectionStore.getState().clearSelection();
  });

  it('renders one button per item and calls onSelect', () => {
    const onSelect = vi.fn();
    render(<RelatedBlock items={[{ id: 'juno', name: 'Juno' }, { id: 'cassini', name: 'Cassini' }]} onSelect={onSelect} />);
    const junoBtn = screen.getByRole('button', { name: 'Juno' });
    fireEvent.click(junoBtn);
    expect(onSelect).toHaveBeenCalledWith('juno');
    expect(screen.getByRole('button', { name: 'Cassini' })).toBeTruthy();
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(<RelatedBlock items={[]} onSelect={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('chip to a craft with no data now selects it in the store without throwing', () => {
    render(
      <RelatedBlock
        items={[{ id: 'pioneer-10', name: 'Pioneer 10' }]}
        onSelect={(id) => useSelectionStore.getState().setSelectedBody(id)}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pioneer 10' }));
    expect(useSelectionStore.getState().selectedBody).toBe('pioneer-10');
  });
});
