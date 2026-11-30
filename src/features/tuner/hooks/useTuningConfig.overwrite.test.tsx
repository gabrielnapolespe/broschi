/**
 * Unit tests focusing on `useTuningConfig` overwrite semantics, verifying custom config
 * updates, save-as-new cloning, and protection against overwriting built-in default configs.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { useTuningConfig } from './useTuningConfig';
import { TuningConfigProvider } from './TuningConfigContext';
import { useTunerStore } from '../stores/useTunerStore';
import { DEFAULT_TUNINGS } from '../constants/defaultTunings';
import { ReactNode } from 'react';

const defaultTuningConfigs = DEFAULT_TUNINGS.map((config) => ({
  ...config,
  strings: config.strings.map((s) => ({ ...s })),
}));

const customConfig = {
  id: 'custom-1',
  instrumentId: 'guitar',
  name: 'My Custom',
  type: 'custom' as const,
  isProtected: false,
  strings: defaultTuningConfigs[0]!.strings,
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

async function waitForDraft(
  result: { current: { draft: ReturnType<typeof useTuningConfig>['draft'] } },
) {
  await waitFor(() => {
    expect(result.current.draft).not.toBeNull();
  });
  return result.current.draft as NonNullable<typeof result.current.draft>;
}

// Wrapper to provide TuningConfigContext for tests
function wrapper({ children }: { children: ReactNode }) {
  return <TuningConfigProvider>{children}</TuningConfigProvider>;
}

describe('useTuningConfig - overwrite behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTunerStore.setState({
      tuningConfigs: defaultTuningConfigs,
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });
  });

  afterEach(() => {
    useTunerStore.setState({
      tuningConfigs: defaultTuningConfigs,
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });
  });

  it('saveDraft(overwrite: true) with custom baseConfigId calls updateTuningConfig', async () => {
    useTunerStore.setState({
      tuningConfigs: [...defaultTuningConfigs, customConfig],
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });

    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('custom-1');
    });

    await waitForDraft(result);

    act(() => {
      result.current.updateDraft('name', 'Updated Custom');
      result.current.saveDraft({ overwrite: true });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const updatedConfig = state.tuningConfigs.find((c) => c.id === 'custom-1');
      expect(updatedConfig?.name).toBe('Updated Custom');
    });
  }, 10000);

  it('saveDraft(overwrite: false) with custom baseConfigId calls addTuningConfig (creates new custom)', async () => {
    useTunerStore.setState({
      tuningConfigs: [...defaultTuningConfigs, customConfig],
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });

    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('custom-1');
    });

    await waitForDraft(result);

    act(() => {
      result.current.updateDraft('name', 'Another Custom');
      result.current.saveDraft({ overwrite: false });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const customConfigs = state.tuningConfigs.filter((c) => c.type === 'custom');
      expect(customConfigs).toHaveLength(2);
      const names = customConfigs.map((c) => c.name).sort();
      expect(names).toEqual(['Another Custom', 'My Custom']);
    });
  }, 10000);

  it('saveDraft(overwrite: true) with default baseConfigId blocks and sets validation error', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    await waitForDraft(result);

    act(() => {
      result.current.saveDraft({ overwrite: true });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const customConfigs = state.tuningConfigs.filter((c) => c.type === 'custom');
      expect(customConfigs).toHaveLength(0);
      expect(result.current.validationErrors).toContainEqual(
        expect.stringContaining('Cannot overwrite a default configuration'),
      );
    });
  }, 10000);

  it('saveDraft(overwrite: false) with default baseConfigId calls addTuningConfig (derived custom)', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    await waitForDraft(result);

    act(() => {
      result.current.saveDraft({ overwrite: false });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const customConfigs = state.tuningConfigs.filter((c) => c.type === 'custom');
      expect(customConfigs).toHaveLength(1);
      expect(customConfigs[0]!.name).toBe('Standard');
      expect(customConfigs[0]!.instrumentId).toBe('guitar');
      expect(customConfigs[0]!.strings).toHaveLength(6);
    });
  }, 10000);

  it('discardDraft resets draft to null and leaves store unchanged', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    await waitForDraft(result);

    act(() => {
      result.current.updateDraft('name', 'Modified Name');
      result.current.discardDraft();
    });

    expect(result.current.draft).toBeNull();
    expect(result.current.isDirty).toBe(false);

    const state = useTunerStore.getState();
    const standardConfig = state.tuningConfigs.find((c) => c.id === 'guitar-standard');
    expect(standardConfig?.name).toBe('Standard');
  });

  it('store updateTuningConfig rejects protected (default) configs', async () => {
    useTunerStore.setState({
      tuningConfigs: defaultTuningConfigs,
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });

    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    await waitForDraft(result);

    act(() => {
      result.current.updateDraft('name', 'Should Not Work');
      result.current.saveDraft({ overwrite: true });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const standardConfig = state.tuningConfigs.find((c) => c.id === 'guitar-standard');
      expect(standardConfig?.name).toBe('Standard');
      expect(result.current.validationErrors).toContainEqual(
        expect.stringContaining('Cannot overwrite a default configuration'),
      );
    });
  }, 10000);
});