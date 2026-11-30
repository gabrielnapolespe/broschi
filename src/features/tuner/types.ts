/**
 * Domain types, validation rules, persistence schemas, and V1-to-V2 storage migration
 * utilities for the tuner feature.
 */
import {
  DEFAULT_TUNINGS,
  DEFAULT_TUNING_IDS,
} from './constants/defaultTunings';

export { DEFAULT_TUNING_IDS } from './constants/defaultTunings';

/** Distinguishes built-in protected presets from user-created custom tunings. */
export type TuningType = 'default' | 'custom';

/** Metadata describing a musical instrument category supported by the tuner. */
export interface Instrument {
  id: string;
  name: string;
  category: string;
  defaultStringCount: number;
  /** Expected fundamental frequency bounds as `[minHz, maxHz]`. */
  frequencyRange: [number, number];
  standardTuning?: string;
}

/** Single string entry inside a {@link TuningConfig}. */
export interface TuningString {
  id: string;
  label: string;
  /** Target pitch in Hz. */
  targetFrequency: number;
  customNoteName?: string;
  /** Zero-based display/selection index, contiguous across a configuration's strings. */
  order: number;
}

/** Complete tuning preset (either built-in default or user-defined custom). */
export interface TuningConfig {
  id: string;
  instrumentId: string;
  name: string;
  type: TuningType;
  isProtected: boolean;
  strings: TuningString[];
  createdAt: number;
  updatedAt: number;
}

/** Runtime tuner session state combining active selection and microphone status. */
export interface TunerState {
  activeTuningConfigId: string | null;
  activeStringId: string | null;
  isListening: boolean;
  microphoneError: string | null;
  detectedPitch: PitchResult | null;
}

/** Editable string form state used while modifying a tuning configuration draft. */
export interface TuningStringDraft {
  id: string;
  label: string;
  /** Stringified Hz input preserved as typed while editing. */
  targetFrequency: string;
  customNoteName?: string;
  order: number;
  isNew?: boolean;
  isDeleted?: boolean;
}

/** Editable configuration draft held in form state before saving or discarding. */
export interface TuningConfigDraft {
  id: string;
  instrumentId: string;
  name: string;
  type: TuningType;
  isProtected: boolean;
  strings: TuningStringDraft[];
  baseConfigId: string | null;
  isDirty: boolean;
  validationErrors: string[];
  isNew: boolean;
  _savePending?: boolean;
}

/** Generic persisted tuner storage envelope shape. */
export interface TunerStorage {
  version: number;
  instruments: Instrument[];
  tuningConfigs: TuningConfig[];
  activeTuningConfigId: string | null;
}

/** Current (V2) Zustand persisted state schema. */
export interface TunerStorageV2 {
  version: 2;
  state: {
    instruments: Instrument[];
    tuningConfigs: TuningConfig[];
    activeTuningConfigId: string | null;
    activeStringId: string | null;
  };
}

/** Legacy (V1) persisted state schema prior to separating instruments from tuning configs. */
export interface TunerStorageV1 {
  version: 1;
  state: {
    instruments: InstrumentConfig[];
    activeInstrumentId: string | null;
  };
}

/** Boundary constraints applied when validating tuning configurations and strings. */
export const TUNING_VALIDATION = {
  MAX_STRINGS: 24,
  MIN_STRINGS: 1,
  MAX_LABEL_LENGTH: 50,
  MIN_FREQUENCY: 0.01,
  MAX_FREQUENCY: 20_000,
  MIN_STRING_COUNT_PER_INSTRUMENT: 1,
} as const;

/**
 * Validates a single {@link TuningString} against {@link TUNING_VALIDATION} rules.
 *
 * @returns List of human-readable validation error messages; empty array when valid.
 */
export function validateTuningString(tuningString: TuningString): string[] {
  const errors: string[] = [];

  if (tuningString.id.trim().length === 0) {
    errors.push('id must be non-empty');
  }

  if (
    tuningString.label.trim().length === 0 ||
    tuningString.label.length > TUNING_VALIDATION.MAX_LABEL_LENGTH
  ) {
    errors.push(
      `label must be non-empty and no longer than ${TUNING_VALIDATION.MAX_LABEL_LENGTH} characters`,
    );
  }

  if (
    !Number.isFinite(tuningString.targetFrequency) ||
    tuningString.targetFrequency < TUNING_VALIDATION.MIN_FREQUENCY ||
    tuningString.targetFrequency >= TUNING_VALIDATION.MAX_FREQUENCY
  ) {
    errors.push(
      `targetFrequency must be finite, at least ${TUNING_VALIDATION.MIN_FREQUENCY}, and less than ${TUNING_VALIDATION.MAX_FREQUENCY}`,
    );
  }

  if (!Number.isInteger(tuningString.order) || tuningString.order < 0) {
    errors.push('order must be a non-negative integer');
  }

  return errors;
}

