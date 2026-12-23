import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TourExplorer } from './TourExplorer.js';

describe('TourExplorer', () => {
  it('opens the tours menu, launches a stop, steps Next, and exits cleanly', () => {
    const onReplay2009 = vi.fn();
    const { getByRole, getByText, queryByText } = render(<TourExplorer onReplay2009={onReplay2009} />);

    fireEvent.click(getByRole('button', { name: /explore/i }));
    expect(getByText('Guided tours')).toBeTruthy();

    fireEvent.click(getByRole('menuitem', { name: /2009 Iridium–Cosmos Collision/i }));
    expect(onReplay2009).toHaveBeenCalledTimes(1);
    expect(getByText('Tour 2 / 7')).toBeTruthy();

    fireEvent.click(getByRole('button', { name: /next/i }));
    expect(getByText('Tour 3 / 7')).toBeTruthy();

    // ArrowRight / ArrowLeft step through stops; caption collapses cleanly on phones.
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(getByText('Tour 4 / 7')).toBeTruthy();
    fireEvent.click(getByRole('button', { name: /collapse tour caption/i }));
    expect(queryByText('Previous')).toBeNull();
    fireEvent.click(getByRole('button', { name: /expand tour caption/i }));
    expect(getByText('Previous')).toBeTruthy();

    fireEvent.click(getByRole('button', { name: /exit tour/i }));
    expect(queryByText(/Tour 4 \/ 7/)).toBeNull();
  });
});
