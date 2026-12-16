import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ObjectNotFound } from './ObjectNotFound.js';

describe('ObjectNotFound (R3 B.33)', () => {
  it('shows the requested ID and calls onClear from the button or Escape', () => {
    const onClear = vi.fn();
    render(<ObjectNotFound requestedId="99999" onClear={onClear} />);
    expect(screen.getByRole('status').textContent).toContain('No object 99999 in this data');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClear).toHaveBeenCalledTimes(2);
  });
});