/**
 * Validates a {@link TuningConfig}, all of its strings, and contiguous zero-based string ordering.
 *
 * @returns List of validation error messages; empty array when valid.
 */
export function validateTuningConfig(config: TuningConfig): string[] {
  const errors: string[] = [];

  if (config.id.trim().length === 0) {
    errors.push('id must be non-empty');
  }

  if (config.instrumentId.trim().length === 0) {
    errors.push('instrumentId must be non-empty');
  }

  if (
    config.name.trim().length === 0 ||
    config.name.length > TUNING_VALIDATION.MAX_LABEL_LENGTH
  ) {
    errors.push(
      `name must be non-empty and no longer than ${TUNING_VALIDATION.MAX_LABEL_LENGTH} characters`,
    );
  }

  if (config.type !== 'default' && config.type !== 'custom') {
    errors.push('type must be either default or custom');
  }

  if (config.type === 'default' && !config.isProtected) {
    errors.push('default tuning configurations must be protected');
  }

  if (!Number.isFinite(config.createdAt) || !Number.isFinite(config.updatedAt)) {
    errors.push('createdAt and updatedAt must be finite timestamps');
  }

  if (
    config.strings.length < TUNING_VALIDATION.MIN_STRING_COUNT_PER_INSTRUMENT ||
    config.strings.length > TUNING_VALIDATION.MAX_STRINGS
  ) {
    errors.push(
      `strings must contain between ${TUNING_VALIDATION.MIN_STRING_COUNT_PER_INSTRUMENT} and ${TUNING_VALIDATION.MAX_STRINGS} items`,
    );
  }

  config.strings.forEach((tuningString, index) => {
    validateTuningString(tuningString).forEach((error) => {
      errors.push(`strings[${index}]: ${error}`);
    });
  });

  const orders = config.strings
    .map((tuningString) => tuningString.order)
    .sort((left, right) => left - right);
  const hasContiguousOrders = orders.every(
    (order, index) => order === index,
  );

  if (!hasContiguousOrders) {
    errors.push('string orders must be unique and contiguous from 0');
  }

  return errors;
}

/** Current persisted storage schema version. */
export const STORAGE_VERSION = 2 as const;
/** `localStorage` key used by the Zustand tuner store persistence middleware. */
export const INSTRUMENTS_STORAGE_KEY = 'tuner:instruments';
/** Upper exclusive frequency bound in Hz for legacy string validation. */
export const MAX_TARGET_FREQUENCY = 20_000;
/** Maximum permitted strings per configuration. */
export const MAX_STRING_COUNT = 24;
/** Maximum permitted character length for string and configuration labels. */
export const MAX_STRING_LABEL_LENGTH = 50;

/** Legacy V1 string configuration model. */
export interface StringConfig {
  id: string;
  label: string;
  targetFrequency: number;
  customNoteName?: string;
  order: number;
}

/** Legacy V1 instrument-plus-strings configuration model. */
export interface InstrumentConfig {
  id: string;
  name: string;
  strings: StringConfig[];
  createdAt: number;
  updatedAt: number;
}

/** Single pitch measurement emitted by the pitch detection pipeline. */
export interface PitchResult {
  /** Detected fundamental frequency in Hz. */
  frequency: number;
  /** Confidence/clarity score in `[0, 1]`. */
  clarity: number;
  /** Detection timestamp in milliseconds (`Date.now()`). */
  timestamp: number;
}

/** Musical note interpretation of a detected frequency against standard equal temperament. */
export interface NoteInfo {
  /** Input frequency in Hz. */
  frequency: number;
  /** Chromatic note name (e.g. `A`, `C#`). */
  noteName: string;
  /** Scientific pitch octave number. */
  octave: number;
  /** Signed pitch offset from the nearest semitone in cents. */
  centsDeviation: number;
  /** Exact equal-temperament frequency of the nearest note in Hz. */
  targetFrequency: number;
  isSharp: boolean;
  isFlat: boolean;
}

/**
 * Validates a legacy {@link StringConfig} entry.
 *
 * @returns List of validation error messages; empty array when valid.
 */
