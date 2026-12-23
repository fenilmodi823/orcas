import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ObjectAbout } from './ObjectAbout.js';

describe('ObjectAbout', () => {
  it('renders nothing when about is null', () => {
    const { container } = render(<ObjectAbout about={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the sourced description inside an About landmark', () => {
    render(
      <ObjectAbout
        about={{
          text: 'The International Space Station orbits Earth in low Earth orbit.',
          source: 'NASA',
        }}
      />,
    );

    const section = screen.getByRole('region', { name: 'About' });
    expect(section.classList.contains('object-about')).toBe(true);
    expect(screen.getByText('The International Space Station orbits Earth in low Earth orbit.')).toBeTruthy();
    expect(screen.getByText('Source: NASA')).toBeTruthy();
  });

  it('uses only design tokens in ObjectAbout.css with zero colour literals', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/ui/ObjectAbout.css'), 'utf8');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\brgba?\s*\(/i);
    expect(css).not.toMatch(/\bhsla?\s*\(/i);
    expect(css).toContain('border-top: 1px solid var(--rule)');
    expect(css).toContain('max-width: 64ch');
  });
});
