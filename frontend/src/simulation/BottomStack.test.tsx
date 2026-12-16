import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getChromeRect } from '../state/chrome-rects.js';
import { BottomStack } from './BottomStack.js';

describe('BottomStack (Fix 2)', () => {
  afterEach(() => document.body.replaceChildren());
  it('holds the dock and the credit in one centred column, the legend outside it', () => {
    const { container } = render(<main className="simulation"><BottomStack dock={<p>dock</p>} credit={<p>credit</p>} /></main>);
    const centre = container.querySelector('.simulation__centre');
    expect(centre?.querySelector('.simulation__dock')?.textContent).toBe('dock');
    expect(centre?.textContent).toContain('credit');
    expect(centre?.querySelector('.simulation__legend')).toBeNull();
    expect(container.querySelector('.simulation__legend')).not.toBeNull();
  });
  it('registers the column and the legend as chrome', () => {
    render(<main className="simulation"><BottomStack dock={null} credit={null} /></main>);
    expect(getChromeRect('bottom')).toBeDefined();
    expect(getChromeRect('legend')).toBeDefined();
  });
});
