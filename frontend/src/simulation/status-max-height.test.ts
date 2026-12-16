import { describe, expect, it } from 'vitest';
import { statusMaxHeight } from './status-max-height.js';

const win = { top: 16, left: 1488, right: 1904 };

describe('the status window stops above whatever is under it', () => {
  it('stops 8 px above the legend when the legend is in its column', () => {
    expect(statusMaxHeight(win, [{ top: 655, left: 1696, right: 1904 }], 8, 1080)).toBe(655 - 8 - 16);
  });
  it('ignores a rectangle that is not under it', () => {
    expect(statusMaxHeight(win, [{ top: 757, left: 597, right: 1477 }], 8, 1080)).toBe(1080 - 16 - 16);
  });
  it('takes the highest of several', () => {
    expect(statusMaxHeight(win, [{ top: 700, left: 1400, right: 1900 }, { top: 655, left: 1696, right: 1904 }], 8, 1080)).toBe(631);
  });
  it('is never negative', () => {
    // 20 - 8 = 12 is above the window's own top (16): clamped to 0.
    expect(statusMaxHeight(win, [{ top: 20, left: 1500, right: 1600 }], 8, 1080)).toBe(0);
  });
});
