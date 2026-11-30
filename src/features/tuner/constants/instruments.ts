/**
 * Base instrument definitions supported by the tuner, including display metadata
 * and expected fundamental frequency ranges.
 */
import type { Instrument } from '../types';

/**
 * Built-in instrument catalog. `frequencyRange` is expressed as `[minHz, maxHz]`.
 */
export const BASE_INSTRUMENTS: readonly Instrument[] = [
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
];
