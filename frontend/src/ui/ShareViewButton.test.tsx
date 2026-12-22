import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShareViewButton } from './ShareViewButton.js';

describe('ShareViewButton', () => {
  it('copies the current page URL to the clipboard and shows Copied feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<ShareViewButton />);
    const btn = screen.getByRole('button', { name: /Copy shareable link/i });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(window.location.href);
      expect(screen.getByText('Copied')).toBeTruthy();
    });
  });
});
