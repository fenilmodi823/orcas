import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingSequence } from './LandingSequence.js';
import { resetLandingSequenceForTests } from './landing-timeline.js';
import { useCameraStatus } from '../renderer/camera/camera-status.js';

function mockReducedMotion(matches: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

beforeEach(() => {
  resetLandingSequenceForTests();
  mockReducedMotion(false);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LandingSequence', () => {
  it('shows the skip control immediately, unanimated, from the first frame', () => {
    render(<LandingSequence />);

    const skip = screen.getByRole('button', { name: 'Skip intro animation' });
    expect(skip.hasAttribute('data-dismissed')).toBe(false);
  });

  it('skip jumps straight to done and calls onDone', () => {
    const onDone = vi.fn();
    render(<LandingSequence onDone={onDone} />);

    fireEvent.click(screen.getByRole('button', { name: 'Skip intro animation' }));

    expect(onDone).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Skip intro animation' }).hasAttribute('data-dismissed')).toBe(true);
  });

  it('takes the faded skip control out of the tab order once dismissed (UI audit B.30)', () => {
    render(<LandingSequence />);
    const skip = screen.getByRole('button', { name: 'Skip intro animation' });
    expect(skip.hasAttribute('inert')).toBe(false);

    fireEvent.click(skip);

    expect(skip.hasAttribute('inert')).toBe(true);
  });

  it('runs breach, ping and settle to done at 2.8s and never beyond it', () => {
    const onDone = vi.fn();
    const { container } = render(<LandingSequence onDone={onDone} />);
    const root = container.firstElementChild as HTMLElement;

    expect(root.dataset.phase).toBe('ring');
    act(() => vi.advanceTimersByTime(1200));
    expect(root.dataset.phase).toBe('ping');
    // Every beat reached so far stays set, so the CSS never replays one.
    expect(['ring', 'surface', 'waves', 'ping'].every((beat) => root.hasAttribute(`data-${beat}`))).toBe(true);
    expect(root.hasAttribute('data-wordmark')).toBe(false);
    expect(onDone).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1600)); // total 2800ms
    expect(root.dataset.phase).toBe('done');
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('shows no invented percentage (Stage B 4.5)', () => {
    const { container } = render(<LandingSequence />);
    expect(container.querySelector('.landing-sequence__readout')).toBeNull();
    expect(container.textContent).not.toMatch(/Establishing link/);
  });

  it('fades the backdrop from settle but blocks pointers until done (Stage B 4.5)', () => {
    const { container } = render(<LandingSequence />);
    const backdrop = container.querySelector('.landing-sequence__backdrop') as HTMLElement;

    act(() => vi.advanceTimersByTime(2100));
    expect(backdrop.hasAttribute('data-fading')).toBe(false);
    act(() => vi.advanceTimersByTime(100)); // 2200ms: settle
    expect(backdrop.hasAttribute('data-fading')).toBe(true);
    expect(backdrop.hasAttribute('data-dismissed')).toBe(false);
    act(() => vi.advanceTimersByTime(600)); // 2800ms: done
    expect(backdrop.hasAttribute('data-dismissed')).toBe(true);
  });

  it('renders twelve decorative dots', () => {
    const { container } = render(<LandingSequence />);

    expect(container.querySelectorAll('.landing-sequence__ping')).toHaveLength(2);
    expect(container.querySelectorAll('.landing-sequence__dot')).toHaveLength(12);
  });

  it('prefers-reduced-motion renders no backdrop or skip control and finishes in ~300ms', () => {
    mockReducedMotion(true);
    const onDone = vi.fn();
    render(<LandingSequence onDone={onDone} />);

    expect(screen.queryByRole('button', { name: 'Skip intro animation' })).toBeNull();
    expect(onDone).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(300));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('does not replay once this session has already played it', () => {
    mockReducedMotion(true);
    const first = vi.fn();
    render(<LandingSequence onDone={first} />);
    act(() => vi.advanceTimersByTime(300));
    expect(first).toHaveBeenCalledOnce();

    const second = vi.fn();
    render(<LandingSequence onDone={second} />);

    expect(screen.queryByRole('button', { name: 'Skip intro animation' })).toBeNull();
    expect(second).toHaveBeenCalledOnce();
  });

  it('makes the brand a button back to the Earth, live only once settled', () => {
    render(<LandingSequence />);
    const logo = screen.getByRole('button', { name: 'ORCAS: back to the Earth' }) as HTMLButtonElement;
    const before = useCameraStatus.getState().earthRequests;

    expect(logo.disabled).toBe(true);
    fireEvent.click(logo);
    expect(useCameraStatus.getState().earthRequests).toBe(before);

    act(() => vi.advanceTimersByTime(2200));
    expect(logo.disabled).toBe(false);
    fireEvent.click(logo);
    expect(useCameraStatus.getState().earthRequests).toBe(before + 1);
  });
});
