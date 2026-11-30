/**
 * Unit tests for `usePitchDetection`, verifying worklet loading, zero-gain sink routing,
 * message validation, EMA smoothing (alpha = 0.3), start deduplication, cancellation races, and cleanup.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioEngine } from '../../audio-engine';
import { AudioEngineProvider } from '../../audio-engine';
import { usePitchDetection } from './usePitchDetection';

interface MockMessagePort {
  onmessage: ((event: MessageEvent) => void) | null;
  close: ReturnType<typeof vi.fn>;
}

interface MockPitchNode {
  port: MockMessagePort;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
  gain: { value: number };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockAudioContext {
  audioWorklet: { addModule: ReturnType<typeof vi.fn> };
  createMediaStreamSource: ReturnType<typeof vi.fn>;
  createGain: ReturnType<typeof vi.fn>;
  destination: AudioNode;
  close: ReturnType<typeof vi.fn>;
  state: AudioContextState;
}

function createPitchNode(): MockPitchNode {
  return {
    port: {
      onmessage: null,
      close: vi.fn(),
    },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
}

function createGainNode(): MockGainNode {
  return {
    gain: { value: 1 },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
}

function createAudioContext(): MockAudioContext {
  return {
    audioWorklet: { addModule: vi.fn().mockResolvedValue(undefined) },
    createMediaStreamSource: vi.fn(),
    createGain: vi.fn(),
    destination: {} as AudioNode,
    close: vi.fn().mockResolvedValue(undefined),
    state: 'running',
  };
}

function renderHookWithProvider<T>(callback: () => T) {
  return renderHook(callback, {
    wrapper: AudioEngineProvider,
  });
}

describe('usePitchDetection', () => {
  let pitchNode: MockPitchNode;
  let silentGainNode: MockGainNode;
  let audioContext: MockAudioContext;
  let sourceNode: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
  let engine: AudioEngine;

  beforeEach(() => {
    vi.clearAllMocks();
    AudioEngine.resetInstance();
    engine = AudioEngine.getInstance();
    pitchNode = createPitchNode();
    silentGainNode = createGainNode();
    audioContext = createAudioContext();
    sourceNode = { connect: vi.fn(), disconnect: vi.fn() };
    audioContext.createMediaStreamSource.mockReturnValue(sourceNode);
    // First createGain call belongs to AudioEngine masterGain; subsequent calls are the hook's silent sink.
    audioContext.createGain.mockReturnValueOnce(createGainNode()).mockReturnValue(silentGainNode);

    vi.stubGlobal('AudioContext', vi.fn(() => audioContext));

    // Mock the engine's methods
    vi.spyOn(engine, 'loadPitchDetectionModule').mockResolvedValue(undefined);
    vi.spyOn(engine, 'createPitchDetectionNode').mockReturnValue(pitchNode as unknown as AudioWorkletNode);
  });

  afterEach(() => {
    AudioEngine.resetInstance();
    vi.unstubAllGlobals();
  });

  it('loads the worklet and routes through a zero-gain sink so microphone audio is not played back', async () => {
    const stream = {} as MediaStream;
    const { result } = renderHookWithProvider(() => usePitchDetection());

    await act(async () => {
      await expect(
        result.current.start(
          audioContext as unknown as AudioContext,
          stream,
        ),
      ).resolves.toEqual({ started: true, error: null });
    });

    expect(engine.loadPitchDetectionModule).toHaveBeenCalledTimes(1);
    expect(audioContext.createMediaStreamSource).toHaveBeenCalledWith(stream);
    expect(engine.createPitchDetectionNode).toHaveBeenCalledTimes(1);
    expect(silentGainNode.gain.value).toBe(0);
    expect(sourceNode.connect).toHaveBeenCalledWith(pitchNode);
    expect(pitchNode.connect).toHaveBeenCalledWith(silentGainNode);
    expect(pitchNode.connect).not.toHaveBeenCalledWith(audioContext.destination);
    expect(silentGainNode.connect).toHaveBeenCalledWith(audioContext.destination);
    expect(result.current.error).toBeNull();
  });

  it('ignores malformed, non-finite, and low-clarity messages', async () => {
    const { result } = renderHookWithProvider(() => usePitchDetection());
    await act(async () => {
      await result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
    });

    act(() => {
      pitchNode.port.onmessage?.(
        new MessageEvent('message', { data: { frequency: Number.NaN, clarity: 1 } }),
      );
      pitchNode.port.onmessage?.(
        new MessageEvent('message', { data: { frequency: 440, clarity: 0.69 } }),
      );
      pitchNode.port.onmessage?.(
        new MessageEvent('message', { data: { frequency: 440 } }),
      );
    });

    expect(result.current.pitch).toBeNull();
  });

  it('accepts valid pitch messages and applies EMA with alpha 0.3', async () => {
    const { result } = renderHookWithProvider(() => usePitchDetection());
    await act(async () => {
      await result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
    });

    act(() => {
      pitchNode.port.onmessage?.(
        new MessageEvent('message', { data: { frequency: 200, clarity: 0.9 } }),
      );
    });
    expect(result.current.pitch?.frequency).toBe(200);

    act(() => {
      pitchNode.port.onmessage?.(
        new MessageEvent('message', { data: { frequency: 300, clarity: 0.9 } }),
      );
    });

    expect(result.current.pitch?.frequency).toBeCloseTo(230, 5);
    expect(result.current.pitch?.clarity).toBe(0.9);
  });

  it('shares an in-flight setup across duplicate starts', async () => {
    const { result } = renderHookWithProvider(() => usePitchDetection());

    await act(async () => {
      const first = result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
      const second = result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
      await expect(Promise.all([first, second])).resolves.toEqual([
        { started: true, error: null },
        { started: true, error: null },
      ]);
    });

    expect(engine.loadPitchDetectionModule).toHaveBeenCalledTimes(1);
  });

  it('disconnects the graph, closes the port and context, and clears pitch', async () => {
    const { result } = renderHookWithProvider(() => usePitchDetection());
    await act(async () => {
      await result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
    });
    act(() => {
      pitchNode.port.onmessage?.(
        new MessageEvent('message', { data: { frequency: 440, clarity: 1 } }),
      );
    });

    act(() => result.current.stop());

    expect(sourceNode.connect).toHaveBeenCalledTimes(1);
    expect(pitchNode.disconnect).toHaveBeenCalledTimes(1);
    expect(silentGainNode.disconnect).toHaveBeenCalledTimes(1);
    expect(pitchNode.port.close).toHaveBeenCalledTimes(1);
    expect(result.current.pitch).toBeNull();
  });

  it('releases the graph when unmounted', async () => {
    const { result, unmount } = renderHookWithProvider(() => usePitchDetection());
    await act(async () => {
      await result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
    });

    unmount();

    expect(pitchNode.disconnect).toHaveBeenCalledTimes(1);
    expect(silentGainNode.disconnect).toHaveBeenCalledTimes(1);
    expect(pitchNode.port.close).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending worklet setup when stop is called', async () => {
    let resolveModule: () => void;
    const modulePromise = new Promise<void>((resolve) => {
      resolveModule = resolve;
    });

    vi.spyOn(engine, 'loadPitchDetectionModule').mockReturnValue(modulePromise);

    const { result } = renderHookWithProvider(() => usePitchDetection());

    let startPromise: Promise<unknown>;
    act(() => {
      startPromise = result.current.start(
        audioContext as unknown as AudioContext,
        {} as MediaStream,
      );
    });

    // Stop before the module loads
    act(() => result.current.stop());

    // Now resolve the module promise
    resolveModule!();

    await act(async () => {
      await startPromise;
    });

    // The node should not be connected because stop was called
    expect(pitchNode.connect).not.toHaveBeenCalled();
    expect(pitchNode.disconnect).not.toHaveBeenCalled();
    expect(pitchNode.port.close).not.toHaveBeenCalled();
    expect(result.current.pitch).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('allows restarting after cancelling an in-flight worklet setup', async () => {
    let resolveFirst: () => void;
    const firstPromise = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });

    vi.spyOn(engine, 'loadPitchDetectionModule')
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(undefined);

    const { result } = renderHookWithProvider(() => usePitchDetection());

    const cancelledStart = result.current.start(
      audioContext as unknown as AudioContext,
      {} as MediaStream,
    );
    act(() => result.current.stop());

    await act(async () => {
      await expect(
        result.current.start(
          audioContext as unknown as AudioContext,
          {} as MediaStream,
        ),
      ).resolves.toEqual({ started: true, error: null });
    });

    resolveFirst!();
    await act(async () => {
      await cancelledStart;
    });

    expect(pitchNode.connect).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it('disconnects the media stream source when node creation fails', async () => {
    vi.spyOn(engine, 'createPitchDetectionNode').mockReturnValueOnce(null);

    const { result } = renderHookWithProvider(() => usePitchDetection());

    await act(async () => {
      await expect(
        result.current.start(
          audioContext as unknown as AudioContext,
          {} as MediaStream,
        ),
      ).resolves.toEqual({
        started: false,
        error: 'Unable to start pitch detection.',
      });
    });

    expect(sourceNode.disconnect).toHaveBeenCalledTimes(1);
  });
});