/**
 * Unit tests for `useActiveStringInTune`, verifying threshold boundaries, target-string
 * matching, invalid frequency handling, and minimal re-renders when the boolean does not flip.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useTunerStore } from '../stores/useTunerStore';
import { IN_TUNE_CENTS_THRESHOLD } from '../tunerConstants';
import type { PitchResult, TuningConfig } from '../types';
import { useActiveStringInTune } from './useActiveStringInTune';

const LOW_STRING_FREQUENCY = 82.41;
const HIGH_STRING_FREQUENCY = 110;

/** Cents away from the target, converted back into a frequency. */
function frequencyAtCents(targetFrequency: number, cents: number): number {
  return targetFrequency * 2 ** (cents / 1200);
}

function createTuningConfig(): TuningConfig {
  return {
    id: 'custom-config-1',
    instrumentId: 'guitar',
    name: 'Custom tuning',
    type: 'custom',
    isProtected: false,
    strings: [
      {
        id: 'string-1',
        label: 'E2',
        targetFrequency: LOW_STRING_FREQUENCY,
        order: 0,
      },
      {
        id: 'string-2',
        label: 'A2',
        targetFrequency: HIGH_STRING_FREQUENCY,
        order: 1,
      },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
}

function selectActiveString(activeStringId: string | null): void {
  const config = createTuningConfig();

  useTunerStore.setState({
    tuningConfigs: [config],
    activeTuningConfigId: config.id,
    activeStringId,
  });
}

function detectFrequency(frequency: number): void {
  const pitch: PitchResult = {
    frequency,
    clarity: 0.95,
    timestamp: 1,
  };

  useTunerStore.getState().setDetectedPitch(pitch);
}

describe('useActiveStringInTune', () => {
  beforeEach(async () => {
    if (!useTunerStore.persist.hasHydrated()) {
      await new Promise<void>((resolve) => {
        const unsubscribe = useTunerStore.persist.onFinishHydration(() => {
          unsubscribe();
          resolve();
        });
      });
    }

    useTunerStore.setState({
      tuningConfigs: [],
      activeTuningConfigId: null,
      activeStringId: null,
      isListening: false,
      microphoneError: null,
      detectedPitch: null,
    });
  });

  it('reports out of tune when no pitch has been detected', () => {
    selectActiveString('string-1');

    const { result } = renderHook(() => useActiveStringInTune());

    expect(result.current).toBe(false);
  });

  it('reports out of tune when no string is selected', () => {
    selectActiveString(null);
    detectFrequency(LOW_STRING_FREQUENCY);

    const { result } = renderHook(() => useActiveStringInTune());

    expect(result.current).toBe(false);
  });

  it('reports out of tune when the selected string is unknown', () => {
    selectActiveString('missing-string');
    detectFrequency(LOW_STRING_FREQUENCY);

    const { result } = renderHook(() => useActiveStringInTune());

    expect(result.current).toBe(false);
  });

  it('reports in tune when the detected frequency matches the active target', () => {
    selectActiveString('string-1');
    detectFrequency(LOW_STRING_FREQUENCY);

    const { result } = renderHook(() => useActiveStringInTune());

    expect(result.current).toBe(true);
  });

  it('reports in tune within the tolerance and out of tune beyond it', () => {
    selectActiveString('string-1');

    const sharpButClose = frequencyAtCents(
      LOW_STRING_FREQUENCY,
      IN_TUNE_CENTS_THRESHOLD - 0.1,
    );
    const flatButClose = frequencyAtCents(
      LOW_STRING_FREQUENCY,
      -(IN_TUNE_CENTS_THRESHOLD - 0.1),
    );
    const tooSharp = frequencyAtCents(
      LOW_STRING_FREQUENCY,
      IN_TUNE_CENTS_THRESHOLD + 0.1,
    );
    const tooFlat = frequencyAtCents(
      LOW_STRING_FREQUENCY,
      -(IN_TUNE_CENTS_THRESHOLD + 0.1),
    );

    const { result } = renderHook(() => useActiveStringInTune());

    act(() => detectFrequency(sharpButClose));
    expect(result.current).toBe(true);

    act(() => detectFrequency(flatButClose));
    expect(result.current).toBe(true);

    act(() => detectFrequency(tooSharp));
    expect(result.current).toBe(false);

    act(() => detectFrequency(tooFlat));
    expect(result.current).toBe(false);
  });

  it('measures the deviation against the selected string, not the nearest note', () => {
    selectActiveString('string-1');
    detectFrequency(HIGH_STRING_FREQUENCY);

    const { result } = renderHook(() => useActiveStringInTune());

    expect(result.current).toBe(false);

    act(() => useTunerStore.getState().setActiveString('string-2'));

    expect(result.current).toBe(true);
  });

  it('reports out of tune for invalid frequencies', () => {
    selectActiveString('string-1');
    detectFrequency(Number.NaN);

    const { result } = renderHook(() => useActiveStringInTune());

    expect(result.current).toBe(false);

    act(() => detectFrequency(0));

    expect(result.current).toBe(false);
  });

  it('does not re-render while the derived boolean stays the same', () => {
    selectActiveString('string-1');
    detectFrequency(LOW_STRING_FREQUENCY);

    let renderCount = 0;
    const { result } = renderHook(() => {
      renderCount += 1;
      return useActiveStringInTune();
    });

    const rendersAfterMount = renderCount;
    expect(result.current).toBe(true);

    act(() =>
      detectFrequency(
        frequencyAtCents(LOW_STRING_FREQUENCY, IN_TUNE_CENTS_THRESHOLD - 0.1),
      ),
    );

    expect(result.current).toBe(true);
    expect(renderCount).toBe(rendersAfterMount);
  });

  it('re-renders when the derived boolean flips', () => {
    selectActiveString('string-1');
    detectFrequency(LOW_STRING_FREQUENCY);

    let renderCount = 0;
    const { result } = renderHook(() => {
      renderCount += 1;
      return useActiveStringInTune();
    });

    const rendersAfterMount = renderCount;
    expect(result.current).toBe(true);

    act(() =>
      detectFrequency(
        frequencyAtCents(LOW_STRING_FREQUENCY, IN_TUNE_CENTS_THRESHOLD + 0.1),
      ),
    );

    expect(result.current).toBe(false);
    expect(renderCount).toBeGreaterThan(rendersAfterMount);
  });
});
