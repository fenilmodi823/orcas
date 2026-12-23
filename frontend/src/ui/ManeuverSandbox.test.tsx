import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HISTORICAL_2009_RECORDS, HISTORICAL_2009_TCA_MS } from '../data/historical-2009.js';
import { useManeuverStore } from '../state/maneuver-store.js';
import { ManeuverSandbox } from './ManeuverSandbox.js';

describe('ManeuverSandbox', () => {
  it('opens on demand, recomputes miss & max Pc below 1e-4 on a burn, and publishes the 3D arc', () => {
    useManeuverStore.getState().setDeflectedArc(null);
    const [iridium, cosmos] = HISTORICAL_2009_RECORDS;
    render(
      <ManeuverSandbox
        primaryName="IRIDIUM 33"
        secondaryName="COSMOS 2251"
        primaryOmm={iridium!}
        secondaryOmm={cosmos!}
        nominalTcaMs={HISTORICAL_2009_TCA_MS}
      />,
    );

    const summary = screen.getByText(/Avoidance maneuver/i);
    fireEvent.click(summary);
    const details = summary.closest('details')!;
    details.open = true;
    fireEvent(details, new Event('toggle'));

    // Nominal 2009 encounter is above 10^-4 threshold and has no deflected arc yet.
    expect(screen.getByText(/Above 10⁻⁴ threshold/i)).toBeTruthy();
    expect(useManeuverStore.getState().deflectedArcJ2000Km).toBeNull();

    // Dial -0.05 m/s retrograde 3 orbits prior -> opens miss > 2.1 km and drops max P_c below 10^-4.
    const alongSlider = screen.getByLabelText('Along-track delta-v in metres per second');
    fireEvent.change(alongSlider, { target: { value: '-0.05' } });

    expect(screen.getByText(/Below 10⁻⁴ threshold/i)).toBeTruthy();
    const arc = useManeuverStore.getState().deflectedArcJ2000Km;
    expect(arc).not.toBeNull();
    expect(arc!.length).toBeGreaterThan(100);

    // Reset clears the burn and removes the 3D arc.
    fireEvent.click(screen.getByRole('button', { name: /Reset Δv/i }));
    expect(screen.getByText(/Above 10⁻⁴ threshold/i)).toBeTruthy();
    expect(useManeuverStore.getState().deflectedArcJ2000Km).toBeNull();

    // 1-click Safe burn preset applies -0.05 m/s and drops below threshold; fine stepper nudges by 0.01 m/s.
    fireEvent.click(screen.getByRole('button', { name: /Safe burn/i }));
    expect(screen.getByText(/Below 10⁻⁴ threshold/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Decrease Along-track delta-v by 0.01 m\/s/i }));
    expect(screen.getByText('-0.06 m/s')).toBeTruthy();
  });
});
