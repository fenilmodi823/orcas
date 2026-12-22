import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WarningView } from '../ui/use-conjunction-warning.js';

let reportKind: ((kind: WarningView['kind']) => void) | undefined;
vi.mock('./SimulationWarning.js', () => ({
  SimulationWarning: (props: { onKind?: (k: WarningView['kind']) => void }) => {
    reportKind = props.onKind;
    return <p>warning</p>;
  },
}));
const { StatusWindow } = await import('./StatusWindow.js');

const provenance = { medianEpochMs: Date.UTC(2026, 10, 17, 2, 28, 22), nowMs: Date.UTC(2026, 10, 17, 14, 0, 0) };
const props = { scene: {} as never, provenance: provenance as never, replay: {} as never, requestView: async () => true, stale: false };

describe('StatusWindow (Fix 3)', () => {
  it('holds the epoch first, then the close-approach section, in one surface', () => {
    const { container } = render(<StatusWindow {...props} />);
    const surface = container.querySelector('.status-window__surface');
    const sections = surface?.querySelectorAll('section');
    expect(sections?.[0].getAttribute('aria-label')).toBe('Orbit data');
    expect(sections?.[0].querySelector('.status-pill')).not.toBeNull();
    expect(sections?.[1].getAttribute('aria-label')).toBe('Close approaches');
    expect(sections?.[1].textContent).toContain('warning');
  });
  it('marks itself critical while a pass is due, and only then', () => {
    const { container } = render(<StatusWindow {...props} />);
    const root = container.querySelector('.status-window');
    act(() => reportKind?.('message'));
    expect(root?.hasAttribute('data-critical')).toBe(true);
    act(() => reportKind?.('idle'));
    expect(root?.hasAttribute('data-critical')).toBe(false);
  });
  it('chip announces a due pass, once, for a closed phone sheet', () => {
    const { container, rerender } = render(<StatusWindow {...props} />);
    const live = container.querySelector('.status-window > [aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(live?.closest('button')).toBeNull();
    expect(live?.textContent).toBe('');
    act(() => reportKind?.('message'));
    expect(screen.getByText('Close approach', { selector: '.status-window__chip *' })).toBeTruthy();
    expect(live?.textContent).toBe('Close approach due');
    act(() => reportKind?.('message'));
    rerender(<StatusWindow {...props} />);
    expect(container.querySelector('.status-window > [aria-live="polite"]')).toBe(live);
    expect(live?.textContent).toBe('Close approach due');
  });
  it('opens and closes from the chip (phones), returning focus to the chip and intercepting Escape', () => {
    const { container } = render(<StatusWindow {...props} />);
    const chip = container.querySelector<HTMLButtonElement>('.status-window__chip')!;
    expect(chip.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(chip);
    expect(container.querySelector('.status-window')?.hasAttribute('data-open')).toBe(true);
    const closeBtn = screen.getByRole('button', { name: 'Close orbit data and close approaches' });
    closeBtn.focus();
    fireEvent.click(closeBtn);
    expect(container.querySelector('.status-window')?.hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(chip);

    // Reopen and verify Escape closes the status sheet first without reaching bubble listeners underneath.
    fireEvent.click(chip);
    const bubbleEscape = vi.fn();
    window.addEventListener('keydown', bubbleEscape);
    try {
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(container.querySelector('.status-window')?.hasAttribute('data-open')).toBe(false);
      expect(document.activeElement).toBe(chip);
      expect(bubbleEscape).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', bubbleEscape);
    }
  });

  it('starts collapsed on desktop and expands via the Passes toggle button', () => {
    const { container } = render(<StatusWindow {...props} />);
    const root = container.querySelector('.status-window')!;
    expect(root.hasAttribute('data-desktop-collapsed')).toBe(true);

    const toggle = screen.getByRole('button', { name: /Expand close approaches and replay/i });
    fireEvent.click(toggle);
    expect(root.hasAttribute('data-desktop-collapsed')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Collapse close approaches and replay/i }));
    expect(root.hasAttribute('data-desktop-collapsed')).toBe(true);
  });
});
