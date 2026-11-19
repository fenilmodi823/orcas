import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Conjunction } from '../data/conjunction-client.js';
import { ConjunctionWarning, type ConjunctionWarningProps } from './ConjunctionWarning.js';
import type { WarningView } from './use-conjunction-warning.js';

const T0 = Date.parse('2026-09-30T02:51:56Z');
const RUN = { completedAtMs: Date.parse('2026-09-29T10:37:29Z'), windowStartMs: Date.parse('2026-09-29T10:02:05Z'), windowEndMs: Date.parse('2026-09-30T10:02:05Z'), reportingDistanceKm: 5 };
const C: Conjunction = {
  tcaMs: T0, missDistanceKm: 0.028, relativeSpeedKmS: 13.07, maximumPc: 0.313, aspectRatio: 3, hardBodyRadiusKm: 0.02,
  dilutionSigmaKm: 0.0114, valid2d: true, validityReason: null, method: 'm',
  primary: { noradId: '53252', name: 'STARLINK-4158', elementSetEpochMs: T0 - 85_536_000 },
  secondary: { noradId: '58000', name: 'PELICAN-6', elementSetEpochMs: T0 - 43_200_000 },
};
function setup(overrides: Partial<ConjunctionWarningProps> = {}) {
  const props: ConjunctionWarningProps = {
    view: { kind: 'message', run: RUN, pick: { conjunction: C, phase: 'upcoming' } },
    simulationMs: T0 - 252_000, wallNowMs: Date.parse('2026-10-23T14:00:00Z'),
    onWatch: vi.fn(), onGoThere: vi.fn(), onDismiss: vi.fn(), error: null, ...overrides,
  };
  return { props, ...render(<ConjunctionWarning {...props} />) };
}

