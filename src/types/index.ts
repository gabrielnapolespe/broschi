/**
 * Shared domain types and constants re-exported from the tuner feature,
 * plus cross-feature UI layout types.
 */
export { BASE_INSTRUMENTS } from '../features/tuner/constants/instruments';
export {
  INSTRUMENTS_STORAGE_KEY,
  STORAGE_VERSION,
  TUNING_VALIDATION,
  validateTuningConfig,
  validateTuningString,
} from '../features/tuner/types';

export type {
  Instrument,
  InstrumentConfig,
  NoteInfo,
  PitchResult,
  StringConfig,
  TunerState,
  TunerStorage,
  TuningConfig,
  TuningConfigDraft,
  TuningString,
  TuningStringDraft,
  TuningType,
} from '../features/tuner/types';

/** Orientation of the instrument view. */
export type InstrumentOrientation = 'horizontal' | 'vertical';
