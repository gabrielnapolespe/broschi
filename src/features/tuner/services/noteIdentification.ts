/**
 * Pitch-to-note conversion utilities mapping frequencies (Hz) to 12-tone equal-temperament
 * chromatic note names, scientific octaves, and signed cents deviation.
 */
import type { NoteInfo } from '../types';

const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

const A4_MIDI_NOTE = 69;
const SEMITONES_PER_OCTAVE = 12;

/**
 * Identifies the nearest 12-TET chromatic note and signed cents deviation for a frequency.
 *
 * @param frequency - Positive finite frequency in Hz.
 * @param referenceA4 - Concert A4 reference pitch in Hz (defaults to `440`).
 * @returns Structured note metadata including target frequency and signed cents offset.
 * @throws {RangeError} When `frequency` or `referenceA4` is not finite and greater than zero.
 */
export function frequencyToNote(
  frequency: number,
  referenceA4 = 440,
): NoteInfo {
  if (!Number.isFinite(frequency) || frequency <= 0) {
    throw new RangeError('Frequency must be finite and greater than zero');
  }

  if (!Number.isFinite(referenceA4) || referenceA4 <= 0) {
    throw new RangeError('Reference pitch must be finite and greater than zero');
  }

  const midiNote = A4_MIDI_NOTE + SEMITONES_PER_OCTAVE * Math.log2(frequency / referenceA4);
  const nearestMidiNote = Math.round(midiNote);
  // Double-modulo wraps negative MIDI values cleanly into [0, 11] for sub-C-1 frequencies.
  const noteIndex = ((nearestMidiNote % SEMITONES_PER_OCTAVE) + SEMITONES_PER_OCTAVE) % SEMITONES_PER_OCTAVE;
  const octave = Math.floor(nearestMidiNote / SEMITONES_PER_OCTAVE) - 1;
  const targetFrequency =
    referenceA4 *
    2 ** ((nearestMidiNote - A4_MIDI_NOTE) / SEMITONES_PER_OCTAVE);
  const centsDeviation = 1_200 * Math.log2(frequency / targetFrequency);

  return {
    frequency,
    noteName: NOTE_NAMES[noteIndex]!,
    octave,
    centsDeviation,
    targetFrequency,
    isSharp: centsDeviation > 0,
    isFlat: centsDeviation < 0,
  };
}

/**
 * Formats a frequency in Hz as a scientific pitch label (for example, `'A4'` or `'C#3'`).
 *
 * @param frequency - Positive finite frequency in Hz.
 * @param referenceA4 - Concert A4 reference pitch in Hz (defaults to `440`).
 */
export function frequencyToNoteName(
  frequency: number,
  referenceA4 = 440,
): string {
  const note = frequencyToNote(frequency, referenceA4);

  return `${note.noteName}${note.octave}`;
}
