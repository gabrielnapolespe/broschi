/**
 * Unit tests for `useTuner`, covering two-stage start/stop lifecycle, microphone and
 * pitch-setup error handling, cancellation races, target-relative cents calculation,
 * unmount cleanup, and 500 ms sustained in-tune auto-advance behavior.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { playConfirmationTone } from '../services/audioFeedback';
import { useTunerStore } from '../stores/useTunerStore';
import type { PitchResult, TuningConfig } from '../types';
import { useTuner } from './useTuner';

vi.mock('../services/audioFeedback', () => ({
  playConfirmationTone: vi.fn(() => Promise.resolve()),
}));

// Module-level mock state that persists across hook calls
const microphoneMock = {
  stream: { current: null as MediaStream | null },
  audioContext: { current: null as AudioContext | null },
  isRequesting: { current: false },
  start: vi.fn<
    [],
    Promise<
      | {
          capture: { stream: MediaStream; audioContext: AudioContext };
          error: null;
        }
      | { capture: null; error: string }
    >
  >(),
  stop: vi.fn(),
};

const pitchMock = {
  pitch: { current: null as PitchResult | null },
  isStarting: { current: false },
  start: vi.fn<
    [AudioContext, MediaStream],
    Promise<
      { started: true; error: null } | { started: false; error: string }
    >
  >(),
  stop: vi.fn(),
};

const microphoneError = { current: null as string | null };
const pitchError = { current: null as string | null };

vi.mock('./useMicrophone', () => ({
  useMicrophone: () => ({
    get stream() {
      return microphoneMock.stream.current;
    },
    get audioContext() {
      return microphoneMock.audioContext.current;
    },
    get isRequesting() {
      return microphoneMock.isRequesting.current;
    },
    get error() {
      return microphoneError.current;
    },
    start: (...args: Parameters<typeof microphoneMock.start>) => {
      // Defer capture stream/audioContext resolution to when the promise settles
      return microphoneMock.start(...args).then((result) => {
        if (result.capture) {
          return {
            ...result,
            capture: {
              ...result.capture,
              stream: microphoneMock.stream.current ?? ({} as MediaStream),
              audioContext: microphoneMock.audioContext.current ?? ({} as AudioContext),
            },
          };
        }
        return result;
      });
    },
    stop: microphoneMock.stop,
  }),
}));

vi.mock('./usePitchDetection', () => ({
  usePitchDetection: () => ({
    get pitch() {
      return pitchMock.pitch.current;
    },
    get isStarting() {
      return pitchMock.isStarting.current;
    },
    get error() {
      return pitchError.current;
    },
    start: pitchMock.start,
    stop: pitchMock.stop,
  }),
}));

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
        label: 'Custom A',
        targetFrequency: 430,
        customNoteName: 'A custom',
        order: 0,
      },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('useTuner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    microphoneMock.stream.current = null;
    microphoneMock.audioContext.current = null;
    microphoneMock.isRequesting.current = false;
    microphoneError.current = null;
    pitchMock.pitch.current = null;
    pitchMock.isStarting.current = false;
    pitchError.current = null;

    microphoneMock.start.mockResolvedValue({
      capture: { stream: {} as MediaStream, audioContext: {} as AudioContext },
      error: null,
    });
    microphoneMock.stop.mockImplementation(() => undefined);
    pitchMock.start.mockResolvedValue({ started: true, error: null });
    pitchMock.stop.mockImplementation(() => undefined);

    useTunerStore.setState({
      tuningConfigs: [],
      activeTuningConfigId: null,
      activeStringId: null,
      isListening: false,
      microphoneError: null,
      detectedPitch: null,
    });
  });

  it('starts both capture stages and marks the tuner as listening', async () => {
    const context = {} as AudioContext;
    const stream = {} as MediaStream;
    microphoneMock.audioContext.current = context;
    microphoneMock.stream.current = stream;
    const { result } = renderHook(() => useTuner());

    await act(async () => {
      await result.current.start();
    });

    expect(microphoneMock.start).toHaveBeenCalledTimes(1);
    expect(pitchMock.start).toHaveBeenCalledWith(context, stream);
    expect(result.current.isListening).toBe(true);
    expect(useTunerStore.getState().isListening).toBe(true);
  });

  it('stops capture and marks the tuner as idle', async () => {
    const { result } = renderHook(() => useTuner());

    act(() => result.current.stop());

    expect(pitchMock.stop).toHaveBeenCalledTimes(1);
    expect(microphoneMock.stop).toHaveBeenCalledTimes(1);
    expect(result.current.isListening).toBe(false);
    expect(useTunerStore.getState().isListening).toBe(false);
  });

  it('reports microphone failure without starting pitch detection', async () => {
    microphoneMock.start.mockImplementation(async () => {
      microphoneError.current = 'Microphone permission was denied.';
      return { capture: null, error: microphoneError.current };
    });
    const { result } = renderHook(() => useTuner());

    await act(async () => {
      await result.current.start();
    });

    expect(pitchMock.start).not.toHaveBeenCalled();
    expect(useTunerStore.getState().microphoneError).toBe(
      'Microphone permission was denied.',
    );
    expect(result.current.isListening).toBe(false);
  });

  it('reports pitch setup failure and releases capture', async () => {
    pitchMock.start.mockImplementation(async () => {
      pitchError.current = 'Unable to start pitch detection.';
      return { started: false, error: pitchError.current };
    });
    const { result } = renderHook(() => useTuner());

    await act(async () => {
      await result.current.start();
    });

    expect(microphoneMock.stop).toHaveBeenCalledTimes(1);
    expect(useTunerStore.getState().microphoneError).toBe(
      'Unable to start pitch detection.',
    );
  });

  it('identifies the nearest note while measuring cents against the exact custom target', () => {
    const config = createTuningConfig();
    useTunerStore.setState({
      tuningConfigs: [config],
      activeTuningConfigId: config.id,
      activeStringId: config.strings[0]?.id ?? null,
    });
    pitchMock.pitch.current = {
      frequency: 440,
      clarity: 0.95,
      timestamp: 1,
    };

    const { result } = renderHook(() => useTuner());

    expect(result.current.note?.noteName).toBe('A');
    expect(result.current.note?.octave).toBe(4);
    expect(result.current.cents).toBeCloseTo(39.8, 2);
    expect(useTunerStore.getState().detectedPitch).toEqual(pitchMock.pitch.current);
  });

  it('cancels a pending tuner start when stop is called during microphone request', async () => {
    let resolveMic: (value: { capture: { stream: MediaStream; audioContext: AudioContext }; error: null }) => void;
    const micPromise = new Promise<{ capture: { stream: MediaStream; audioContext: AudioContext }; error: null }>((resolve) => {
      resolveMic = resolve;
    });
    microphoneMock.start.mockImplementation(() => micPromise);
    microphoneMock.stop.mockImplementation(() => undefined);
    const { result } = renderHook(() => useTuner());

    // Start the async start, but don't await yet
    const startPromise = result.current.start();

    // Stop before microphone resolves
    act(() => result.current.stop());

    // Now resolve microphone
    const stream = { getTracks: vi.fn(() => []) } as unknown as MediaStream;
    const context = { close: vi.fn().mockResolvedValue(undefined) } as unknown as AudioContext;
    microphoneMock.stream.current = stream;
    microphoneMock.audioContext.current = context;
    resolveMic!({ capture: { stream, audioContext: context }, error: null });

    await act(async () => {
      await startPromise;
    });

    // Pitch detection should not have been started
    expect(pitchMock.start).not.toHaveBeenCalled();
    // stop() tore down what it knew about, then the late capture is released
    // again through the microphone hook.
    expect(microphoneMock.stop).toHaveBeenCalledTimes(2);
    expect(result.current.isListening).toBe(false);
    expect(useTunerStore.getState().isListening).toBe(false);
  });

  it('cancels a pending tuner start when stop is called during pitch setup', async () => {
    let resolvePitch: (value: { started: true; error: null }) => void;
    const pitchPromise = new Promise<{ started: true; error: null }>((resolve) => {
      resolvePitch = resolve;
    });
    pitchMock.start.mockImplementation(() => pitchPromise);

    // Provide a proper mock stream for the microphone capture
    const mockStream = { getTracks: vi.fn(() => [{ stop: vi.fn() }]) } as unknown as MediaStream;
    const mockContext = { close: vi.fn().mockResolvedValue(undefined) } as unknown as AudioContext;
    microphoneMock.stream.current = mockStream;
    microphoneMock.audioContext.current = mockContext;

    const { result } = renderHook(() => useTuner());

    // Start the async start, but don't await yet
    const startPromise = result.current.start();

    // Let the microphone stage settle so pitch setup is the pending stage
    await act(async () => {});

    // Stop before pitch detection resolves
    act(() => result.current.stop());

    // Now resolve pitch
    resolvePitch!({ started: true, error: null });

    await act(async () => {
      await startPromise;
    });

    // stop() ran before the pitch node existed, so the abort path has to
    // release the detection loop it just created. Both stages are released.
    expect(pitchMock.stop).toHaveBeenCalledTimes(2);
    expect(microphoneMock.stop).toHaveBeenCalledTimes(2);
    expect(result.current.isListening).toBe(false);
    expect(useTunerStore.getState().isListening).toBe(false);
  });

  it('resets state and releases resources on unmount', async () => {
    const { result, unmount } = renderHook(() => useTuner());

    await act(async () => {
      await result.current.start();
    });

    unmount();

    expect(pitchMock.stop).toHaveBeenCalledTimes(1);
    expect(microphoneMock.stop).toHaveBeenCalledTimes(1);
    expect(useTunerStore.getState().isListening).toBe(false);
    expect(useTunerStore.getState().detectedPitch).toBeNull();
    expect(useTunerStore.getState().microphoneError).toBeNull();
  });

  describe('auto-advance to the next string', () => {
    // A4 and C#5 targets, stored out of order on purpose: the advance must
    // follow the `order` field, not the array position.
    const AUTO_ADVANCE_CONFIG: TuningConfig = {
      id: 'auto-advance-config',
      instrumentId: 'guitar',
      name: 'Auto advance',
      type: 'custom',
      isProtected: false,
      strings: [
        {
          id: 'auto-string-2',
          label: 'C#5',
          targetFrequency: 554.37,
          order: 1,
        },
        {
          id: 'auto-string-1',
          label: 'A4',
          targetFrequency: 440,
          order: 0,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    };

    function activateString(stringId: string): void {
      useTunerStore.setState({
        tuningConfigs: [AUTO_ADVANCE_CONFIG],
        activeTuningConfigId: AUTO_ADVANCE_CONFIG.id,
        activeStringId: stringId,
      });
    }

    function setDetectedFrequency(frequency: number): void {
      act(() => {
        useTunerStore.setState({
          detectedPitch: { frequency, clarity: 0.95, timestamp: 1 },
        });
      });
    }

    async function advanceTime(milliseconds: number): Promise<void> {
      await act(async () => {
        vi.advanceTimersByTime(milliseconds);
      });
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('advances to the next string when the pitch stays within 5 cents for 500ms', async () => {
      activateString('auto-string-1');
      const { result } = renderHook(() => useTuner());

      setDetectedFrequency(440);
      await advanceTime(500);

      expect(playConfirmationTone).toHaveBeenCalledTimes(1);
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-2');
      expect(result.current.targetString?.id).toBe('auto-string-2');
    });

    it('does not advance before the 500ms in-tune window elapses', async () => {
      activateString('auto-string-1');
      renderHook(() => useTuner());

      setDetectedFrequency(440);
      await advanceTime(490);

      expect(playConfirmationTone).not.toHaveBeenCalled();
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-1');
    });

    it('does not advance while the pitch is more than 5 cents away', async () => {
      activateString('auto-string-1');
      renderHook(() => useTuner());

      // ~77 cents above the 440 Hz target.
      setDetectedFrequency(460);
      await advanceTime(1_000);

      expect(playConfirmationTone).not.toHaveBeenCalled();
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-1');
    });

    it('does not advance when no pitch has been detected', async () => {
      activateString('auto-string-1');
      renderHook(() => useTuner());

      await advanceTime(1_000);

      expect(playConfirmationTone).not.toHaveBeenCalled();
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-1');
    });

    it('stops at the last string instead of wrapping around', async () => {
      activateString('auto-string-2');
      renderHook(() => useTuner());

      setDetectedFrequency(554.37);
      await advanceTime(1_000);

      expect(playConfirmationTone).not.toHaveBeenCalled();
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-2');
    });

    it('restarts the in-tune window when the pitch drifts out of tune', async () => {
      activateString('auto-string-1');
      renderHook(() => useTuner());

      setDetectedFrequency(440);
      await advanceTime(300);

      setDetectedFrequency(460);
      await advanceTime(300);

      expect(useTunerStore.getState().activeStringId).toBe('auto-string-1');

      setDetectedFrequency(440);
      await advanceTime(500);

      expect(playConfirmationTone).toHaveBeenCalledTimes(1);
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-2');
    });

    it('clears a pending advance when the hook unmounts', async () => {
      activateString('auto-string-1');
      const { unmount } = renderHook(() => useTuner());

      setDetectedFrequency(440);
      unmount();
      await advanceTime(1_000);

      expect(playConfirmationTone).not.toHaveBeenCalled();
      expect(useTunerStore.getState().activeStringId).toBe('auto-string-1');
    });
  });
});