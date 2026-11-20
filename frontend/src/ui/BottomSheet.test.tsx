import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BottomSheet } from './BottomSheet.js';

describe('BottomSheet', () => {
  it('starts at peek and expands from its handle, saying so', () => {
    const { container } = render(<BottomSheet label="Selected object" chromeId="sheet">body</BottomSheet>);
    const handle = screen.getByRole('button', { name: 'Expand Selected object' });
    expect(container.querySelector('.sheet')?.getAttribute('data-snap')).toBe('peek');
    expect(handle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(handle);
    expect(container.querySelector('.sheet')?.getAttribute('data-snap')).toBe('full');
    expect(screen.getByRole('button', { name: 'Shrink Selected object' }).getAttribute('aria-expanded')).toBe('true');
  });
  it('remounts at peek for a new selection (keyed by the caller)', () => {
    const { container, rerender } = render(<BottomSheet key="a" label="Selected object" chromeId="sheet">a</BottomSheet>);
    fireEvent.click(screen.getByRole('button', { name: 'Expand Selected object' }));
    rerender(<BottomSheet key="b" label="Selected object" chromeId="sheet">b</BottomSheet>);
    expect(container.querySelector('.sheet')?.getAttribute('data-snap')).toBe('peek');
  });
  it('a drag that moved does not also toggle as a click', () => {
    const { container } = render(<BottomSheet label="Selected object" chromeId="sheet">body</BottomSheet>);
    const handle = container.querySelector<HTMLButtonElement>('.sheet__handle')!;
    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 430, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 430, pointerId: 1 });
    fireEvent.click(handle);
    expect(container.querySelector('.sheet')?.getAttribute('data-snap')).toBe('full');
  });
});
