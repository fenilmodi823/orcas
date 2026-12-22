import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CreditLine } from './CreditLine.js';

describe('CreditLine (UI audit B.30)', () => {
  const required = 'Orbital data: Space-Track.org (18th Space Defense Squadron). Stars: ESA/Gaia/DPAC.';
  const sources = ['Sun and planets: JPL DE421.', 'Lagrange points: computed, not observed.'];

  it('always shows the attributions the data terms require', () => {
    render(<CreditLine required={required} sources={sources} />);

    expect(screen.getByText(required)).toBeTruthy();
  });

  it('keeps every other credit, word for word, behind a Sources control that starts closed', () => {
    render(<CreditLine required={required} sources={sources} />);
    const details = screen.getByText('Sources').closest('details');

    expect(details?.open).toBe(false);
    for (const credit of sources) expect(details?.textContent).toContain(credit);
  });

  it('links to the ORCAS page on the portfolio, in a new tab', () => {
    render(<CreditLine required={required} sources={sources} />);
    const link = screen.getByRole('link', { name: 'About ORCAS' });

    expect(link.getAttribute('href')).toBe('https://orcas-portfolio.vercel.app/projects/orcas');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');
  });

  it('opens on the Sources control and closes from the modal Close button', () => {
    render(<CreditLine required={required} sources={sources} />);
    const summary = screen.getByText('Sources');

    fireEvent.click(summary);
    expect(summary.closest('details')?.open).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Data and 3D model sources' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close sources' }));
    expect(summary.closest('details')?.open).toBe(false);
  });
});
