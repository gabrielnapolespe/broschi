/**
 * Persistence reload tests for `useTunerStore`, verifying fresh install defaults,
 * reload restoration, V1-to-V2 migration, custom tuning round-trips, and idempotent defaults.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  INSTRUMENTS_STORAGE_KEY,
  STORAGE_VERSION,
  type InstrumentConfig,
  type TuningConfig,
  type TuningString,
} from '../types';
import { DEFAULT_TUNINGS } from '../constants/defaultTunings';

const CANONICAL_CONFIG_IDS = DEFAULT_TUNINGS.map(({ id }) => id);

type TunerStore = typeof import('./useTunerStore').useTunerStore;

// Dynamically imports a fresh store instance and waits for Zustand persist hydration to complete.
async function loadStore(): Promise<TunerStore> {
  const module = await import('./useTunerStore');
  const store = module.useTunerStore;

  if (!store.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const unsubscribe = store.persist.onFinishHydration(() => {
        unsubscribe();
        resolve();
      });
    });
  }

  return store;
}

function createTuningConfigInput(
  overrides: Partial<{
    instrumentId: string;
    name: string;
    strings: TuningString[];
  }> = {},
) {
  return {
    instrumentId: 'guitar',
    name: 'Custom tuning',
    strings: [
      {
        id: 'string-1',
        label: 'Low E',
        targetFrequency: 82.41,
        customNoteName: 'E₂',
        order: 0,
      },
    ],
    ...overrides,
  };
}

function createTuningConfig(
  overrides: Partial<TuningConfig> = {},
): TuningConfig {
  return {
    id: 'custom-config-1',
    instrumentId: 'guitar',
    name: 'Custom tuning',
    type: 'custom',
    isProtected: false,
    strings: [
      {
        id: 'string-1',
        label: 'Low E',
        targetFrequency: 82.41,
        order: 0,
      },
    ],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function getCustomConfigs(tuningConfigs: TuningConfig[]): TuningConfig[] {
  return tuningConfigs.filter(({ type }) => type === 'custom');
}

describe('useTunerStore persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });

  it('fresh install loads canonical defaults and sets active config and string', async () => {
    const useTunerStore = await loadStore();
    const state = useTunerStore.getState();

    expect(state.tuningConfigs.map(({ id }) => id)).toEqual(CANONICAL_CONFIG_IDS);
    expect(state.activeTuningConfigId).toBe('guitar-standard');
    expect(state.activeStringId).toBe('guitar-standard-string-1');
  });

  it('reload restores active tuning config and active string from storage', async () => {
    const customId = 'persisted-custom-1';
    const customConfig = createTuningConfig({ id: customId });
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [customConfig],
          activeTuningConfigId: customId,
          activeStringId: 'string-1',
        },
        version: STORAGE_VERSION,
      }),
    );

    const useTunerStore = await loadStore();
    const state = useTunerStore.getState();

    expect(getCustomConfigs(state.tuningConfigs)).toEqual([customConfig]);
    expect(state.activeTuningConfigId).toBe(customId);
    expect(state.activeStringId).toBe('string-1');
  });

  it('migrates v1 legacy instruments to custom tunings and adds canonical defaults', async () => {
    const legacyInstrument: InstrumentConfig = {
      id: 'legacy-custom',
      name: 'Guitarra Seven Strings',
      strings: [
        {
          id: 'legacy-string-1',
          label: 'First',
          targetFrequency: 82.41,
          order: 0,
        },
        {
          id: 'legacy-string-2',
          label: 'Second',
          targetFrequency: 123.45,
          customNoteName: 'Custom second',
          order: 1,
        },
      ],
      createdAt: 11,
      updatedAt: 12,
    };
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [legacyInstrument],
          activeInstrumentId: legacyInstrument.id,
        },
        version: 1,
      }),
    );

    const useTunerStore = await loadStore();
    const state = useTunerStore.getState();

    const migratedCustom = state.tuningConfigs.find(({ id }) => id === 'legacy-custom');
    expect(migratedCustom).toEqual({
      id: 'legacy-custom',
      instrumentId: 'guitar',
      name: 'Guitarra Seven Strings',
      type: 'custom',
      isProtected: false,
      strings: legacyInstrument.strings,
      createdAt: 11,
      updatedAt: 12,
    });

    for (const canonicalId of CANONICAL_CONFIG_IDS) {
      expect(state.tuningConfigs.some(({ id }) => id === canonicalId)).toBe(true);
    }

    expect(state.activeTuningConfigId).toBe('legacy-custom');
    expect(state.activeStringId).toBe('legacy-string-1');
  });

  it('persists a newly created custom tuning across reload', async () => {
    const useTunerStore = await loadStore();

    useTunerStore.getState().addTuningConfig(createTuningConfigInput());
    const customs = getCustomConfigs(useTunerStore.getState().tuningConfigs);
    const customId = customs[0]!.id;
    const customConfig = customs[0]!;

    useTunerStore.getState().setActiveTuningConfig(customId);

    vi.resetModules();
    const reloadedStore = await loadStore();
    const reloadedState = reloadedStore.getState();

    const reloadedCustom = reloadedState.tuningConfigs.find(({ id }) => id === customId);
    expect(reloadedCustom).toEqual(customConfig);
    expect(reloadedState.activeTuningConfigId).toBe(customId);
    expect(reloadedState.activeStringId).toBe('string-1');
  });

  it('does not duplicate canonical defaults after reload', async () => {
    const firstStore = await loadStore();
    firstStore.setState({ activeTuningConfigId: 'guitar-standard' });

    vi.resetModules();
    const reloadedStore = await loadStore();
    const tuningConfigs = reloadedStore.getState().tuningConfigs;
    const ids = tuningConfigs.map(({ id }) => id);

    expect(tuningConfigs).toHaveLength(14);
    expect(ids).toEqual(CANONICAL_CONFIG_IDS);
    expect(new Set(ids).size).toBe(ids.length);
  });
});