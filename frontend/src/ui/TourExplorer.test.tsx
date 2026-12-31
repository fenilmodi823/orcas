import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCameraStatus } from '../renderer/camera/camera-status.js';
import { useSelectionStore } from '../state/selection-store.js';
import { TourExplorer } from './TourExplorer.js';

describe('TourExplorer', () => {
  it('opens the 12-stop tours menu, launches stops, steps Next, and exits cleanly', () => {
    const onReplay2009 = vi.fn();
    const { getByRole, getByText, queryByText } = render(<TourExplorer onReplay2009={onReplay2009} />);

    fireEvent.click(getByRole('button', { name: /explore/i }));
    expect(getByText('Guided tours')).toBeTruthy();

    fireEvent.click(getByRole('menuitem', { name: /International Space Station/i }));
    expect(getByText('Tour 1 / 12')).toBeTruthy();

    fireEvent.click(getByRole('button', { name: /explore/i }));
    fireEvent.click(getByRole('menuitem', { name: /2009 Iridium–Cosmos Collision/i }));
    expect(onReplay2009).toHaveBeenCalledTimes(1);
    expect(getByText('Tour 2 / 12')).toBeTruthy();

    fireEvent.click(getByRole('button', { name: /next/i }));
    expect(getByText('Tour 3 / 12')).toBeTruthy();

    // ArrowRight / ArrowLeft step through stops; caption collapses cleanly on phones.
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(getByText('Tour 4 / 12')).toBeTruthy();
    fireEvent.click(getByRole('button', { name: /collapse tour caption/i }));
    expect(queryByText('Previous')).toBeNull();
    fireEvent.click(getByRole('button', { name: /expand tour caption/i }));
    expect(getByText('Previous')).toBeTruthy();

    fireEvent.click(getByRole('button', { name: /exit tour/i }));
    expect(queryByText(/Tour 4 \/ 12/)).toBeNull();
  });

  it('requests System camera framing when selecting Parker Solar Probe', () => {
    const requestViewSpy = vi.spyOn(useCameraStatus.getState(), 'requestView');
    const { getByRole, getByText } = render(<TourExplorer />);

    fireEvent.click(getByRole('button', { name: /explore/i }));
    fireEvent.click(getByRole('menuitem', { name: /Parker Solar Probe/i }));

    expect(getByText('Tour 10 / 12')).toBeTruthy();
    expect(useSelectionStore.getState().selectedBody).toBe('parker-solar-probe');
    expect(requestViewSpy).toHaveBeenCalledWith('system');
    requestViewSpy.mockRestore();
  });
});
