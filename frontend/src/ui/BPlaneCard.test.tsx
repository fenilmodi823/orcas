import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  HISTORICAL_2009_COSMOS_NORAD,
  HISTORICAL_2009_IRIDIUM_NORAD,
  HISTORICAL_2009_RECORDS,
  HISTORICAL_2009_TCA_MS,
} from '../data/historical-2009.js';
import { BPlaneCard } from './BPlaneCard.js';

describe('BPlaneCard', () => {
  it('renders the 2009 Iridium–Cosmos B-plane cross-section with provenance caption and geometry', () => {
    const { container } = render(
      <BPlaneCard
        primaryOmm={HISTORICAL_2009_RECORDS[0]!}
        secondaryOmm={HISTORICAL_2009_RECORDS[1]!}
        primaryNorad={HISTORICAL_2009_IRIDIUM_NORAD}
        secondaryNorad={HISTORICAL_2009_COSMOS_NORAD}
        tcaMs={HISTORICAL_2009_TCA_MS}
      />,
    );

    const svg = screen.getByRole('img', { name: /B-plane encounter cross-section/i });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(screen.getByText(/Closing angle/i)).toBeTruthy();
    expect(
      screen.getByText('Worst-case 3:1 aspect-ratio upper-bound ellipse (public GP carries no covariance)'),
    ).toBeTruthy();

    const ellipse = svg.querySelector('ellipse');
    expect(ellipse).not.toBeNull();
    expect(Number(ellipse?.getAttribute('rx'))).toBeGreaterThan(0);
    expect(Number(ellipse?.getAttribute('ry'))).toBeGreaterThan(0);
    expect(ellipse?.getAttribute('transform')).toMatch(/^rotate\(/);

    const missLine = container.querySelector('line.bplane-card__miss');
    expect(missLine).not.toBeNull();
    expect(missLine?.getAttribute('x1')).toBe('76');
    expect(missLine?.getAttribute('y1')).toBe('76');

    expect(screen.getByText(/km\/s/)).toBeTruthy();
    expect(screen.getByText('HBR')).toBeTruthy();
    expect(screen.getByText('20 m')).toBeTruthy();
  });

  it('returns null when propagation fails for malformed elements', () => {
    const badOmm = {
      ...HISTORICAL_2009_RECORDS[0]!,
      EPOCH: 'not-a-date',
      MEAN_MOTION: Number.NaN,
    };
    const { container } = render(
      <BPlaneCard
        primaryOmm={badOmm}
        secondaryOmm={HISTORICAL_2009_RECORDS[1]!}
        primaryNorad={HISTORICAL_2009_IRIDIUM_NORAD}
        secondaryNorad={HISTORICAL_2009_COSMOS_NORAD}
        tcaMs={HISTORICAL_2009_TCA_MS}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});
