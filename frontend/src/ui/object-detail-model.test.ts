import { describe, expect, it } from 'vitest';
import { satrecFromOmm } from '@orcas/physics';
import { ObjType } from '../data/catalog-types.js';
import { apsidesKm, buildDetailGroups, periodMinutes } from './object-detail-model.js';
import { makeTestCatalog } from '../simulation/test-fixtures.js';

const { objects } = makeTestCatalog(1);
const leo = objects[0];
const satrec = satrecFromOmm(leo.record);
const EPOCH = leo.epochMs;

function field(groups: ReturnType<typeof buildDetailGroups>, group: string, label: string) {
  return groups.find((g) => g.id === group)?.fields.find((f) => f.label === label)?.value;
}

describe('orbit derivations', () => {
  it('gives a ~92.9 min period for 15.5 rev/day, the ISS band', () => {
    expect(periodMinutes(15.5)).toBeCloseTo(92.903, 3);
  });

  it('puts a geostationary mean motion at the textbook 35,786 km', () => {
    // 1.00273791 rev/day is one sidereal day per revolution.
    const { apogeeKm, perigeeKm } = apsidesKm(1.00273791, 0);

    expect(apogeeKm).toBeCloseTo(35786, -1);
    expect(perigeeKm).toBeCloseTo(apogeeKm, 6);
  });

  it('separates apogee and perigee by the eccentricity', () => {
    const { apogeeKm, perigeeKm } = apsidesKm(15.5, 0.0005);

    // The ISS band: roughly 415 x 422 km.
    expect(perigeeKm).toBeGreaterThan(410);
    expect(apogeeKm).toBeLessThan(425);
    expect(apogeeKm).toBeGreaterThan(perigeeKm);
  });
});

const textLabels = (groups: readonly { fields: readonly { label: string; text?: boolean }[] }[]) =>
  groups.flatMap((g) => g.fields.filter((f) => f.text).map((f) => f.label));

