import { describe, expect, it } from 'vitest';
import { snapAfterDrag } from './sheet-drag.js';

describe('where a dragged sheet comes to rest', () => {
  it('opens when dragged up past the threshold', () => expect(snapAfterDrag('peek', -60)).toBe('full'));
  it('closes to peek when dragged down past it', () => expect(snapAfterDrag('full', 60)).toBe('peek'));
  it('stays put under the threshold (a tap or a wobble)', () => {
    expect(snapAfterDrag('peek', -20)).toBe('peek');
    expect(snapAfterDrag('full', 47)).toBe('full');
  });
  it('ignores a drag the wrong way', () => {
    expect(snapAfterDrag('peek', 200)).toBe('peek');
    expect(snapAfterDrag('full', -200)).toBe('full');
  });
});
