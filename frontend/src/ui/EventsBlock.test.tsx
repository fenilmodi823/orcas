import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SpacecraftEvent } from '../simulation/spacecraft-events.js';
import { EventsBlock } from './EventsBlock.js';

const SAMPLE_EVENTS: SpacecraftEvent[] = [
  {
    kind: 'data-begins',
    utcMs: Date.UTC(1977, 8, 5, 13, 57),
    title: 'Data begins',
    source: 'Computed from JPL Horizons, exported 2026-10-06',
  },
  {
    kind: 'closest-approach',
    utcMs: Date.UTC(1980, 10, 12, 23, 45),
    title: 'Closest approach to the Saturn system barycentre',
    valueKm: 184_030.2,
    source: 'Computed from JPL Horizons, exported 2026-10-06',
    roughAccuracy: '#1) 1977-Sep-5 to 1981-Jan-1: A patched conic trajectory providing a rough accuracy.',
  },
  {
    kind: 'flown-ends',
    utcMs: Date.UTC(1992, 3, 25, 0, 0),
    title: 'Flown data ends, prediction begins',
    source: '1992-Apr-24 Final two-way tracking measurements',
  },
];

describe('EventsBlock (S6c2 Task 3)', () => {
  it('lists events in time order with their sources and calls onChoose when in range', () => {
    const onChoose = vi.fn();
    render(
      <EventsBlock
        events={SAMPLE_EVENTS}
        approaches="ready"
        inRange={() => true}
        onChoose={onChoose}
      />,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(buttons[0]!.textContent).toContain('Data begins');
    expect(buttons[1]!.textContent).toContain('Closest approach to the Saturn system barycentre');
    expect(buttons[2]!.textContent).toContain('Flown data ends, prediction begins');
    expect(buttons[2]!.textContent).toContain('1992-Apr-24 Final two-way tracking measurements');

    fireEvent.click(buttons[1]!);
    expect(onChoose).toHaveBeenCalledWith(SAMPLE_EVENTS[1]!.utcMs);
  });

  it('closest approach shows its distance in mono with km', () => {
    const { container } = render(
      <EventsBlock events={[SAMPLE_EVENTS[1]!]} approaches="ready" inRange={() => true} onChoose={vi.fn()} />,
    );
    const num = container.querySelector('.num');
    expect(num?.textContent).toContain('184');
    expect(container.textContent).toContain('km');
  });

  it('out-of-range event is disabled and explains why', () => {
    const onChoose = vi.fn();
    render(
      <EventsBlock events={[SAMPLE_EVENTS[1]!]} approaches="ready" inRange={() => false} onChoose={onChoose} />,
    );
    const btn = screen.getByRole('button');
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.textContent).toContain("Outside the simulation's time range");
    fireEvent.click(btn);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('binary failed keeps manifest events and explains closest approaches are unavailable', () => {
    render(
      <EventsBlock
        events={[SAMPLE_EVENTS[0]!, SAMPLE_EVENTS[2]!]}
        approaches="failed"
        inRange={() => true}
        onChoose={vi.fn()}
      />,
    );
    expect(screen.getByText('Data begins')).toBeTruthy();
    expect(screen.getByText("Closest approaches unavailable: the spacecraft data didn't load.")).toBeTruthy();
  });

  it('loading shows a quiet status note', () => {
    render(
      <EventsBlock
        events={[SAMPLE_EVENTS[0]!]}
        approaches="loading"
        inRange={() => true}
        onChoose={vi.fn()}
      />,
    );
    expect(screen.getByText('Working out closest approaches…')).toBeTruthy();
  });

  it('rough accuracy note shown under its event', () => {
    render(
      <EventsBlock events={[SAMPLE_EVENTS[1]!]} approaches="ready" inRange={() => true} onChoose={vi.fn()} />,
    );
    expect(screen.getByText(/rough accuracy/i)).toBeTruthy();
  });
});
