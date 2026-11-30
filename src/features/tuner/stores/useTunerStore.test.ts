/**
 * Unit tests for `useTunerStore`, covering canonical default seeding and immutability,
 * custom tuning CRUD, active target coherence, persistence error handling, corrupt/unsupported
 * storage recovery, and V1-to-V2 migration.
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

const CANONICAL_FREQUENCIES: Record<string, number[]> = {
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

type TunerStore = typeof import('./useTunerStore').useTunerStore;

// Dynamically imports the store after `vi.resetModules()` and awaits async persistence hydration.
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

function expectPersistedCanonicalDefaults(): void {
  const stored = JSON.parse(
    window.localStorage.getItem(INSTRUMENTS_STORAGE_KEY) ?? '{}',
  );

  expect(stored.version).toBe(STORAGE_VERSION);
  expect(stored.state.activeTuningConfigId).toBe('guitar-standard');
  expect(stored.state.activeStringId).toBe('guitar-standard-string-1');
  expect(stored.state.tuningConfigs.map(({ id }: { id: string }) => id)).toEqual(
    CANONICAL_CONFIG_IDS,
  );
}

describe('useTunerStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });

  it('seeds the 14 canonical defaults exactly once on a fresh install', async () => {
    const useTunerStore = await loadStore();
    const tuningConfigs = useTunerStore.getState().tuningConfigs;

    expect(tuningConfigs.map(({ id }) => id)).toEqual(CANONICAL_CONFIG_IDS);
    expect(new Set(tuningConfigs.map(({ id }) => id)).size).toBe(14);
    expect(getCustomConfigs(tuningConfigs)).toEqual([]);
  });

  it('seeds canonical names, frequencies, and finite timestamps', async () => {
    const useTunerStore = await loadStore();

    for (const configId of CANONICAL_CONFIG_IDS) {
      const config = useTunerStore
        .getState()
        .tuningConfigs.find(({ id }) => id === configId);

      expect(config).toBeDefined();
      expect(config?.name.trim().length).toBeGreaterThan(0);
      expect(
        config?.strings.map(({ targetFrequency }) => targetFrequency),
      ).toEqual(CANONICAL_FREQUENCIES[configId]);
      expect(Number.isFinite(config?.createdAt)).toBe(true);
      expect(Number.isFinite(config?.updatedAt)).toBe(true);
      expect(config?.isProtected).toBe(true);
      expect(config?.type).toBe('default');
    }
  });

  it('does not duplicate canonical defaults after a persisted reload', async () => {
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

  it('keeps canonical defaults alongside a persisted custom configuration', async () => {
    const customConfig = {
      id: 'persisted-custom',
      instrumentId: 'guitar',
      name: 'Persisted custom',
      type: 'custom' as const,
      isProtected: false,
      strings: [
        {
          id: 'string-1',
          label: 'Custom',
          targetFrequency: 440,
          order: 0,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    };
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [customConfig],
          activeTuningConfigId: customConfig.id,
          activeStringId: 'string-1',
        },
        version: STORAGE_VERSION,
      }),
    );

    const useTunerStore = await loadStore();
    const ids = useTunerStore.getState().tuningConfigs.map(({ id }) => id);

    expect(ids).toHaveLength(15);
    expect(new Set(ids).size).toBe(15);
    for (const configId of CANONICAL_CONFIG_IDS) {
      expect(ids).toContain(configId);
    }
    expect(ids).toContain(customConfig.id);
  });

  it('discards a persisted modified copy of a protected default', async () => {
    const modifiedDefault = {
      id: 'guitar-standard',
      instrumentId: 'guitar',
      name: 'Persisted altered default',
      type: 'default' as const,
      isProtected: true,
      strings: [
        {
          id: 'replacement-string',
          label: 'Replacement',
          targetFrequency: 123.45,
          order: 0,
        },
      ],
      createdAt: 1,
      updatedAt: 2,
    };
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [modifiedDefault],
          activeTuningConfigId: modifiedDefault.id,
          activeStringId: 'replacement-string',
        },
        version: STORAGE_VERSION,
      }),
    );

    const useTunerStore = await loadStore();
    const defaults = useTunerStore
      .getState()
      .tuningConfigs.filter(({ id }) => id === 'guitar-standard');

    expect(defaults).toHaveLength(1);
    expect(
      defaults[0]?.strings.map(({ targetFrequency }) => targetFrequency),
    ).toEqual(CANONICAL_FREQUENCIES['guitar-standard']);
    expect(defaults[0]?.name).not.toBe('Persisted altered default');
  });

  it('protects guitar-standard from update and removal', async () => {
    const useTunerStore = await loadStore();
    const original = useTunerStore
      .getState()
      .tuningConfigs.find(({ id }) => id === 'guitar-standard');

    useTunerStore.getState().updateTuningConfig('guitar-standard', {
      name: 'Altered default',
      strings: [
        {
          id: 'replacement-string',
          label: 'Replacement',
          targetFrequency: 123.45,
          order: 0,
        },
      ],
    });
    useTunerStore.getState().removeTuningConfig('guitar-standard');

    const defaults = useTunerStore
      .getState()
      .tuningConfigs.filter(({ id }) => id === 'guitar-standard');
    expect(defaults).toHaveLength(1);
    expect(defaults[0]).toEqual(original);
  });

  it('protects bass-standard-5-string from update and removal', async () => {
    const useTunerStore = await loadStore();
    const original = useTunerStore
      .getState()
      .tuningConfigs.find(({ id }) => id === 'bass-standard-5-string');

    useTunerStore.getState().updateTuningConfig('bass-standard-5-string', {
      name: 'Altered low-frequency default',
      strings: [
        {
          id: 'replacement-string',
          label: 'Replacement',
          targetFrequency: 30.87,
          order: 0,
        },
      ],
    });
    useTunerStore.getState().removeTuningConfig('bass-standard-5-string');

    const defaults = useTunerStore
      .getState()
      .tuningConfigs.filter(({ id }) => id === 'bass-standard-5-string');
    expect(defaults).toHaveLength(1);
    expect(defaults[0]).toEqual(original);
  });

  it('ignores updates that try to protect a custom configuration', async () => {
    const useTunerStore = await loadStore();
    useTunerStore.getState().addTuningConfig(createTuningConfigInput());

    const custom = getCustomConfigs(useTunerStore.getState().tuningConfigs)[0]!;
    useTunerStore.getState().updateTuningConfig(custom.id, {
      isProtected: true,
    });

    const updated = useTunerStore
      .getState()
      .tuningConfigs.find(({ id }) => id === custom.id);
    expect(updated).toEqual(custom);
  });

  it('generates a UUID v9 identifier for new custom configurations', async () => {
    const useTunerStore = await loadStore();

    useTunerStore.getState().addTuningConfig(createTuningConfigInput());
    useTunerStore.getState().addTuningConfig(
      createTuningConfigInput({ name: 'Another custom' }),
    );

    const ids = getCustomConfigs(
      useTunerStore.getState().tuningConfigs,
    ).map(({ id }) => id);

    expect(ids).toHaveLength(2);
    for (const id of ids) {
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-9[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    }
    expect(new Set(ids).size).toBe(2);
  });

  it('adds and updates custom tuning configurations', async () => {
    const useTunerStore = await loadStore();
    const input = createTuningConfigInput({
      name: 'Seven-string custom',
      strings: Array.from({ length: 7 }, (_, order) => ({
        id: `string-${order}`,
        label: `String ${order + 1}`,
        targetFrequency: 110 + order * 17.25,
        order,
      })),
    });

    useTunerStore.getState().addTuningConfig(input);
    const customs = getCustomConfigs(useTunerStore.getState().tuningConfigs);

    expect(customs).toHaveLength(1);
    expect(customs[0]?.type).toBe('custom');
    expect(customs[0]?.isProtected).toBe(false);
    expect(customs[0]?.name).toBe('Seven-string custom');
    expect(customs[0]?.strings).toHaveLength(7);

    const customId = customs[0]!.id;
    useTunerStore.getState().updateTuningConfig(customId, {
      name: 'Updated custom',
      strings: customs[0]!.strings.map((stringConfig) => ({
        ...stringConfig,
        targetFrequency: stringConfig.targetFrequency + 0.5,
      })),
    });

    const updated = useTunerStore
      .getState()
      .tuningConfigs.find(({ id }) => id === customId);
    expect(updated?.name).toBe('Updated custom');
    expect(updated?.strings[0]?.targetFrequency).toBe(110.5);
  });

  it('rejects invalid tuning configurations when adding them', async () => {
    const useTunerStore = await loadStore();
    const invalidInput = createTuningConfigInput({
      strings: [
        {
          id: 'string-1',
          label: 'Invalid',
          targetFrequency: 0,
          order: 0,
        },
      ],
    });

    useTunerStore.getState().addTuningConfig(invalidInput);

    expect(getCustomConfigs(useTunerStore.getState().tuningConfigs)).toEqual([]);
  });

  it('keeps the existing configuration when an update is invalid', async () => {
    const useTunerStore = await loadStore();
    const input = createTuningConfigInput();
    useTunerStore.getState().addTuningConfig(input);

    const customs = getCustomConfigs(useTunerStore.getState().tuningConfigs);
    const customId = customs[0]!.id;

    useTunerStore.getState().updateTuningConfig(customId, {
      name: 'Updated',
      strings: [
        {
          id: 'string-1',
          label: 'Invalid',
          targetFrequency: 0,
          order: 0,
        },
      ],
    });

    expect(getCustomConfigs(useTunerStore.getState().tuningConfigs)).toEqual([
      customs[0],
    ]);
  });

  it('surfaces persistence failures without throwing', async () => {
    const useTunerStore = await loadStore();
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('Storage is full', 'QuotaExceededError');
      });

    expect(() =>
      useTunerStore.getState().addTuningConfig(createTuningConfigInput()),
    ).not.toThrow();
    expect(useTunerStore.getState().persistenceError).toBe(
      'Unable to save tuner settings. Browser storage may be full or unavailable.',
    );

    setItem.mockRestore();
  });

  it('keeps the active tuning config and string coherent when strings change', async () => {
    const useTunerStore = await loadStore();
    const input = createTuningConfigInput({
      strings: [
        {
          id: 'string-1',
          label: 'First',
          targetFrequency: 110,
          order: 0,
        },
        {
          id: 'string-2',
          label: 'Second',
          targetFrequency: 146.83,
          order: 1,
        },
      ],
    });

    useTunerStore.getState().addTuningConfig(input);
    const customs = getCustomConfigs(useTunerStore.getState().tuningConfigs);
    const customId = customs[0]!.id;

    useTunerStore.getState().setActiveTuningConfig(customId);
    useTunerStore.getState().setActiveString('string-2');
    useTunerStore.getState().updateTuningConfig(customId, {
      ...input,
      strings: [
        {
          id: 'string-3',
          label: 'Replacement',
          targetFrequency: 220,
          order: 0,
        },
      ],
    });

    const updated = useTunerStore
      .getState()
      .tuningConfigs.find(({ id }) => id === customId);
    expect(updated?.strings).toHaveLength(1);
    expect(updated?.strings[0]?.id).toBe('string-3');
    expect(useTunerStore.getState().activeTuningConfigId).toBe(customId);
    expect(useTunerStore.getState().activeStringId).toBe('string-3');
  });

  it('selects an existing tuning config and only strings belonging to it', async () => {
    const useTunerStore = await loadStore();
    const firstInput = createTuningConfigInput();
    const secondInput = createTuningConfigInput({
      name: 'Second tuning',
      instrumentId: 'bass',
      strings: [
        {
          id: 'other-string',
          label: 'Other',
          targetFrequency: 440,
          order: 0,
        },
      ],
    });

    useTunerStore.getState().addTuningConfig(firstInput);
    const firstCustoms = getCustomConfigs(useTunerStore.getState().tuningConfigs);
    const firstId = firstCustoms[0]!.id;

    useTunerStore.getState().addTuningConfig(secondInput);

    useTunerStore.getState().setActiveTuningConfig(firstId);

    expect(useTunerStore.getState().activeTuningConfigId).toBe(firstId);
    expect(useTunerStore.getState().activeStringId).toBe('string-1');

    useTunerStore.getState().setActiveString('other-string');
    expect(useTunerStore.getState().activeStringId).toBe('string-1');

    useTunerStore.getState().setActiveString('string-1');
    expect(useTunerStore.getState().activeStringId).toBe('string-1');
  });

  it('clears active selections when the active tuning config is removed', async () => {
    const useTunerStore = await loadStore();
    const input = createTuningConfigInput();
    useTunerStore.getState().addTuningConfig(input);

    const customs = getCustomConfigs(useTunerStore.getState().tuningConfigs);
    const customId = customs[0]!.id;

    useTunerStore.getState().setActiveTuningConfig(customId);
    useTunerStore.getState().removeTuningConfig(customId);

    expect(getCustomConfigs(useTunerStore.getState().tuningConfigs)).toEqual([]);
    expect(useTunerStore.getState().activeTuningConfigId).toBeNull();
    expect(useTunerStore.getState().activeStringId).toBeNull();
  });

  it('persists tuning configs and active selection in the versioned storage schema', async () => {
    const useTunerStore = await loadStore();
    const input = createTuningConfigInput();

    useTunerStore.getState().addTuningConfig(input);
    const customs = getCustomConfigs(useTunerStore.getState().tuningConfigs);
    const customId = customs[0]!.id;

    useTunerStore.getState().setActiveTuningConfig(customId);

    const stored = JSON.parse(
      window.localStorage.getItem(INSTRUMENTS_STORAGE_KEY) ?? '{}',
    );

    expect(stored).toEqual({
      state: {
        instruments: useTunerStore.getState().instruments,
        tuningConfigs: useTunerStore.getState().tuningConfigs,
        activeTuningConfigId: customId,
        activeStringId: useTunerStore.getState().activeStringId,
        instrumentOrientation: 'horizontal',
      },
      version: STORAGE_VERSION,
    });
  });

  it('hydrates valid persisted tuning configs and their active target', async () => {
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

    expect(getCustomConfigs(useTunerStore.getState().tuningConfigs)).toEqual([
      customConfig,
    ]);
    expect(useTunerStore.getState().tuningConfigs).toHaveLength(15);
    expect(useTunerStore.getState().activeTuningConfigId).toBe(customId);
    expect(useTunerStore.getState().activeStringId).toBe('string-1');
  });

  it('falls back safely when persisted JSON is invalid', async () => {
    window.localStorage.setItem(INSTRUMENTS_STORAGE_KEY, '{invalid json');

    const useTunerStore = await loadStore();

    expect(useTunerStore.persist.hasHydrated()).toBe(true);
    expect(useTunerStore.getState().tuningConfigs.map(({ id }) => id)).toEqual(
      CANONICAL_CONFIG_IDS,
    );
    expect(useTunerStore.getState().activeTuningConfigId).toBe('guitar-standard');
    expect(useTunerStore.getState().activeStringId).toBe('guitar-standard-string-1');
    expectPersistedCanonicalDefaults();
  });

  it('drops invalid tuning configs and missing active references during hydration', async () => {
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [
            createTuningConfig(),
            {
              id: 'invalid-config',
              instrumentId: 'guitar',
              name: 'Invalid config',
              type: 'custom' as const,
              isProtected: false,
              strings: [
                {
                  id: 'invalid-string',
                  label: 'Invalid',
                  targetFrequency: 0,
                  order: 0,
                },
              ],
              createdAt: 1,
              updatedAt: 1,
            },
          ],
          activeTuningConfigId: 'missing-config',
          activeStringId: 'missing-string',
        },
        version: STORAGE_VERSION,
      }),
    );

    const useTunerStore = await loadStore();

    expect(useTunerStore.getState().tuningConfigs).toHaveLength(15);
    expect(getCustomConfigs(useTunerStore.getState().tuningConfigs)).toHaveLength(
      1,
    );
    expect(useTunerStore.getState().activeTuningConfigId).toBe('guitar-standard');
    expect(useTunerStore.getState().activeStringId).toBe('guitar-standard-string-1');
  });

  it('rejects malformed tuning config fields without discarding valid configs', async () => {
    const validId = 'valid-custom';
    const validConfig = createTuningConfig({ id: validId });
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [
            validConfig,
            {
              id: 'invalid-label',
              instrumentId: 'guitar',
              name: 'Invalid label',
              type: 'custom' as const,
              isProtected: false,
              strings: [
                {
                  id: 'string-1',
                  label: 42 as unknown as string,
                  targetFrequency: 110,
                  order: 0,
                },
              ],
              createdAt: 1,
              updatedAt: 1,
            },
            {
              id: 42 as unknown as string,
              instrumentId: 'guitar',
              name: 'Invalid identifier',
              type: 'custom' as const,
              isProtected: false,
              strings: [
                {
                  id: 'string-1',
                  label: 'Valid',
                  targetFrequency: 110,
                  order: 0,
                },
              ],
              createdAt: 1,
              updatedAt: 1,
            },
            {
              id: '',
              instrumentId: 'guitar',
              name: 'Empty identifier',
              type: 'custom' as const,
              isProtected: false,
              strings: [
                {
                  id: 'string-1',
                  label: 'Valid',
                  targetFrequency: 110,
                  order: 0,
                },
              ],
              createdAt: 1,
              updatedAt: 1,
            },
            {
              id: 'empty-name',
              instrumentId: 'guitar',
              name: ' ',
              type: 'custom' as const,
              isProtected: false,
              strings: [
                {
                  id: 'string-1',
                  label: 'Valid',
                  targetFrequency: 110,
                  order: 0,
                },
              ],
              createdAt: 1,
              updatedAt: 1,
            },
            {
              id: 'invalid-note-name',
              instrumentId: 'guitar',
              name: 'Invalid note name',
              type: 'custom' as const,
              isProtected: false,
              strings: [
                {
                  id: 'string-1',
                  label: 'Valid',
                  targetFrequency: 110,
                  customNoteName: 42 as unknown as string,
                  order: 0,
                },
              ],
              createdAt: 1,
              updatedAt: 1,
            },
          ],
          activeTuningConfigId: validId,
          activeStringId: 'string-1',
        },
        version: STORAGE_VERSION,
      }),
    );

    const useTunerStore = await loadStore();

    expect(getCustomConfigs(useTunerStore.getState().tuningConfigs)).toEqual([
      validConfig,
    ]);
    expect(useTunerStore.getState().tuningConfigs).toHaveLength(15);
    expect(useTunerStore.getState().activeTuningConfigId).toBe(validId);
    expect(useTunerStore.getState().activeStringId).toBe('string-1');
  });

  it('falls back safely when persisted data uses an unsupported version', async () => {
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [createTuningConfigInput()],
          activeTuningConfigId: 'custom-1',
          activeStringId: 'string-1',
        },
        version: STORAGE_VERSION + 1,
      }),
    );

    const useTunerStore = await loadStore();

    expect(useTunerStore.getState().tuningConfigs.map(({ id }) => id)).toEqual(
      CANONICAL_CONFIG_IDS,
    );
    expect(useTunerStore.getState().activeTuningConfigId).toBe('guitar-standard');
    expect(useTunerStore.getState().activeStringId).toBe('guitar-standard-string-1');
    expectPersistedCanonicalDefaults();
  });

  it.each([
    ['a string version', '2'],
    ['a null version', null],
    ['a missing version', undefined],
  ])('falls back safely when persisted data has %s', async (_case, version) => {
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [],
          tuningConfigs: [createTuningConfigInput()],
          activeTuningConfigId: 'custom-1',
          activeStringId: 'string-1',
        },
        ...(version === undefined ? {} : { version }),
      }),
    );

    const useTunerStore = await loadStore();

    expect(useTunerStore.getState().tuningConfigs.map(({ id }) => id)).toEqual(
      CANONICAL_CONFIG_IDS,
    );
    expect(useTunerStore.getState().activeTuningConfigId).toBe('guitar-standard');
    expect(useTunerStore.getState().activeStringId).toBe('guitar-standard-string-1');
    expectPersistedCanonicalDefaults();
  });

  it('migrates v1 legacy instruments to custom tuning configs', async () => {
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
    const customConfig = useTunerStore
      .getState()
      .tuningConfigs.find(({ id }) => id === 'legacy-custom');

    expect(customConfig).toEqual({
      id: 'legacy-custom',
      instrumentId: 'guitar',
      name: 'Guitarra Seven Strings',
      type: 'custom',
      isProtected: false,
      strings: legacyInstrument.strings,
      createdAt: 11,
      updatedAt: 12,
    });
    expect(useTunerStore.getState().activeTuningConfigId).toBe('legacy-custom');
    expect(useTunerStore.getState().activeStringId).toBe('legacy-string-1');
  });

  it('replaces migrated default copies with canonical defaults exactly once', async () => {
    const legacyInstrument: InstrumentConfig = {
      id: 'guitar-standard',
      name: 'Guitarra (Standard)',
      strings: [
        {
          id: 'replacement-string',
          label: 'Replacement',
          targetFrequency: 999,
          order: 0,
        },
      ],
      createdAt: 1,
      updatedAt: 2,
    };
    const legacyCustom: InstrumentConfig = {
      id: 'legacy-custom',
      name: 'Guitarra Seven Strings',
      strings: [
        {
          id: 'legacy-string-1',
          label: 'First',
          targetFrequency: 82.41,
          order: 0,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    };
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [legacyInstrument, legacyCustom],
          activeInstrumentId: legacyCustom.id,
        },
        version: 1,
      }),
    );

    const useTunerStore = await loadStore();
    const ids = useTunerStore
      .getState()
      .tuningConfigs.map(({ id }) => id);

    expect(ids).toEqual([
      ...CANONICAL_CONFIG_IDS,
      'legacy-custom',
    ]);
    expect(
      useTunerStore
        .getState()
        .tuningConfigs.find(({ id }) => id === 'guitar-standard')
        ?.strings[0]?.targetFrequency,
    ).toBe(82.41);
  });

  it('falls back to guitar-standard and its first string when active legacy id is missing', async () => {
    const legacyCustom: InstrumentConfig = {
      id: 'legacy-custom',
      name: 'Guitarra Seven Strings',
      strings: [
        {
          id: 'legacy-string-1',
          label: 'First',
          targetFrequency: 82.41,
          order: 0,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    };
    window.localStorage.setItem(
      INSTRUMENTS_STORAGE_KEY,
      JSON.stringify({
        state: {
          instruments: [legacyCustom],
          activeInstrumentId: 'missing',
        },
        version: 1,
      }),
    );

    const useTunerStore = await loadStore();

    expect(useTunerStore.getState().activeTuningConfigId).toBe('guitar-standard');
    expect(useTunerStore.getState().activeStringId).toBe('guitar-standard-string-1');
  });
});