describe('buildDetailGroups', () => {
  it('marks its words as text and leaves its data mono (Design.md §4, UI audit B.30)', () => {
    expect(textLabels(buildDetailGroups(leo, satrec, EPOCH, EPOCH))).toEqual(['Type', 'Orbit class', 'Source', 'Coverage']);
  });

  it('orders the groups as the brief does: identity, kinematics, orbit, provenance', () => {
    const groups = buildDetailGroups(leo, satrec, EPOCH, EPOCH);

    expect(groups.map((g) => g.id)).toEqual(['identity', 'kinematics', 'orbit', 'provenance']);
  });

  it('collapses a group with no data instead of showing blanks', () => {
    const groups = buildDetailGroups(leo, null, EPOCH, EPOCH);

    expect(groups.map((g) => g.id)).not.toContain('kinematics');
  });

  it('evaluates kinematics at the simulated instant, within the orbit it belongs to', () => {
    const groups = buildDetailGroups(leo, satrec, EPOCH + 20 * 60_000, EPOCH);
    const lat = field(groups, 'kinematics', 'Latitude') as number;
    const alt = field(groups, 'kinematics', 'Altitude') as number;

    // A 51.6-degree orbit never reaches latitudes beyond its inclination.
    expect(Math.abs(lat)).toBeLessThanOrEqual(51.6 + 0.2);
    expect(alt).toBeGreaterThan(300);
    expect(alt).toBeLessThan(500);
  });

  it('always shows the element-set epoch, and says so when it is published ahead', () => {
    const groups = buildDetailGroups(leo, satrec, EPOCH, EPOCH - 3_600_000);

    expect(field(groups, 'provenance', 'Element-set epoch')).toBe('2026-01-01 05:30:00 IST (00:00:00 UTC)');
    expect(field(groups, 'provenance', 'Age')).toBe('published ahead of now');
  });

  it('says whether the simulated time is inside the element set’s coverage, and gives the window when not', () => {
    // LEO: trusted 3 days before its epoch to 5 days after (simulation/coverage.ts).
    const inside = buildDetailGroups(leo, satrec, EPOCH, EPOCH);
    expect(field(inside, 'provenance', 'Coverage')).toBe('Inside its trusted window');

    const sixDaysOn = EPOCH + 6 * 86_400_000;
    const outside = buildDetailGroups(leo, satrec, sixDaysOn, EPOCH);
    expect(field(outside, 'provenance', 'Coverage')).toBe('Outside — extrapolated');
    expect(outside.find((g) => g.id === 'provenance')?.note).toBe(
      'This element set is trusted from 2025-12-29 05:30:00 IST (00:00:00 UTC) to 2026-01-06 05:30:00 IST (00:00:00 UTC). ' +
        'Positions outside that window are SGP4 extrapolation, not a forecast.',
    );
  });

  it('leaves the conjunction group to conjunction-detail.ts', () => {
    expect(buildDetailGroups(leo, satrec, EPOCH, EPOCH).map((g) => g.id)).not.toContain('conjunction');
  });

  // Carried over from the M1.7a review's defect (d): re-parsing record.EPOCH
  // turned the backend's '…+00:00' offset form into an Invalid Date, whose
  // toISOString() threw and tore down the whole route when the dock expanded.
  // The model reads the validated epochMs and never re-derives it.
  it('renders the epoch from the validated epochMs, whatever form record.EPOCH takes', () => {
    const offsetForm = { ...leo, record: { ...leo.record, EPOCH: '2026-01-01T00:00:00.000000+00:00' } };

    expect(() => buildDetailGroups(offsetForm, satrec, EPOCH, EPOCH)).not.toThrow();
    expect(field(buildDetailGroups(offsetForm, satrec, EPOCH, EPOCH), 'provenance', 'Element-set epoch')).toBe(
      '2026-01-01 05:30:00 IST (00:00:00 UTC)',
    );
  });

  it('appends decoded SATCAT identity fields and note when present, keeping dates and RCS mono', () => {
    const enriched = {
      ...leo,
      opsStatusCode: '+',
      owner: 'US',
      launchDate: '1998-11-20',
      launchSite: 'TYMSC',
      rcsM2: 402.8,
    };
    const groups = buildDetailGroups(enriched, satrec, EPOCH, EPOCH);
    const identity = groups.find((g) => g.id === 'identity');

    expect(identity?.fields).toEqual([
      { label: 'NORAD ID', value: enriched.norad },
      { label: 'International designator', value: enriched.objectId },
      { label: 'Type', value: 'Payload', text: true },
      { label: 'Orbit class', value: 'LEO', text: true },
      { label: 'Status', value: 'Operational', text: true },
      { label: 'Owner', value: 'United States (US)', text: true },
      { label: 'Launched', value: '1998-11-20' },
      { label: 'Launch site', value: 'Baikonur Cosmodrome, Kazakhstan', text: true, wide: true },
      { label: 'Radar cross-section', value: 402.8, unit: 'm²', precision: 2 },
    ]);
    expect(identity?.note).toBe('Identity metadata: CelesTrak SATCAT.');
    expect(textLabels(groups)).toEqual(['Type', 'Orbit class', 'Status', 'Owner', 'Launch site', 'Source', 'Coverage']);
  });

  it('uses precision 3 for small radar cross-sections under 1 m²', () => {
    const smallRcs = { ...leo, rcsM2: 0.125 };
    const identity = buildDetailGroups(smallRcs, satrec, EPOCH, EPOCH).find((g) => g.id === 'identity');
    expect(identity?.fields.find((f) => f.label === 'Radar cross-section')).toEqual({
      label: 'Radar cross-section',
      value: 0.125,
      unit: 'm²',
      precision: 3,
    });
  });

  it('attaches an honest analyst-object note for unassigned TBA or UNKNOWN objects', () => {
    const tba = { ...leo, name: 'TBA - TO BE ASSIGNED', objectId: 'UNKNOWN', type: ObjType.Unknown };
    const identity = buildDetailGroups(tba, satrec, EPOCH, EPOCH).find((g) => g.id === 'identity');
    expect(identity?.note).toBe('Unassigned Space-Track analyst object; pending public SATCAT identification.');
  });
});

