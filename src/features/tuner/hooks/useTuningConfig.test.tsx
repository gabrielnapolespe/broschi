/**
 * Unit tests for `useTuningConfig`, covering draft creation, field and string mutations,
 * reordering, soft deletion, validation rules, discarding, and saving drafts to `useTunerStore`.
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

describe('useTuningConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTunerStore.setState({
      tuningConfigs: defaultTuningConfigs,
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });
  });

  afterEach(() => {
    // Reset store to default state
    useTunerStore.setState({
      tuningConfigs: defaultTuningConfigs,
      activeTuningConfigId: 'guitar-standard',
      activeStringId: 'guitar-standard-string-1',
    });
  });

  it('createDraft(null) creates empty draft with isNew=true, baseConfigId=null, isDirty=false', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    const draft = await waitForDraft(result);

    expect(draft.isNew).toBe(true);
    expect(draft.baseConfigId).toBeNull();
    expect(draft.isDirty).toBe(false);
    expect(draft.strings).toHaveLength(0);
  });

  it('createDraft("guitar-standard") clones config and sets baseConfigId', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    const draft = await waitForDraft(result);

    expect(draft.isNew).toBe(false);
    expect(draft.baseConfigId).toBe('guitar-standard');
    expect(draft.name).toBe('Standard');
    expect(draft.instrumentId).toBe('guitar');
    expect(draft.strings).toHaveLength(6);
    expect(draft.isDirty).toBe(false);
  });

  it('updateDraft sets isDirty=true and updates field', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.updateDraft('name', 'My Custom Tuning');
    });

    expect(result.current.draft!.name).toBe('My Custom Tuning');
    expect(result.current.draft!.isDirty).toBe(true);
  });

  it('updateStringDraft updates string field and sets isDirty', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    const draft = await waitForDraft(result);

    const stringId = draft.strings[0]!.id;

    act(() => {
      result.current.updateStringDraft(stringId, 'label', 'New Label');
    });

    expect(result.current.draft!.strings[0]!.label).toBe('New Label');
    expect(result.current.draft!.isDirty).toBe(true);
  });

  it('addStringDraft adds new string with isNew=true', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.addStringDraft();
    });

    expect(result.current.draft!.strings).toHaveLength(1);
    expect(result.current.draft!.strings[0]!.isNew).toBe(true);
    expect(result.current.draft!.isDirty).toBe(true);
  });

  it('removeStringDraft marks string as isDeleted=true', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    const draft = await waitForDraft(result);

    const stringId = draft.strings[0]!.id;

    act(() => {
      result.current.removeStringDraft(stringId);
    });

    expect(result.current.draft!.strings[0]!.isDeleted).toBe(true);
    expect(result.current.draft!.isDirty).toBe(true);
  });

  it('reorderStringDraft reorders strings and updates order', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    const draft = await waitForDraft(result);

    const originalFirstId = draft.strings[0]!.id;

    act(() => {
      result.current.reorderStringDraft(0, 5);
    });

    expect(result.current.draft!.strings[5]!.id).toBe(originalFirstId);
    expect(result.current.draft!.strings[0]!.order).toBe(0);
    expect(result.current.draft!.strings[5]!.order).toBe(5);
    expect(result.current.draft!.isDirty).toBe(true);
  });

  it('validateDraft rejects frequency <= 0', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.addStringDraft();
    });

    await waitFor(() => {
      expect(result.current.draft!.strings).toHaveLength(1);
    });

    const stringId = result.current.draft!.strings[0]!.id;

    act(() => {
      result.current.updateStringDraft(stringId, 'targetFrequency', '0');
      result.current.validateDraft();
    });

    expect(result.current.validationErrors).toContainEqual(
      expect.stringContaining('frequency must be a positive finite number'),
    );
  });

  it('validateDraft rejects non-finite frequency', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.addStringDraft();
    });

    await waitFor(() => {
      expect(result.current.draft!.strings).toHaveLength(1);
    });

    const stringId = result.current.draft!.strings[0]!.id;

    act(() => {
      result.current.updateStringDraft(stringId, 'targetFrequency', 'NaN');
      result.current.validateDraft();
    });

    expect(result.current.validationErrors).toContainEqual(
      expect.stringContaining('frequency must be a positive finite number'),
    );
  });

  it('validateDraft rejects empty label', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.addStringDraft();
    });

    await waitFor(() => {
      expect(result.current.draft!.strings).toHaveLength(1);
    });

    const stringId = result.current.draft!.strings[0]!.id;

    act(() => {
      result.current.updateStringDraft(stringId, 'label', '');
      result.current.validateDraft();
    });

    expect(result.current.validationErrors).toContainEqual(
      expect.stringContaining('label is required'),
    );
  });

  it('validateDraft rejects more than 24 strings', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    for (let i = 0; i < 25; i++) {
      act(() => {
        result.current.addStringDraft();
      });

      await waitFor(() => {
        expect(result.current.draft!.strings).toHaveLength(i + 1);
      });

      const stringId = result.current.draft!.strings[i]!.id;

      act(() => {
        result.current.updateStringDraft(stringId, 'label', `String ${i + 1}`);
        result.current.updateStringDraft(stringId, 'targetFrequency', '440');
      });
    }

    act(() => {
      result.current.validateDraft();
    });

    expect(result.current.validationErrors).toContainEqual(
      expect.stringContaining('Maximum 24 strings allowed'),
    );
  });

  it('discardDraft resets draft to null', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    await waitForDraft(result);

    act(() => {
      result.current.discardDraft();
    });

    expect(result.current.draft).toBeNull();
    expect(result.current.isDirty).toBe(false);
  });

  it('saveDraft(asNew: true) with baseConfigId=null calls addTuningConfig', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.updateDraft('name', 'Test Config');
    });

    await waitFor(() => {
      expect(result.current.draft!.name).toBe('Test Config');
    });

    act(() => {
      result.current.addStringDraft();
    });

    await waitFor(() => {
      expect(result.current.draft!.strings).toHaveLength(1);
    });

    const stringId = result.current.draft!.strings[0]!.id;

    act(() => {
      result.current.updateStringDraft(stringId, 'label', 'Test');
      result.current.updateStringDraft(stringId, 'targetFrequency', '440');
    });

    await waitFor(() => {
      expect(result.current.draft!.strings[0]!.label).toBe('Test');
      expect(result.current.draft!.strings[0]!.targetFrequency).toBe('440');
    });

    act(() => {
      result.current.saveDraft({ asNew: true });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const customConfigs = state.tuningConfigs.filter((c) => c.type === 'custom');
      expect(customConfigs).toHaveLength(1);
      expect(customConfigs[0]!.name).toBe('Test Config');
      expect(customConfigs[0]!.strings).toHaveLength(1);
      expect(customConfigs[0]!.strings[0]!.label).toBe('Test');
      expect(customConfigs[0]!.strings[0]!.targetFrequency).toBe(440);
    });

    expect(result.current.draft).toBeNull();
  }, 10000);

  it('saveDraft(asNew: true) with baseConfigId of default creates derived custom', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft('guitar-standard');
    });

    await waitForDraft(result);

    act(() => {
      result.current.saveDraft({ asNew: true });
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

  it('saveDraft does not save when validation errors exist', async () => {
    const { result } = renderHook(() => useTuningConfig(), { wrapper });

    act(() => {
      result.current.createDraft(null);
    });

    await waitForDraft(result);

    act(() => {
      result.current.addStringDraft();
    });

    await waitFor(() => {
      expect(result.current.draft!.strings).toHaveLength(1);
    });

    // No label or frequency set
    act(() => {
      result.current.saveDraft({ asNew: true });
    });

    await waitFor(() => {
      const state = useTunerStore.getState();
      const customConfigs = state.tuningConfigs.filter((c) => c.type === 'custom');
      expect(customConfigs).toHaveLength(0);
      expect(result.current.validationErrors.length).toBeGreaterThan(0);
    });
  }, 10000);
});