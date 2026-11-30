/**
 * Unit tests verifying the built-in base instrument catalog metadata,
 * default string counts, and valid frequency range bounds.
 */
import { describe, expect, it } from 'vitest';

import { BASE_INSTRUMENTS } from './instruments';

describe('BASE_INSTRUMENTS', () => {
  it('contains the three supported base instruments', () => {
    expect(BASE_INSTRUMENTS.map((instrument) => instrument.id)).toEqual([
      'guitar',
      'bass',
      'ukulele',
    ]);
  });

  it('defines the expected instrument metadata', () => {
    expect(BASE_INSTRUMENTS).toEqual([
      {
        id: 'guitar',
        name: 'Guitarra',
        category: 'plucked',
        defaultStringCount: 6,
        frequencyRange: [40, 1500],
        standardTuning: 'E-A-D-G-B-E',
      },
      {
        id: 'bass',
        name: 'Bajo',
        category: 'plucked',
        defaultStringCount: 5,
        frequencyRange: [30, 500],
        standardTuning: 'B-E-A-D-G',
      },
      {
        id: 'ukulele',
        name: 'Ukelele',
        category: 'plucked',
        defaultStringCount: 4,
        frequencyRange: [130, 1500],
        standardTuning: 'G-C-E-A',
      },
    ]);
  });

  it('uses positive integer default string counts', () => {
    for (const instrument of BASE_INSTRUMENTS) {
      expect(Number.isInteger(instrument.defaultStringCount)).toBe(true);
      expect(instrument.defaultStringCount).toBeGreaterThan(0);
    }
  });

  it('uses ordered positive frequency ranges', () => {
    for (const instrument of BASE_INSTRUMENTS) {
      const [minimum, maximum] = instrument.frequencyRange;

      expect(Number.isFinite(minimum)).toBe(true);
      expect(Number.isFinite(maximum)).toBe(true);
      expect(minimum).toBeGreaterThan(0);
      expect(maximum).toBeGreaterThan(minimum);
    }
  });
});
