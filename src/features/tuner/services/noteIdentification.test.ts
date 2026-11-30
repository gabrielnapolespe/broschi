/**
 * Unit tests for `frequencyToNote` and `frequencyToNoteName`, verifying A4=440 Hz and
 * custom reference pitches, sharp/flat cents deviations, and RangeError validation.
 */
import { describe, expect, it } from 'vitest';

import { frequencyToNote, frequencyToNoteName } from './noteIdentification';

describe('frequencyToNote', () => {
  it('identifies A4 at the default 440 Hz reference', () => {
    expect(frequencyToNote(440)).toEqual({
      frequency: 440,
      noteName: 'A',
      octave: 4,
      centsDeviation: 0,
      targetFrequency: 440,
      isSharp: false,
      isFlat: false,
    });
  });

  it.each([
    [82.40688922821748, 'E', 2],
    [261.625565301, 'C', 4],
    [329.627556913, 'E', 4],
  ])('identifies %s Hz as %s in octave %s', (frequency, noteName, octave) => {
    const result = frequencyToNote(frequency);

    expect(result.noteName).toBe(noteName);
    expect(result.octave).toBe(octave);
    expect(result.centsDeviation).toBeCloseTo(0, 5);
  });

  it('calculates positive cents deviation for a sharp frequency', () => {
    const result = frequencyToNote(445);

    expect(result.noteName).toBe('A');
    expect(result.octave).toBe(4);
    expect(result.targetFrequency).toBe(440);
    expect(result.centsDeviation).toBeCloseTo(19.6, 1);
    expect(result.isSharp).toBe(true);
    expect(result.isFlat).toBe(false);
  });

  it('calculates negative cents deviation for a flat frequency', () => {
    const result = frequencyToNote(435);

    expect(result.noteName).toBe('A');
    expect(result.octave).toBe(4);
    expect(result.targetFrequency).toBe(440);
    expect(result.centsDeviation).toBeCloseTo(-19.8, 1);
    expect(result.isSharp).toBe(false);
    expect(result.isFlat).toBe(true);
  });

  it('uses a configurable A4 reference pitch', () => {
    expect(frequencyToNote(432, 432)).toEqual({
      frequency: 432,
      noteName: 'A',
      octave: 4,
      centsDeviation: 0,
      targetFrequency: 432,
      isSharp: false,
      isFlat: false,
    });
    expect(frequencyToNote(216, 432).noteName).toBe('A');
    expect(frequencyToNote(216, 432).octave).toBe(3);
  });

  it.each([-1, 0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects invalid frequency %s',
    (frequency) => {
      expect(() => frequencyToNote(frequency)).toThrow(RangeError);
    },
  );

  it.each([0, -440, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid reference pitch %s',
    (referenceA4) => {
      expect(() => frequencyToNote(440, referenceA4)).toThrow(RangeError);
    },
  );
});

describe('frequencyToNoteName', () => {
  it.each([
    [82.41, 'E2'],
    [110.0, 'A2'],
    [146.83, 'D3'],
    [440.0, 'A4'],
  ])('formats %s Hz as %s', (frequency, noteName) => {
    expect(frequencyToNoteName(frequency)).toBe(noteName);
  });

  it('applies a configurable A4 reference pitch', () => {
    expect(frequencyToNoteName(432, 432)).toBe('A4');
    expect(frequencyToNoteName(447, 432)).toBe('A#4');
    expect(frequencyToNoteName(447, 440)).toBe('A4');
  });

  it.each([-1, 0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects invalid frequency %s',
    (frequency) => {
      expect(() => frequencyToNoteName(frequency)).toThrow(RangeError);
    },
  );

  it.each([0, -440, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid reference pitch %s',
    (referenceA4) => {
      expect(() => frequencyToNoteName(440, referenceA4)).toThrow(RangeError);
    },
  );
});
