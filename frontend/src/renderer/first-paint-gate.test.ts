import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFirstPaintDone, markFirstPaint, resetFirstPaintForTest, whenAfterFirstPaint } from './first-paint-gate.js';

describe('first-paint-gate', () => {
  beforeEach(() => {
    resetFirstPaintForTest();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetFirstPaintForTest();
  });

  it('defers callbacks until markFirstPaint is called, then runs immediately for later callers', () => {
    const first = vi.fn();
    whenAfterFirstPaint(first);
    expect(isFirstPaintDone()).toBe(false);
    expect(first).not.toHaveBeenCalled();

    markFirstPaint();
    expect(isFirstPaintDone()).toBe(true);
    vi.runAllTimers();
    expect(first).toHaveBeenCalledTimes(1);

    const second = vi.fn();
    whenAfterFirstPaint(second);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('runs immediately when immediate=true and cancels cleanly when disposed before paint', () => {
    const immediate = vi.fn();
    whenAfterFirstPaint(immediate, true);
    expect(immediate).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    const cancel = whenAfterFirstPaint(cancelled);
    cancel();
    markFirstPaint();
    vi.runAllTimers();
    expect(cancelled).not.toHaveBeenCalled();
  });

  it('falls back after timeout if WebGL never commits a frame', () => {
    const cb = vi.fn();
    whenAfterFirstPaint(cb);
    vi.advanceTimersByTime(300);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
