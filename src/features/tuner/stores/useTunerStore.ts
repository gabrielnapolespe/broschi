/**
 * Central Zustand store for tuner configurations, active target selection, instrument
 * orientation, and live microphone/pitch runtime state.
 * Persists user custom tunings and selection to `localStorage` under a versioned schema
 * while keeping canonical default presets immutable and always hydrated cleanly.
 */
import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';

import { BASE_INSTRUMENTS } from '../constants/instruments';
import {
  DEFAULT_TUNINGS,
  DEFAULT_TUNING_IDS,
} from '../constants/defaultTunings';
import { createUuidV9 } from '../services/uuidV9';
import {
  INSTRUMENTS_STORAGE_KEY,
  STORAGE_VERSION,
  migrateV1ToV2,
  validateTuningConfig,
  type Instrument,
  type PitchResult,
  type TuningConfig,
  type TuningString,
} from '../types';
import type { InstrumentOrientation } from '../../../types';

/** Payload accepted by `useTunerStore.getState().addTuningConfig`. */
export interface AddTuningConfigInput {
  instrumentId: string;
  name: string;
  strings: TuningString[];
}

/** Partial fields accepted when updating an existing custom tuning configuration. */
export type TuningConfigUpdates = Partial<
  Pick<TuningConfig, 'instrumentId' | 'name' | 'strings' | 'isProtected'>
>;

/** Public state and actions exposed by {@link useTunerStore}. */
export interface TunerStoreState {
  instruments: Instrument[];
  tuningConfigs: TuningConfig[];
  activeTuningConfigId: string | null;
  activeStringId: string | null;
  instrumentOrientation: InstrumentOrientation;
  isListening: boolean;
  microphoneError: string | null;
  detectedPitch: PitchResult | null;
  persistenceError: string | null;
  addTuningConfig: (input: AddTuningConfigInput) => void;
  updateTuningConfig: (id: string, updates: TuningConfigUpdates) => void;
  removeTuningConfig: (id: string) => void;
  setActiveTuningConfig: (id: string) => void;
  setActiveString: (id: string) => void;
  setInstrumentOrientation: (orientation: InstrumentOrientation) => void;
  setListening: (isListening: boolean) => void;
  setMicrophoneError: (error: string | null) => void;
  setDetectedPitch: (pitch: PitchResult | null) => void;
  clearPersistenceError: () => void;
}

interface PersistedTunerState {
  instruments: Instrument[];
  tuningConfigs: TuningConfig[];
  activeTuningConfigId: string | null;
  activeStringId: string | null;
  instrumentOrientation: InstrumentOrientation;
}

const DEFAULT_ACTIVE_TUNING_CONFIG_ID = 'guitar-standard';

function cloneTuningConfig(config: TuningConfig): TuningConfig {
  return {
    ...config,
    strings: config.strings.map((tuningString) => ({ ...tuningString })),
  };
}

function createCanonicalTuningConfigs(): TuningConfig[] {
  return DEFAULT_TUNINGS.map(cloneTuningConfig);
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isValidTuningConfig(value: unknown): value is TuningConfig {
  if (!isRecord(value)) {
    return false;
  }

  const candidate = value as unknown as TuningConfig;

  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.instrumentId !== 'string' ||
    typeof candidate.name !== 'string' ||
    (candidate.type !== 'default' && candidate.type !== 'custom') ||
    typeof candidate.isProtected !== 'boolean' ||
    !Array.isArray(candidate.strings)
  ) {
    return false;
  }

  if (
    !candidate.strings.every(
      (tuningString) =>
        typeof tuningString?.id === 'string' &&
        typeof tuningString?.label === 'string' &&
        typeof tuningString?.targetFrequency === 'number' &&
        typeof tuningString?.order === 'number' &&
        (tuningString?.customNoteName === undefined ||
          typeof tuningString?.customNoteName === 'string'),
    )
  ) {
    return false;
  }

  return validateTuningConfig(candidate).length === 0;
}

