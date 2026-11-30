/**
 * Unit tests verifying the 14 canonical built-in tuning presets, their string counts,
 * ID/order uniqueness, validation invariants, and exact equal-temperament frequencies.
 */
import { describe, expect, it } from 'vitest';
import { validateTuningConfig } from '../types';
import { DEFAULT_TUNINGS, DEFAULT_TUNING_IDS } from './defaultTunings';

const EXPECTED_CONFIG_IDS = [
  'guitar-standard',
  'guitar-half-step-down',
  'guitar-whole-step-down',
  'guitar-drop-d',
  'guitar-open-g',
  'guitar-open-d',
  'guitar-dadgad',
  'bass-standard-4-string',
  'bass-drop-d',
  'bass-half-step-down',
  'bass-whole-step-down',
  'bass-standard-5-string',
  'ukulele-standard-high-g',
  'ukulele-low-g',
] as const;

const EXPECTED_FREQUENCIES: Record<(typeof EXPECTED_CONFIG_IDS)[number], number[]> = {
  'guitar-standard': [82.41, 110.0, 146.83, 196.0, 246.94, 329.63],
  'guitar-half-step-down': [77.78, 103.83, 138.59, 185.0, 233.08, 311.13],
  'guitar-whole-step-down': [73.42, 98.0, 130.81, 174.61, 220.0, 293.66],
  'guitar-drop-d': [73.42, 110.0, 146.83, 196.0, 246.94, 329.63],
  'guitar-open-g': [73.42, 98.0, 146.83, 196.0, 246.94, 293.66],
  'guitar-open-d': [73.42, 110.0, 146.83, 185.0, 220.0, 293.66],
  'guitar-dadgad': [73.42, 110.0, 146.83, 196.0, 220.0, 293.66],
  'bass-standard-4-string': [41.2, 55.0, 73.42, 98.0],
  'bass-drop-d': [36.71, 55.0, 73.42, 98.0],
  'bass-half-step-down': [38.89, 51.91, 69.3, 92.5],
  'bass-whole-step-down': [36.71, 49.0, 65.41, 87.31],
  'bass-standard-5-string': [30.87, 41.2, 55.0, 73.42, 98.0],
  'ukulele-standard-high-g': [392.0, 261.63, 329.63, 440.0],
  'ukulele-low-g': [196.0, 261.63, 329.63, 440.0],
};

describe('DEFAULT_TUNINGS', () => {
  it('contains the 14 canonical protected default configurations', () => {
    expect(DEFAULT_TUNINGS).toHaveLength(14);
    expect(DEFAULT_TUNINGS.map(({ id }) => id)).toEqual(EXPECTED_CONFIG_IDS);

    for (const config of DEFAULT_TUNINGS) {
      expect(['guitar', 'bass', 'ukulele']).toContain(config.instrumentId);
      expect(config.type).toBe('default');
      expect(config.isProtected).toBe(true);
      expect(validateTuningConfig(config)).toEqual([]);
    }
  });

  it('uses the string count defined by each instrument variant', () => {
    const stringCounts = new Map(
      DEFAULT_TUNINGS.map((config) => [config.id, config.strings.length]),
    );

    for (const id of EXPECTED_CONFIG_IDS.slice(0, 7)) {
      expect(stringCounts.get(id)).toBe(6);
    }

    expect(stringCounts.get('bass-standard-4-string')).toBe(4);
    expect(stringCounts.get('bass-drop-d')).toBe(4);
    expect(stringCounts.get('bass-half-step-down')).toBe(4);
    expect(stringCounts.get('bass-whole-step-down')).toBe(4);
    expect(stringCounts.get('bass-standard-5-string')).toBe(5);
    expect(stringCounts.get('ukulele-standard-high-g')).toBe(4);
    expect(stringCounts.get('ukulele-low-g')).toBe(4);
  });

  it('keeps configuration IDs, string IDs, and string orders unique and contiguous', () => {
    const configIds = DEFAULT_TUNINGS.map(({ id }) => id);
    const stringIds = DEFAULT_TUNINGS.flatMap((config) =>
      config.strings.map(({ id }) => id),
    );

    expect(new Set(configIds).size).toBe(configIds.length);
    expect(new Set(stringIds).size).toBe(stringIds.length);

    for (const config of DEFAULT_TUNINGS) {
      expect(config.strings.map(({ order }) => order)).toEqual(
        config.strings.map((_, index) => index),
      );
    }
  });

  it('uses finite positive frequencies and neutral string labels', () => {
    for (const config of DEFAULT_TUNINGS) {
      for (const [index, tuningString] of config.strings.entries()) {
        expect(Number.isFinite(tuningString.targetFrequency)).toBe(true);
        expect(tuningString.targetFrequency).toBeGreaterThan(0);
        expect(tuningString.label).toBe(`String ${index + 1}`);
        expect(tuningString.customNoteName).toBeUndefined();
      }
    }
  });

  it('indexes exactly the canonical protected configuration IDs', () => {
    expect([...DEFAULT_TUNING_IDS]).toEqual(EXPECTED_CONFIG_IDS);
  });

  it.each(EXPECTED_CONFIG_IDS)(
    'generates the exact target frequencies for %s',
    (configId) => {
      const config = DEFAULT_TUNINGS.find(({ id }) => id === configId);

      expect(config).toBeDefined();
      expect(config?.strings.map(({ targetFrequency }) => targetFrequency)).toEqual(
        EXPECTED_FREQUENCIES[configId],
      );
    },
  );
});
