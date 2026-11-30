/**
 * Unit tests for tuner domain validators (V1 and V2), public barrel re-exports,
 * legacy instrument-name inference, and V1-to-V2 storage migration.
 */
import { describe, expect, it } from 'vitest';

import {
  BASE_INSTRUMENTS as PUBLIC_BASE_INSTRUMENTS,
  TUNING_VALIDATION as PUBLIC_TUNING_VALIDATION,
} from '../../types';
import { DEFAULT_TUNINGS } from './constants/defaultTunings';
import {
  TUNING_VALIDATION,
  inferInstrumentIdFromLegacyName,
  migrateV1ToV2,
  validateInstrumentConfig,
  validateStringConfig,
  validateTuningConfig,
  validateTuningString,
  type InstrumentConfig,
  type StringConfig,
  type TuningConfig,
  type TuningString,
} from './types';

const validString: StringConfig = {
  id: 'string-1',
  label: 'Low E',
  targetFrequency: 82.41,
  customNoteName: 'E₂',
  order: 0,
};

function createInstrument(strings: StringConfig[]): InstrumentConfig {
  return {
    id: 'instrument-1',
    name: 'My 7-string Guitar',
    strings,
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('validateStringConfig', () => {
  it('accepts a custom finite target frequency and non-empty label', () => {
    expect(validateStringConfig(validString)).toEqual([]);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 20_000])(
    'rejects invalid target frequency %s',
    (targetFrequency) => {
      expect(
        validateStringConfig({ ...validString, targetFrequency }),
      ).not.toEqual([]);
    },
  );

  it.each(['', '   ', 'x'.repeat(51)])('rejects invalid label %j', (label) => {
    expect(validateStringConfig({ ...validString, label })).not.toEqual([]);
  });
});

describe('validateInstrumentConfig', () => {
  it('accepts between one and twenty-four strings with contiguous orders', () => {
    const strings = Array.from({ length: 24 }, (_, order) => ({
      ...validString,
      id: `string-${order}`,
      order,
    }));

    expect(validateInstrumentConfig(createInstrument(strings))).toEqual([]);
  });

  it('rejects an instrument without strings', () => {
    expect(validateInstrumentConfig(createInstrument([]))).not.toEqual([]);
  });

  it('rejects an instrument with more than twenty-four strings', () => {
    const strings = Array.from({ length: 25 }, (_, order) => ({
      ...validString,
      id: `string-${order}`,
      order,
    }));

    expect(validateInstrumentConfig(createInstrument(strings))).not.toEqual([]);
  });

  it('rejects duplicate string orders', () => {
    const strings = [
      { ...validString, id: 'string-1', order: 0 },
      { ...validString, id: 'string-2', order: 0 },
    ];

    expect(validateInstrumentConfig(createInstrument(strings))).not.toEqual([]);
  });

  it('rejects non-contiguous string orders', () => {
    const strings = [
      { ...validString, id: 'string-1', order: 0 },
      { ...validString, id: 'string-2', order: 2 },
    ];

    expect(validateInstrumentConfig(createInstrument(strings))).not.toEqual([]);
  });
});

const validTuningString: TuningString = {
  id: 'tuning-string-1',
  label: 'Low E',
  targetFrequency: 82.41,
  customNoteName: 'E₂',
  order: 0,
};

function createTuningConfig(
  strings: TuningString[],
  overrides: Partial<TuningConfig> = {},
): TuningConfig {
  return {
    id: 'tuning-config-1',
    instrumentId: 'guitar',
    name: 'Standard',
    type: 'default',
    isProtected: true,
    strings,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe('validateTuningString', () => {
  it('accepts a finite positive frequency with a required label', () => {
    expect(validateTuningString(validTuningString)).toEqual([]);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 0.009, 20_000])(
    'rejects invalid target frequency %s',
    (targetFrequency) => {
      expect(
        validateTuningString({ ...validTuningString, targetFrequency }),
      ).not.toEqual([]);
    },
  );

  it.each(['', '   '])('rejects invalid label %j', (label) => {
    expect(validateTuningString({ ...validTuningString, label })).not.toEqual([]);
  });

  it('rejects a negative string order', () => {
    expect(
      validateTuningString({ ...validTuningString, order: -1 }),
    ).not.toEqual([]);
  });

  it('rejects an empty string id', () => {
    expect(
      validateTuningString({ ...validTuningString, id: '' }),
    ).not.toEqual([]);
  });
});

describe('public tuner API', () => {
  it('exposes validation boundaries through the public barrel', () => {
    expect(PUBLIC_TUNING_VALIDATION).toEqual(TUNING_VALIDATION);
  });

  it('exposes base instruments through the public barrel', () => {
    expect(PUBLIC_BASE_INSTRUMENTS.map((instrument) => instrument.id)).toEqual([
      'guitar',
      'bass',
      'ukulele',
    ]);
  });
});

describe('inferInstrumentIdFromLegacyName', () => {
  it.each([
    ['Guitarra Open', 'guitar'],
    ['Guitar Open', 'guitar'],
    ['Bajo Drop', 'bass'],
    ['Bass Drop', 'bass'],
    ['Ukelele Low', 'ukulele'],
    ['Ukulele Low', 'ukulele'],
    ['Violin', 'guitar'],
  ])('maps %j to the %s instrument', (name, expectedInstrumentId) => {
    expect(inferInstrumentIdFromLegacyName(name)).toBe(expectedInstrumentId);
  });
});

describe('migrateV1ToV2', () => {
  const legacyCustom: InstrumentConfig = {
    id: 'legacy-custom',
    name: 'Guitarra Seven Strings',
    strings: [
      {
        id: 'legacy-string-2',
        label: 'Second',
        targetFrequency: 123.45,
        customNoteName: 'Custom second',
        order: 1,
      },
      {
        id: 'legacy-string-1',
        label: 'First',
        targetFrequency: 82.41,
        order: 0,
      },
    ],
    createdAt: 11,
    updatedAt: 12,
  };

  it('converts a legacy custom configuration without losing its data', () => {
    const migrated = migrateV1ToV2({
      instruments: [legacyCustom],
      activeInstrumentId: legacyCustom.id,
    });

    const custom = migrated.tuningConfigs.find(
      (config) => config.id === legacyCustom.id,
    );

    expect(custom).toEqual({
      id: 'legacy-custom',
      instrumentId: 'guitar',
      name: 'Guitarra Seven Strings',
      type: 'custom',
      isProtected: false,
      strings: legacyCustom.strings,
      createdAt: 11,
      updatedAt: 12,
    });
  });

  it('replaces persisted default copies with the canonical defaults exactly once', () => {
    const modifiedDefault: InstrumentConfig = {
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

    const migrated = migrateV1ToV2({
      instruments: [modifiedDefault, legacyCustom],
      activeInstrumentId: legacyCustom.id,
    });

    const ids = migrated.tuningConfigs.map((config) => config.id);
    expect(ids).toEqual([
      ...DEFAULT_TUNINGS.map((config) => config.id),
      'legacy-custom',
    ]);
    expect(
      migrated.tuningConfigs.find((config) => config.id === 'guitar-standard')
        ?.strings[0]?.targetFrequency,
    ).toBe(82.41);
  });

  it('restores the migrated active configuration and its first string by order', () => {
    const migrated = migrateV1ToV2({
      instruments: [legacyCustom],
      activeInstrumentId: legacyCustom.id,
    });

    expect(migrated.activeTuningConfigId).toBe('legacy-custom');
    expect(migrated.activeStringId).toBe('legacy-string-1');
  });

  it('falls back to guitar-standard and its first string when the active legacy id is missing', () => {
    const migrated = migrateV1ToV2({
      instruments: [legacyCustom],
      activeInstrumentId: 'missing',
    });

    expect(migrated.activeTuningConfigId).toBe('guitar-standard');
    expect(migrated.activeStringId).toBe('guitar-standard-string-1');
  });
});

describe('validateTuningConfig', () => {
  it('accepts twenty-four strings with contiguous orders', () => {
    const strings = Array.from({ length: 24 }, (_, order) => ({
      ...validTuningString,
      id: `tuning-string-${order}`,
      order,
    }));

    expect(validateTuningConfig(createTuningConfig(strings))).toEqual([]);
  });

  it('rejects more than the maximum number of strings', () => {
    const strings = Array.from({ length: 25 }, (_, order) => ({
      ...validTuningString,
      id: `tuning-string-${order}`,
      order,
    }));

    expect(validateTuningConfig(createTuningConfig(strings))).not.toEqual([]);
  });

  it('rejects a blank configuration name', () => {
    expect(
      validateTuningConfig(
        createTuningConfig([validTuningString], { name: '   ' }),
      ),
    ).not.toEqual([]);
  });

  it('rejects duplicate string orders', () => {
    const strings = [
      { ...validTuningString, id: 'tuning-string-1', order: 0 },
      { ...validTuningString, id: 'tuning-string-2', order: 0 },
    ];

    expect(validateTuningConfig(createTuningConfig(strings))).not.toEqual([]);
  });

  it('rejects non-contiguous string orders', () => {
    const strings = [
      { ...validTuningString, id: 'tuning-string-1', order: 0 },
      { ...validTuningString, id: 'tuning-string-2', order: 2 },
    ];

    expect(validateTuningConfig(createTuningConfig(strings))).not.toEqual([]);
  });

  it('rejects a default configuration that is not protected', () => {
    expect(
      validateTuningConfig(
        createTuningConfig([validTuningString], { isProtected: false }),
      ),
    ).not.toEqual([]);
  });

  it('exposes the configured validation boundaries', () => {
    expect(TUNING_VALIDATION.MAX_STRINGS).toBe(24);
    expect(TUNING_VALIDATION.MIN_FREQUENCY).toBe(0.01);
    expect(TUNING_VALIDATION.MAX_FREQUENCY).toBe(20_000);
  });
});