function sanitizePersistedTuningConfigs(value: unknown): TuningConfig[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const customConfigs = new Map<string, TuningConfig>();

  for (const candidate of value) {
    if (!isValidTuningConfig(candidate)) {
      continue;
    }

    if (DEFAULT_TUNING_IDS.has(candidate.id) || customConfigs.has(candidate.id)) {
      continue;
    }

    customConfigs.set(candidate.id, cloneTuningConfig(candidate));
  }

  return Array.from(customConfigs.values());
}

function mergeCanonicalDefaults(persistedConfigs: TuningConfig[]): TuningConfig[] {
  return [...createCanonicalTuningConfigs(), ...persistedConfigs];
}

function resolveSelection(
  tuningConfigs: TuningConfig[],
  activeTuningConfigId: unknown,
  activeStringId: unknown,
): { activeTuningConfigId: string | null; activeStringId: string | null } {
  const requestedConfigId =
    typeof activeTuningConfigId === 'string' ? activeTuningConfigId : null;
  const activeConfig = tuningConfigs.find(
    (config) => config.id === requestedConfigId,
  );

  if (!activeConfig) {
    const fallbackConfig = tuningConfigs.find(
      (config) => config.id === DEFAULT_ACTIVE_TUNING_CONFIG_ID,
    );

    return {
      activeTuningConfigId: fallbackConfig?.id ?? null,
      activeStringId: firstStringId(fallbackConfig),
    };
  }

  const requestedStringId =
    typeof activeStringId === 'string' ? activeStringId : null;
  const activeStringBelongsToConfig = activeConfig.strings.some(
    (tuningString) => tuningString.id === requestedStringId,
  );

  return {
    activeTuningConfigId: activeConfig.id,
    activeStringId: activeStringBelongsToConfig
      ? requestedStringId
      : firstStringId(activeConfig),
  };
}

// Re-entrancy guard prevents recursive setState -> persist.setItem -> error loops when storage is full.
let persistenceErrorCallback: ((error: string) => void) | null = null;
let isReportingPersistenceError = false;

/** Registers the callback invoked when `localStorage` writes or removals fail. */
export function setPersistenceErrorCallback(
  callback: (error: string) => void,
): void {
  persistenceErrorCallback = callback;
}

const PERSISTENCE_ERROR_MESSAGE =
  'Unable to save tuner settings. Browser storage may be full or unavailable.';

function reportPersistenceError(): void {
  if (isReportingPersistenceError || !persistenceErrorCallback) {
    return;
  }

  isReportingPersistenceError = true;
  try {
    persistenceErrorCallback(PERSISTENCE_ERROR_MESSAGE);
  } finally {
    isReportingPersistenceError = false;
  }
}

type PersistedEnvelope = { state: unknown; version: unknown };

function readPersistedEnvelope(name: string): {
  envelope: PersistedEnvelope | null;
  isCorrupted: boolean;
} {
  let rawValue: string | null;

  try {
    rawValue = window.localStorage.getItem(name);
  } catch {
    return { envelope: null, isCorrupted: false };
  }

  if (rawValue === null) {
    return { envelope: null, isCorrupted: false };
  }

  try {
    const parsedValue: unknown = JSON.parse(rawValue);
    if (!isRecord(parsedValue)) {
      return { envelope: null, isCorrupted: true };
    }

    return {
      envelope: { state: parsedValue.state, version: parsedValue.version },
      isCorrupted: false,
    };
  } catch {
    return { envelope: null, isCorrupted: true };
  }
}

function writePersistedEnvelope(name: string, state: unknown, version: number): void {
  try {
    window.localStorage.setItem(name, JSON.stringify({ state, version }));
  } catch {
    reportPersistenceError();
  }
}

function createCanonicalPersistedState(): PersistedTunerState {
  return {
    instruments: BASE_INSTRUMENTS.map((instrument) => ({ ...instrument })),
    tuningConfigs: createCanonicalTuningConfigs(),
    activeTuningConfigId: DEFAULT_ACTIVE_TUNING_CONFIG_ID,
    activeStringId: 'guitar-standard-string-1',
    instrumentOrientation: 'horizontal',
  };
}

/**
 * Reads the persisted envelope, migrating legacy v1 payloads to the v2 shape
 * before Zustand merges them. Corrupted or unsupported payloads are dropped so
 * the store falls back to its canonical initial state.
 */