export function validateStringConfig(config: StringConfig): string[] {
  const errors: string[] = [];

  if (
    !Number.isFinite(config.targetFrequency) ||
    config.targetFrequency <= 0 ||
    config.targetFrequency >= MAX_TARGET_FREQUENCY
  ) {
    errors.push(
      `targetFrequency must be finite, greater than 0, and less than ${MAX_TARGET_FREQUENCY}`,
    );
  }

  if (
    config.label.trim().length === 0 ||
    config.label.length > MAX_STRING_LABEL_LENGTH
  ) {
    errors.push(
      `label must be non-empty and no longer than ${MAX_STRING_LABEL_LENGTH} characters`,
    );
  }

  return errors;
}

/** @deprecated Use {@link validateTuningConfig}. */
export function validateInstrumentConfig(config: InstrumentConfig): string[] {
  const errors: string[] = [];

  if (
    config.strings.length < 1 ||
    config.strings.length > MAX_STRING_COUNT
  ) {
    errors.push(
      `strings must contain between 1 and ${MAX_STRING_COUNT} items`,
    );
  }

  config.strings.forEach((stringConfig, index) => {
    validateStringConfig(stringConfig).forEach((error) => {
      errors.push(`strings[${index}]: ${error}`);
    });
  });

  const orders = config.strings
    .map((stringConfig) => stringConfig.order)
    .sort((left, right) => left - right);
  const hasContiguousOrders = orders.every(
    (order, index) => order === index,
  );

  if (!hasContiguousOrders) {
    errors.push('string orders must be unique and contiguous from 0');
  }

  return errors;
}

/**
 * Infers a base instrument ID (`guitar`, `bass`, or `ukulele`) from a legacy V1
 * configuration name in Spanish or English, defaulting to `'guitar'`.
 */
export function inferInstrumentIdFromLegacyName(name: string): string {
  const normalized = name.trim().toLowerCase();

  if (
    normalized.startsWith('guitarra') ||
    normalized.startsWith('guitar')
  ) {
    return 'guitar';
  }

  if (normalized.startsWith('bajo') || normalized.startsWith('bass')) {
    return 'bass';
  }

  if (
    normalized.startsWith('ukelele') ||
    normalized.startsWith('ukulele')
  ) {
    return 'ukulele';
  }

  return 'guitar';
}

function cloneTuningConfig(config: TuningConfig): TuningConfig {
  return {
    ...config,
    strings: config.strings.map((tuningString) => ({ ...tuningString })),
  };
}

function firstStringId(config: TuningConfig | undefined): string | null {
  if (!config) {
    return null;
  }

  const firstString = [...config.strings].sort(
    (left, right) => left.order - right.order,
  )[0];

  return firstString?.id ?? null;
}

/**
 * Migrates persisted V1 tuner storage into the V2 schema.
 * Built-in defaults are replaced with canonical {@link DEFAULT_TUNINGS} clones while
 * preserving deduplicated user custom configs and resolving a valid active selection.
 */
export function migrateV1ToV2(
  v1State: TunerStorageV1['state'],
): TunerStorageV2['state'] {
  const migratedCustoms: TuningConfig[] = [];
  const seenCustomIds = new Set<string>();

  for (const legacyInstrument of v1State.instruments) {
    // Skip persisted copies of canonical defaults so protected presets are always restored cleanly.
    if (
      DEFAULT_TUNING_IDS.has(legacyInstrument.id) ||
      seenCustomIds.has(legacyInstrument.id)
    ) {
      continue;
    }

    seenCustomIds.add(legacyInstrument.id);
    migratedCustoms.push({
      id: legacyInstrument.id,
      instrumentId: inferInstrumentIdFromLegacyName(legacyInstrument.name),
      name: legacyInstrument.name,
      type: 'custom',
      isProtected: false,
      strings: legacyInstrument.strings.map((tuningString) => ({
        ...tuningString,
      })),
      createdAt: legacyInstrument.createdAt,
      updatedAt: legacyInstrument.updatedAt,
    });
  }

  const tuningConfigs = [
    ...DEFAULT_TUNINGS.map(cloneTuningConfig),
    ...migratedCustoms,
  ];

  const activeMigratedConfig = migratedCustoms.find(
    (config) => config.id === v1State.activeInstrumentId,
  );
  const activeTuningConfigId =
    activeMigratedConfig?.id ?? 'guitar-standard';
  const activeConfig = tuningConfigs.find(
    (config) => config.id === activeTuningConfigId,
  );

  return {
    instruments: [],
    tuningConfigs,
    activeTuningConfigId,
    activeStringId: firstStringId(activeConfig),
  };
}
