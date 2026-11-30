/**
 * Unit tests for `ConfigDropdown`, covering preset grouping, option label
 * formatting, unknown-instrument fallback, disabled empty state, accessibility,
 * and draft creation/editing actions.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConfigDropdown } from './ConfigDropdown';
import { useTunerStore } from '../stores/useTunerStore';
import { useTuningConfig } from '../hooks/useTuningConfig';
import type { TuningConfig } from '../types';

vi.mock('../stores/useTunerStore', () => ({
  useTunerStore: vi.fn(),
}));

vi.mock('../hooks/useTuningConfig', () => ({
  useTuningConfig: vi.fn(),
}));

const guitarStandard: TuningConfig = {
  id: 'guitar-standard',
  instrumentId: 'guitar',
  name: 'Standard',
  type: 'default',
  isProtected: true,
  strings: [],
  createdAt: 0,
  updatedAt: 0,
};

const guitarDropD: TuningConfig = {
  id: 'guitar-drop-d',
  instrumentId: 'guitar',
  name: 'Drop D',
  type: 'default',
  isProtected: true,
  strings: [],
  createdAt: 0,
  updatedAt: 0,
};

const bassStandard: TuningConfig = {
  id: 'bass-standard-4-string',
  instrumentId: 'bass',
  name: 'Standard 4-String',
  type: 'default',
  isProtected: true,
  strings: [],
  createdAt: 0,
  updatedAt: 0,
};

const ukuleleLowG: TuningConfig = {
  id: 'ukulele-low-g',
  instrumentId: 'ukulele',
  name: 'Low G',
  type: 'default',
  isProtected: true,
  strings: [],
  createdAt: 0,
  updatedAt: 0,
};

const customConfig: TuningConfig = {
  id: 'custom-1',
  instrumentId: 'guitar',
  name: 'My Custom',
  type: 'custom',
  isProtected: false,
  strings: [],
  createdAt: 2,
  updatedAt: 2,
};

const allConfigs = [
  guitarStandard,
  guitarDropD,
  bassStandard,
  ukuleleLowG,
  customConfig,
];

interface StoreStateOverrides {
  tuningConfigs?: TuningConfig[];
  activeTuningConfigId?: string | null;
  setActiveTuningConfig?: ReturnType<typeof vi.fn>;
}

/** Configures the mocked Zustand selector with test state overrides. */
function mockStore(overrides: StoreStateOverrides = {}) {
  const setActiveTuningConfig =
    overrides.setActiveTuningConfig ?? vi.fn();
  const state = {
    tuningConfigs: overrides.tuningConfigs ?? allConfigs,
    activeTuningConfigId:
      'activeTuningConfigId' in overrides
        ? overrides.activeTuningConfigId
        : guitarStandard.id,
    setActiveTuningConfig,
  };

  (useTunerStore as unknown as ReturnType<typeof vi.fn>).mockImplementation(
    (selector) => selector(state),
  );

  return { setActiveTuningConfig };
}

/** Configures the mocked `useTuningConfig` hook with a spy for `createDraft`. */
function mockTuningConfig(createDraft: ReturnType<typeof vi.fn> = vi.fn()) {
  (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
    createDraft,
  });

  return { createDraft };
}

describe('ConfigDropdown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders select with all tuning configs as options', () => {
    mockStore();
    mockTuningConfig();

    render(<ConfigDropdown />);

    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Standard (Guitarra)',
      'Drop D (Guitarra)',
      'Standard 4-String (Bajo)',
      'Low G (Ukelele)',
      'My Custom (Guitarra)',
    ]);
  });

  it('shows active config as selected', () => {
    mockStore({ activeTuningConfigId: guitarDropD.id });
    mockTuningConfig();

    render(<ConfigDropdown />);

    expect(screen.getByRole('combobox')).toHaveValue(guitarDropD.id);
  });

  it('onChange calls setActiveTuningConfig with correct id', async () => {
    const user = userEvent.setup();
    const { setActiveTuningConfig } = mockStore();
    mockTuningConfig();

    render(<ConfigDropdown />);

    await user.selectOptions(screen.getByRole('combobox'), customConfig.id);

    expect(setActiveTuningConfig).toHaveBeenCalledWith(customConfig.id);
  });

  it('option label format: "{name} ({instrumentName})"', () => {
    mockStore({
      tuningConfigs: [bassStandard, ukuleleLowG],
      activeTuningConfigId: bassStandard.id,
    });
    mockTuningConfig();

    render(<ConfigDropdown />);

    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Standard 4-String (Bajo)',
      'Low G (Ukelele)',
    ]);
  });

  it('falls back to the raw instrument id when it is unknown', () => {
    const unknownInstrumentConfig: TuningConfig = {
      ...customConfig,
      id: 'custom-unknown-instrument',
      instrumentId: 'charango',
      name: 'Charango Tuning',
    };

    mockStore({
      tuningConfigs: [unknownInstrumentConfig],
      activeTuningConfigId: unknownInstrumentConfig.id,
    });
    mockTuningConfig();

    render(<ConfigDropdown />);

    expect(
      screen.getByRole('option', { name: 'Charango Tuning (charango)' }),
    ).toBeInTheDocument();
  });

  it('disabled when no configs', () => {
    mockStore({
      tuningConfigs: [],
      activeTuningConfigId: null,
    });
    mockTuningConfig();

    render(<ConfigDropdown />);

    expect(screen.getByRole('combobox')).toBeDisabled();
  });

  it('keeps the select enabled when configs exist', () => {
    mockStore();
    mockTuningConfig();

    render(<ConfigDropdown />);

    expect(screen.getByRole('combobox')).toBeEnabled();
  });

  it('exposes an accessible name for the select', () => {
    mockStore();
    mockTuningConfig();

    render(<ConfigDropdown />);

    expect(
      screen.getByRole('combobox', { name: 'Tuning configuration' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Tuning configuration')).toBe(
      screen.getByRole('combobox'),
    );
  });

  it('groups default configs before custom configs', () => {
    mockStore({
      tuningConfigs: [customConfig, guitarStandard, guitarDropD],
      activeTuningConfigId: guitarStandard.id,
    });
    mockTuningConfig();

    render(<ConfigDropdown />);

    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Standard (Guitarra)',
      'Drop D (Guitarra)',
      'My Custom (Guitarra)',
    ]);
    expect(screen.getByRole('group', { name: 'Default' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Custom' })).toBeInTheDocument();
  });

  it('renders a button to create a new configuration', async () => {
    const user = userEvent.setup();
    mockStore();
    const { createDraft } = mockTuningConfig();

    render(<ConfigDropdown />);

    await user.click(
      screen.getByRole('button', { name: '+ New Configuration' }),
    );

    expect(createDraft).toHaveBeenCalledWith(null);
  });

  it('renders an edit button that opens the active configuration', async () => {
    const user = userEvent.setup();
    mockStore({ activeTuningConfigId: customConfig.id });
    const { createDraft } = mockTuningConfig();

    render(<ConfigDropdown />);

    const editButton = screen.getByRole('button', { name: 'Edit My Custom' });
    await user.click(editButton);

    expect(createDraft).toHaveBeenCalledWith(customConfig.id);
  });

  it('disables the edit button when there is no active configuration', () => {
    mockStore({ tuningConfigs: [], activeTuningConfigId: null });
    mockTuningConfig();

    render(<ConfigDropdown />);

    expect(
      screen.getByRole('button', { name: 'Edit configuration' }),
    ).toBeDisabled();
  });
});