function createVersionedStorage(): PersistStorage<PersistedTunerState> {
  return {
    getItem: async (name) => {
      const { envelope, isCorrupted } = readPersistedEnvelope(name);

      if (envelope === null) {
        if (isCorrupted) {
          const canonicalState = createCanonicalPersistedState();
          writePersistedEnvelope(name, canonicalState, STORAGE_VERSION);
        }

        return null;
      }

      if (envelope.version === STORAGE_VERSION) {
        return {
          state: envelope.state as PersistedTunerState,
          version: STORAGE_VERSION,
        };
      }

      if (envelope.version === 1) {
        const legacyState = isRecord(envelope.state) ? envelope.state : {};
        const migratedState = migrateV1ToV2({
          instruments: Array.isArray(legacyState.instruments)
            ? legacyState.instruments
            : [],
          activeInstrumentId:
            typeof legacyState.activeInstrumentId === 'string'
              ? legacyState.activeInstrumentId
              : null,
        });

        writePersistedEnvelope(name, migratedState, STORAGE_VERSION);

        return {
          state: migratedState as PersistedTunerState,
          version: STORAGE_VERSION,
        };
      }

      const canonicalState = createCanonicalPersistedState();
      writePersistedEnvelope(name, canonicalState, STORAGE_VERSION);

      return {
        state: canonicalState,
        version: STORAGE_VERSION,
      };
    },
    setItem: async (name, newValue) => {
      try {
        window.localStorage.setItem(name, JSON.stringify(newValue));
      } catch {
        reportPersistenceError();
      }
    },
    removeItem: async (name) => {
      try {
        window.localStorage.removeItem(name);
      } catch {
        reportPersistenceError();
      }
    },
  };
}

/**
 * Persisted Zustand store holding base instruments, canonical + custom tuning configs,
 * active tuning/string selection, orientation preference, and transient listening state.
 */
