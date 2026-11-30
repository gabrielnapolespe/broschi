/**
 * Built-in protected tuning presets for guitar, bass, and ukulele.
 * Target string frequencies are derived from MIDI note numbers using A4 = 440 Hz equal temperament.
 */
import type { TuningConfig } from '../types';

interface DefaultTuningSeed {
  id: string;
  instrumentId: 'guitar' | 'bass' | 'ukulele';
  name: string;
  midiNotes: readonly number[];
}

/**
 * Converts a MIDI note number to its equal-temperament frequency in Hz (A4 = 440 Hz),
 * rounded to two decimal places.
 */
function frequencyFromMidi(midiNote: number): number {
  const frequency = 440 * 2 ** ((midiNote - 69) / 12);
  return Math.round(frequency * 100) / 100;
}

// MIDI note arrays are ordered from lowest-indexed string to highest-indexed string (matching string order 0..N-1).
const DEFAULT_TUNING_SEEDS: readonly DefaultTuningSeed[] = [
  {
    id: 'guitar-standard',
    instrumentId: 'guitar',
    name: 'Standard',
    midiNotes: [40, 45, 50, 55, 59, 64],
  },
  {
    id: 'guitar-half-step-down',
    instrumentId: 'guitar',
    name: 'Half Step Down',
    midiNotes: [39, 44, 49, 54, 58, 63],
  },
  {
    id: 'guitar-whole-step-down',
    instrumentId: 'guitar',
    name: 'Whole Step Down',
    midiNotes: [38, 43, 48, 53, 57, 62],
  },
  {
    id: 'guitar-drop-d',
    instrumentId: 'guitar',
    name: 'Drop D',
    midiNotes: [38, 45, 50, 55, 59, 64],
  },
  {
    id: 'guitar-open-g',
    instrumentId: 'guitar',
    name: 'Open G',
    midiNotes: [38, 43, 50, 55, 59, 62],
  },
  {
    id: 'guitar-open-d',
    instrumentId: 'guitar',
    name: 'Open D',
    midiNotes: [38, 45, 50, 54, 57, 62],
  },
  {
    id: 'guitar-dadgad',
    instrumentId: 'guitar',
    name: 'DADGAD',
    midiNotes: [38, 45, 50, 55, 57, 62],
  },
  {
    id: 'bass-standard-4-string',
    instrumentId: 'bass',
    name: 'Standard 4-String',
    midiNotes: [28, 33, 38, 43],
  },
  {
    id: 'bass-drop-d',
    instrumentId: 'bass',
    name: 'Drop D',
    midiNotes: [26, 33, 38, 43],
  },
  {
    id: 'bass-half-step-down',
    instrumentId: 'bass',
    name: 'Half Step Down',
    midiNotes: [27, 32, 37, 42],
  },
  {
    id: 'bass-whole-step-down',
    instrumentId: 'bass',
    name: 'Whole Step Down',
    midiNotes: [26, 31, 36, 41],
  },
  {
    id: 'bass-standard-5-string',
    instrumentId: 'bass',
    name: 'Standard 5-String',
    midiNotes: [23, 28, 33, 38, 43],
  },
  {
    id: 'ukulele-standard-high-g',
    instrumentId: 'ukulele',
    name: 'Standard High G',
    midiNotes: [67, 60, 64, 69],
  },
  {
    id: 'ukulele-low-g',
    instrumentId: 'ukulele',
    name: 'Low G',
    midiNotes: [55, 60, 64, 69],
  },
];

function createDefaultTuning(seed: DefaultTuningSeed): TuningConfig {
  return {
    id: seed.id,
    instrumentId: seed.instrumentId,
    name: seed.name,
    type: 'default',
    isProtected: true,
    strings: seed.midiNotes.map((midiNote, index) => ({
      id: `${seed.id}-string-${index + 1}`,
      label: `String ${index + 1}`,
      targetFrequency: frequencyFromMidi(midiNote),
      order: index,
    })),
    createdAt: 0,
    updatedAt: 0,
  };
}

/** Canonical read-only list of built-in protected tuning configurations. */
export const DEFAULT_TUNINGS: readonly TuningConfig[] = DEFAULT_TUNING_SEEDS.map(
  createDefaultTuning,
);

/** Lookup set of built-in tuning configuration IDs used to guard protected presets. */
export const DEFAULT_TUNING_IDS: ReadonlySet<string> = new Set(
  DEFAULT_TUNINGS.map(({ id }) => id),
);
