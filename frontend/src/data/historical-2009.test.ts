import { describe, expect, it } from 'vitest';
import { propagate, satrecFromOmm } from '@orcas/physics';
import { validateRecord } from './catalog-validate.js';
import {
  HISTORICAL_2009_COSMOS_NORAD,
  HISTORICAL_2009_IRIDIUM_NORAD,
  HISTORICAL_2009_RECORDS,
  HISTORICAL_2009_TCA_MS,
  HISTORICAL_2009_WINDOW_END_MS,
  HISTORICAL_2009_WINDOW_START_MS,
  isHistorical2009Ms,
} from './historical-2009.js';

describe('2009 Iridium 33 / Cosmos 2251 historical pre-event fixture', () => {
  it('validates both real pre-event records at the 2009 collision epoch', () => {
    expect(HISTORICAL_2009_RECORDS).toHaveLength(2);
    for (const raw of HISTORICAL_2009_RECORDS) {
      const res = validateRecord(raw, HISTORICAL_2009_TCA_MS);
      expect(res.ok).toBe(true);
    }
  });

  it('reproduces the ~698 m pre-event closest approach and 11.647 km/s relative speed via real SGP4', () => {
    const iridium = HISTORICAL_2009_RECORDS.find((r) => r.NORAD_CAT_ID === HISTORICAL_2009_IRIDIUM_NORAD)!;
    const cosmos = HISTORICAL_2009_RECORDS.find((r) => r.NORAD_CAT_ID === HISTORICAL_2009_COSMOS_NORAD)!;
    const t = new Date(HISTORICAL_2009_TCA_MS);
    const pI = propagate(satrecFromOmm(iridium), t, iridium.NORAD_CAT_ID);
    const pC = propagate(satrecFromOmm(cosmos), t, cosmos.NORAD_CAT_ID);

    const missKm = Math.hypot(
      pI.positionEciKm.x - pC.positionEciKm.x,
      pI.positionEciKm.y - pC.positionEciKm.y,
      pI.positionEciKm.z - pC.positionEciKm.z,
    );
    const relSpeedKmS = Math.hypot(
      pI.velocityEciKmS.x - pC.velocityEciKmS.x,
      pI.velocityEciKmS.y - pC.velocityEciKmS.y,
      pI.velocityEciKmS.z - pC.velocityEciKmS.z,
    );
    expect(missKm * 1000).toBeGreaterThan(690);
    expect(missKm * 1000).toBeLessThan(706);
    expect(relSpeedKmS).toBeCloseTo(11.647, 2);
  });

  it('recognises instants inside the 30-minute 2009 replay window and rejects others', () => {
    expect(isHistorical2009Ms(HISTORICAL_2009_TCA_MS)).toBe(true);
    expect(isHistorical2009Ms(HISTORICAL_2009_WINDOW_START_MS)).toBe(true);
    expect(isHistorical2009Ms(HISTORICAL_2009_WINDOW_END_MS)).toBe(true);
    expect(isHistorical2009Ms(Date.now())).toBe(false);
    expect(isHistorical2009Ms(null)).toBe(false);
  });
});