export const useTunerStore = create<TunerStoreState>()(
  persist<TunerStoreState, [], [], PersistedTunerState>(
    (set, get) => ({
      instruments: BASE_INSTRUMENTS.map((instrument) => ({ ...instrument })),
      tuningConfigs: createCanonicalTuningConfigs(),
      activeTuningConfigId: DEFAULT_ACTIVE_TUNING_CONFIG_ID,
      activeStringId: 'guitar-standard-string-1',
      instrumentOrientation: 'horizontal',
      isListening: false,
      microphoneError: null,
      detectedPitch: null,
      persistenceError: null,
      addTuningConfig: (input) => {
        const timestamp = Date.now();
        const candidate: TuningConfig = {
          id: createUuidV9(),
          instrumentId: input.instrumentId,
          name: input.name,
          type: 'custom',
          isProtected: false,
          strings: input.strings.map((tuningString) => ({ ...tuningString })),
          createdAt: timestamp,
          updatedAt: timestamp,
        };

        if (validateTuningConfig(candidate).length > 0) {
          return;
        }

        set((state) => ({
          tuningConfigs: [...state.tuningConfigs, candidate],
        }));
      },
      updateTuningConfig: (id, updates) => {
        const state = get();
        const existingConfig = state.tuningConfigs.find(
          (config) => config.id === id,
        );

        if (!existingConfig || existingConfig.isProtected) {
          return;
        }

        if (updates.isProtected === true) {
          return;
        }

        const candidate: TuningConfig = {
          ...existingConfig,
          ...updates,
          id: existingConfig.id,
          type: existingConfig.type,
          isProtected: false,
          createdAt: existingConfig.createdAt,
          updatedAt: Date.now(),
          strings: (updates.strings ?? existingConfig.strings).map(
            (tuningString) => ({ ...tuningString }),
          ),
        };

        if (validateTuningConfig(candidate).length > 0) {
          return;
        }

        set((currentState) => {
          const tuningConfigs = currentState.tuningConfigs.map((config) =>
            config.id === id ? candidate : config,
          );
          const selection = resolveSelection(
            tuningConfigs,
            currentState.activeTuningConfigId,
            currentState.activeStringId,
          );

          return { tuningConfigs, ...selection };
        });
      },
      removeTuningConfig: (id) => {
        const state = get();
        const existingConfig = state.tuningConfigs.find(
          (config) => config.id === id,
        );

        if (!existingConfig || existingConfig.isProtected) {
          return;
        }

        set((currentState) => {
          const tuningConfigs = currentState.tuningConfigs.filter(
            (config) => config.id !== id,
          );

          if (currentState.activeTuningConfigId !== id) {
            return { tuningConfigs };
          }

          return {
            tuningConfigs,
            activeTuningConfigId: null,
            activeStringId: null,
          };
        });
      },
      setActiveTuningConfig: (id) => {
        const state = get();
        const config = state.tuningConfigs.find(
          (candidate) => candidate.id === id,
        );

        if (!config) {
          return;
        }

        set({
          activeTuningConfigId: config.id,
          activeStringId: firstStringId(config),
        });
      },
      setActiveString: (id) => {
        const state = get();
        const activeConfig = state.tuningConfigs.find(
          (config) => config.id === state.activeTuningConfigId,
        );

        if (
          !activeConfig ||
          !activeConfig.strings.some((tuningString) => tuningString.id === id)
        ) {
          return;
        }

        set({ activeStringId: id });
      },
      setInstrumentOrientation: (orientation) => set({ instrumentOrientation: orientation }),
      setListening: (isListening) => set({ isListening }),
      setMicrophoneError: (microphoneError) => set({ microphoneError }),
      setDetectedPitch: (detectedPitch) => set({ detectedPitch }),
      clearPersistenceError: () => set({ persistenceError: null }),
    }),
    {
      name: INSTRUMENTS_STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: createVersionedStorage(),
      // Only persist user configuration and preferences; exclude ephemeral microphone/pitch state.
      partialize: (state) => ({
        instruments: state.instruments,
        tuningConfigs: state.tuningConfigs,
        activeTuningConfigId: state.activeTuningConfigId,
        activeStringId: state.activeStringId,
        instrumentOrientation: state.instrumentOrientation,
      }),
      // Re-inject canonical defaults and validate persisted customs so corrupted storage never breaks defaults.
      merge: (persistedState, currentState) => {
        try {
          const persisted = isRecord(persistedState)
            ? persistedState
            : {};
          const tuningConfigs = mergeCanonicalDefaults(
            sanitizePersistedTuningConfigs(persisted.tuningConfigs),
          );
          const selection = resolveSelection(
            tuningConfigs,
            persisted.activeTuningConfigId,
            persisted.activeStringId,
          );

          const storedOrientation = persisted.instrumentOrientation;
          const orientation: InstrumentOrientation =
            storedOrientation === 'horizontal' || storedOrientation === 'vertical'
              ? storedOrientation
              : 'horizontal';

          return {
            ...currentState,
            instruments: BASE_INSTRUMENTS.map((instrument) => ({
              ...instrument,
            })),
            tuningConfigs,
            ...selection,
            instrumentOrientation: orientation,
          };
        } catch {
          return {
            ...currentState,
            instruments: BASE_INSTRUMENTS.map((instrument) => ({
              ...instrument,
            })),
            tuningConfigs: createCanonicalTuningConfigs(),
            activeTuningConfigId: DEFAULT_ACTIVE_TUNING_CONFIG_ID,
            activeStringId: 'guitar-standard-string-1',
            instrumentOrientation: 'horizontal',
          };
        }
      },
      onRehydrateStorage: () => (state, error) => {
        if (error && state) {
          return {
            ...state,
            persistenceError:
              'Unable to load tuner settings. Storage may be corrupted.',
          };
        }

        if (state && state.activeTuningConfigId && !state.activeStringId) {
          const config = state.tuningConfigs.find(
            (candidate) => candidate.id === state.activeTuningConfigId,
          );
          const firstString = config?.strings
            ? [...config.strings].sort((left, right) => left.order - right.order)[0]
            : null;

          if (firstString) {
            return {
              ...state,
              activeStringId: firstString.id,
            };
          }
        }
      },
    },
  ),
);

// Wire storage write errors into store state once the store instance exists.
setPersistenceErrorCallback((error) => {
  useTunerStore.setState({ persistenceError: error });
});
