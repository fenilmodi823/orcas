import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimeDock } from './TimeDock.js';
import type { SelectableObject } from '../state/selection-store.js';

const NOW = new Date('2009-02-10T16:56:00Z');

describe('TimeDock', () => {
  it('mode="time" shows the transport and scrubber, and expands into filters', () => {
    render(
      <TimeDock
        mode="time"
        playing={false}
        rate={1}
        currentTime={NOW}
        rangeStart={new Date('2009-02-10T00:00:00Z')}
        rangeEnd={new Date('2009-02-11T00:00:00Z')}
        filters={[{ orbitClass: 'leo', label: 'LEO', count: 612, active: false }]}
        onTogglePlay={vi.fn()}
        onStepRate={vi.fn()}
        onSetTime={vi.fn()}
        notice="Stopped at 2009-02-11 00:00:00 UTC: no element set covers a later time."
        onJumpToNow={vi.fn()}
        onScrub={vi.fn()}
        onToggleFilter={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Scrub simulation time')).toBeTruthy();
    // Why the clock stopped, said where the clock is (S1, NASA Eyes).
    expect(screen.getByRole('status').textContent).toMatch(/no element set covers a later time/);
    expect(screen.queryByText('LEO')).toBeNull();

    fireEvent.click(screen.getByLabelText('Expand'));
    expect(screen.getByText('LEO')).toBeTruthy();

    // Collapsing the whole time bar folds it into the compact floating clock pill.
    fireEvent.click(screen.getByLabelText('Hide time bar'));
    expect(screen.queryByLabelText('Scrub simulation time')).toBeNull();
    expect(screen.getByLabelText('Show time bar')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Show time bar'));
    expect(screen.getByLabelText('Scrub simulation time')).toBeTruthy();
  });

  it('mode="object" shows identity and calls onBack on Escape', () => {
    const object: SelectableObject = {
      id: '25544',
      name: 'ISS (ZARYA)',
      noradId: '25544',
      orbitClass: 'leo',
      altitudeKm: 419,
      velocityKmS: 7.66,
      inclinationDeg: 51.6,
    };
    const onBack = vi.fn();

    render(
      <TimeDock
        mode="object"
        object={object}
        groups={[{ id: 'provenance', title: 'Provenance', fields: [{ label: 'Element-set epoch', value: '2009-02-10 16:56:00 UTC' }] }]}
        onBack={onBack}
      />,
    );

    expect(screen.getByText('ISS (ZARYA)')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledOnce();
  });
});
