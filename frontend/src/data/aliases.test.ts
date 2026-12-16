import { describe, expect, it } from 'vitest';
import { ALIASES } from './aliases.js';
import { isBodyId } from '../renderer/solar/bodies.js';

describe('ALIASES', () => {
  it('every key is a NORAD digit string or a known body ID', () => {
    expect(ALIASES.size).toBeGreaterThan(0);
    for (const [key, names] of ALIASES) {
      expect(/^\d+$/.test(key) || isBodyId(key), key).toBe(true);
      expect(names.length, key).toBeGreaterThan(0);
    }
  });
});
