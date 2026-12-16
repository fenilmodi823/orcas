import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getChromeRect } from '../state/chrome-rects.js';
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
    const snap = () => container.querySelector('.sheet')?.getAttribute('data-snap');
    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 430, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 430, pointerId: 1 });
    expect(snap()).toBe('full'); // the drag alone moved it
    fireEvent.click(handle);
    expect(snap()).toBe('full'); // the click was suppressed
  });
  it('a wobble under the threshold neither snaps nor clicks', () => {
    const { container } = render(<BottomSheet label="Selected object" chromeId="sheet">body</BottomSheet>);
    const handle = container.querySelector<HTMLButtonElement>('.sheet__handle')!;
    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 480, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 480, pointerId: 1 });
    fireEvent.click(handle);
    expect(container.querySelector('.sheet')?.getAttribute('data-snap')).toBe('peek');
  });
  it('re-registers its chrome rect when the transform transition ends', () => {
    const { container } = render(<BottomSheet label="Selected object" chromeId="sheet-rect">body</BottomSheet>);
    const sheet = container.querySelector<HTMLElement>('.sheet')!;
    const moved = new DOMRect(0, 100, 300, 400);
    sheet.getBoundingClientRect = () => moved;
    fireEvent.transitionEnd(sheet, { propertyName: 'opacity' });
    expect(getChromeRect('sheet-rect')).not.toBe(moved);
    fireEvent.transitionEnd(container.querySelector('.sheet__handle')!, { propertyName: 'transform' });
    expect(getChromeRect('sheet-rect')).not.toBe(moved);
    fireEvent.transitionEnd(sheet, { propertyName: 'transform' });
    expect(getChromeRect('sheet-rect')).toBe(moved);
  });
  it('clears the drag offset and state when a touch gesture is cancelled', () => {
    const { container } = render(<BottomSheet label="Selected object" chromeId="sheet-cancel">body</BottomSheet>);
    const sheet = container.querySelector<HTMLElement>('.sheet')!;
    const handle = container.querySelector<HTMLButtonElement>('.sheet__handle')!;
    fireEvent.pointerDown(handle, { clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 420, pointerId: 1 });
    expect(sheet.style.getPropertyValue('--drag-y')).toBe('-80px');
    fireEvent.pointerCancel(handle, { pointerId: 1 });
    expect(sheet.style.getPropertyValue('--drag-y')).toBe('');
    // A subsequent tap still toggles normally rather than being suppressed by stale drag state.
    fireEvent.click(handle);
    expect(sheet.getAttribute('data-snap')).toBe('full');
  });
});