describe('ConjunctionWarning', () => {
  it('shows the headline, the numbers in mono, and every stated assumption', () => {
    const { container } = setup();
    expect(screen.getByText('Close approach')).toBeTruthy();
    expect(screen.getByText('in 04:12')).toBeTruthy();
    for (const n of ['28 m', '13.07 km/s', '0.31', '3:1', '20 m', '0.99 days']) {
      expect(screen.getByText(n).className).toContain('conjunction-warning__num');
    }
    expect(container.textContent).toContain('Without real uncertainty data, this maximum comes from the miss distance alone.');
    expect(container.textContent).toContain('A screening result, not an operational warning.');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('calls Watch with the pass and dismiss with its key', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Watch' }));
    expect(props.onWatch).toHaveBeenCalledWith(C);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss this close approach' }));
    expect(props.onDismiss).toHaveBeenCalledWith(`${C.tcaMs}|53252|58000`);
  });

  it('announces a pass once: the countdown is not in the live region', () => {
    const { container, rerender, props } = setup();
    const region = container.querySelector('[aria-live="polite"]');
    const before = region?.textContent;
    rerender(<ConjunctionWarning {...props} simulationMs={T0 - 100_000} />);
    expect(region?.textContent).toBe(before);
    expect(before).toBe('Close approach: STARLINK-4158 and PELICAN-6, 28 m apart, maximum P_c 0.31.');
  });

  it('shows the quiet line with Go there outside the window', () => {
    const { props } = setup({ view: { kind: 'idle', run: RUN, selectionCovered: true, top: [] }, simulationMs: Date.parse('2026-10-23T14:00:00Z') });
    expect(screen.getByText(/Close-approach warnings cover/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go there' }));
    expect(props.onGoThere).toHaveBeenCalled();
  });

  it("lists the screened day's closest passes after it, each with Watch", () => {
    const C2: Conjunction = { ...C, tcaMs: T0 + 60_000, secondary: { ...C.secondary, noradId: '58001', name: 'PELICAN-7' } };
    const after = Date.parse('2026-10-23T14:00:00Z');
    const view: WarningView = { kind: 'idle', run: RUN, selectionCovered: true, top: [C, C2] };
    const { props, unmount } = setup({ view, simulationMs: after });
    expect(screen.getByRole('button', { name: 'Go there' })).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByRole('table').querySelectorAll('tbody tr').length).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Watch STARLINK-4158 and PELICAN-7' }));
    expect(props.onWatch).toHaveBeenCalledWith(C2);
    unmount();
    setup({ view, simulationMs: T0 - 252_000 });
    expect(screen.queryByRole('table')).toBeNull();
    cleanup();
    setup({ view: { ...view, top: [] }, simulationMs: after });
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('keeps focus inside the warning after a dismiss, not on <body>', () => {
    // Dismissing really unmounts the message, as the hook does.
    function Harness() {
      const [dismissed, setDismissed] = useState(false);
      const view: WarningView = dismissed ? { kind: 'idle', run: RUN, selectionCovered: true, top: [] } : { kind: 'message', run: RUN, pick: { conjunction: C, phase: 'upcoming' } };
      return <ConjunctionWarning view={view} simulationMs={T0 - 252_000} wallNowMs={T0} onWatch={vi.fn()} onGoThere={vi.fn()} onDismiss={() => setDismissed(true)} error={null} />;
    }
    const { container } = render(<Harness />);
    const button = screen.getByRole('button', { name: 'Dismiss this close approach' });
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).not.toBe(document.body);
    expect(container.contains(document.activeElement)).toBe(true);
  });

  it('keeps one live region across views so a new pass is announced', () => {
    const text = 'Close approach: STARLINK-4158 and PELICAN-6, 28 m apart, maximum P_c 0.31.';
    const message = setup().props.view;
    for (const from of [{ kind: 'idle', run: RUN, selectionCovered: true, top: [] }, { kind: 'loading' }] as const) {
      const { container, rerender, props, unmount } = setup({ view: from });
      const region = container.querySelector('[aria-live="polite"]');
      expect(container.querySelectorAll('[aria-live]').length).toBe(1);
      rerender(<ConjunctionWarning {...props} view={message} />);
      expect(container.querySelector('[aria-live="polite"]')).toBe(region);
      expect(region?.textContent).toBe(text);
      unmount();
    }
  });

  it('renders nothing while loading, and the failure text when a replay failed', () => {
    const loading = setup({ view: { kind: 'loading' } });
    expect(loading.container.querySelector('.conjunction-warning')).toBeNull();
    loading.unmount();
    setup({ view: { kind: 'unavailable' }, error: 'history starts at 2026-08-01' });
    expect(screen.getAllByText('history starts at 2026-08-01').length).toBeGreaterThan(0);
  });

  it('announces a failed Watch or Go there through the one live region', () => {
    const message = setup().props.view;
    for (const view of [message, { kind: 'unavailable' } as const]) {
      const { container, rerender, props, unmount } = setup({ view });
      const region = container.querySelector('[aria-live="polite"]');
      rerender(<ConjunctionWarning {...props} error="history starts at 2026-08-01" />);
      expect(container.querySelectorAll('[aria-live]').length).toBe(1);
      expect(container.querySelector('[aria-live="polite"]')).toBe(region);
      expect(region?.textContent).toBe('history starts at 2026-08-01');
      unmount();
    }
  });
});

describe('ConjunctionWarning passes list (Stage B §5.5)', () => {
  const idleProps = { view: { kind: 'idle', run: RUN, selectionCovered: true, top: [C] } as WarningView, simulationMs: Date.parse('2026-10-23T14:00:00Z') };
  it('collapses the passes list to one line until "Show" (Stage B §5.5)', () => {
    setup(idleProps);
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Watch / }).length).toBe(1);
  });

  it('never collapses a warning (Review Focus 2)', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();
    expect(screen.getByText(/Maximum P_c/)).toBeTruthy();
  });

  it('turns the quiet line into the message when a pass arrives, announcing it', () => {
    const idle: WarningView = { kind: 'idle', run: RUN, selectionCovered: true, top: [] };
    const { container, rerender, props } = setup({ view: idle, simulationMs: Date.parse('2026-10-23T14:00:00Z') });
    expect(screen.getByText(/Close-approach warnings cover/)).toBeTruthy();
    expect(screen.queryByText('Close approach')).toBeNull();

    rerender(<ConjunctionWarning {...props} view={{ kind: 'message', run: RUN, pick: { conjunction: C, phase: 'upcoming' } }} simulationMs={T0 - 252_000} />);

    expect(screen.getByText('Close approach')).toBeTruthy();
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain('STARLINK-4158 and PELICAN-6');
  });
});
