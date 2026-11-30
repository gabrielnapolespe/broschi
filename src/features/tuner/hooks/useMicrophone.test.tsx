/**
 * Unit tests for `useMicrophone`, covering lazy permission requests, error mapping,
 * duplicate start deduplication, suspended AudioContext resumption, cancellation races, and cleanup.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioEngine } from '../../audio-engine';
import { AudioEngineProvider } from '../../audio-engine';
import { useMicrophone } from './useMicrophone';

interface MockAudioContext {
  close: ReturnType<typeof vi.fn>;
  createMediaStreamSource: ReturnType<typeof vi.fn>;
  audioWorklet: { addModule: ReturnType<typeof vi.fn> };
  state: AudioContextState;
  suspend: ReturnType<typeof vi.fn>;
  resume: ReturnType<typeof vi.fn>;
  destination: AudioNode;
}

function createTrack(): MediaStreamTrack {
  return { stop: vi.fn() } as unknown as MediaStreamTrack;
}

function createStream(tracks: MediaStreamTrack[]): MediaStream {
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks,
  } as unknown as MediaStream;
}

function createBrowserError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

function createMockAudioContext(): MockAudioContext {
  return {
    close: vi.fn().mockResolvedValue(undefined),
    createMediaStreamSource: vi.fn(),
    audioWorklet: { addModule: vi.fn().mockResolvedValue(undefined) },
    state: 'running',
    suspend: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn().mockResolvedValue(undefined),
    destination: {} as AudioNode,
  };
}

function renderHookWithProvider<T>(callback: () => T) {
  return renderHook(callback, {
    wrapper: AudioEngineProvider,
  });
}

describe('useMicrophone', () => {
  let audioContext: MockAudioContext;
  let engine: AudioEngine;

  beforeEach(() => {
    vi.clearAllMocks();
    AudioEngine.resetInstance();
    engine = AudioEngine.getInstance();
    audioContext = createMockAudioContext();

    vi.stubGlobal('AudioContext', vi.fn(() => audioContext));

    // Mock the engine's acquireMicrophone and releaseMicrophone
    vi.spyOn(engine, 'acquireMicrophone').mockImplementation(async () => {
      const stream = createStream([createTrack()]);
      const mediaStreamSource = audioContext.createMediaStreamSource(stream) as MediaStreamAudioSourceNode;
      return { stream, mediaStreamSource };
    });
    vi.spyOn(engine, 'releaseMicrophone').mockImplementation(() => {});
    vi.spyOn(engine, 'getContext').mockResolvedValue(audioContext as unknown as AudioContext);
    vi.spyOn(engine, 'getPermissionState').mockReturnValue('granted');
  });

  afterEach(() => {
    AudioEngine.resetInstance();
    vi.unstubAllGlobals();
  });

  it('does not request microphone access until start is called', async () => {
    const { result } = renderHookWithProvider(() => useMicrophone());

    expect(engine.acquireMicrophone).not.toHaveBeenCalled();
    expect(result.current.audioContext).toBeNull();
    expect(result.current.stream).toBeNull();
  });

  it('starts capture and exposes the stream and audio context', async () => {
    const stream = createStream([createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    vi.spyOn(engine, 'acquireMicrophone').mockResolvedValue({ stream, mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode });

    const { result } = renderHookWithProvider(() => useMicrophone());

    await act(async () => {
      await expect(result.current.start()).resolves.toEqual({
        capture: { stream, audioContext: expect.anything() },
        error: null,
      });
    });

    expect(engine.acquireMicrophone).toHaveBeenCalledTimes(1);
    expect(result.current.stream).toBe(stream);
    expect(result.current.audioContext).toBeDefined();
    expect(result.current.error).toBeNull();
  });

  it('reports denied microphone permission', async () => {
    vi.spyOn(engine, 'acquireMicrophone').mockRejectedValue(createBrowserError('NotAllowedError'));

    const { result } = renderHookWithProvider(() => useMicrophone());

    await act(async () => {
      await expect(result.current.start()).resolves.toEqual({
        capture: null,
        error: 'Microphone permission was denied.',
      });
    });

    expect(result.current.error).toBe('Microphone permission was denied.');
    expect(result.current.stream).toBeNull();
  });

  it('reports a missing microphone device', async () => {
    vi.spyOn(engine, 'acquireMicrophone').mockRejectedValue(createBrowserError('NotFoundError'));

    const { result } = renderHookWithProvider(() => useMicrophone());

    await act(async () => {
      await expect(result.current.start()).resolves.toEqual({
        capture: null,
        error: 'No microphone device was found.',
      });
    });

    expect(result.current.error).toBe('No microphone device was found.');
  });

  it('shares an in-flight request across duplicate starts', async () => {
    const stream = createStream([createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    vi.spyOn(engine, 'acquireMicrophone').mockResolvedValue({ stream, mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode });

    const { result } = renderHookWithProvider(() => useMicrophone());

    await act(async () => {
      const first = result.current.start();
      const second = result.current.start();
      await expect(Promise.all([first, second])).resolves.toEqual([
        {
          capture: { stream, audioContext: expect.anything() },
          error: null,
        },
        {
          capture: { stream, audioContext: expect.anything() },
          error: null,
        },
      ]);
    });

    expect(engine.acquireMicrophone).toHaveBeenCalledTimes(1);
  });

  it('stops every track and releases microphone', async () => {
    const stream = createStream([createTrack(), createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    vi.spyOn(engine, 'acquireMicrophone').mockResolvedValue({ stream, mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode });

    const { result } = renderHookWithProvider(() => useMicrophone());
    await act(async () => {
      await result.current.start();
    });

    act(() => result.current.stop());

    expect(engine.releaseMicrophone).toHaveBeenCalledTimes(1);
    expect(result.current.stream).toBeNull();
    expect(result.current.audioContext).toBeNull();
  });

  it('releases capture resources when unmounted', async () => {
    const stream = createStream([createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    vi.spyOn(engine, 'acquireMicrophone').mockResolvedValue({ stream, mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode });

    const { result, unmount } = renderHookWithProvider(() => useMicrophone());
    await act(async () => {
      await result.current.start();
    });

    unmount();

    await waitFor(() => {
      expect(engine.releaseMicrophone).toHaveBeenCalled();
    });
  });

  it('cancels a pending microphone request when stop is called', async () => {
    let resolveAcquire: (value: { stream: MediaStream; mediaStreamSource: MediaStreamAudioSourceNode }) => void;
    const acquirePromise = new Promise<{ stream: MediaStream; mediaStreamSource: MediaStreamAudioSourceNode }>((resolve) => {
      resolveAcquire = resolve;
    });
    vi.spyOn(engine, 'acquireMicrophone').mockReturnValue(acquirePromise);

    const { result } = renderHookWithProvider(() => useMicrophone());

    let startPromise: Promise<unknown>;
    act(() => {
      startPromise = result.current.start();
    });

    // Stop before the acquire resolves
    act(() => result.current.stop());

    // Now resolve the acquire promise
    const stream = createStream([createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    resolveAcquire!({ stream, mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode });

    await act(async () => {
      await startPromise;
    });

    // The stream should not be set because stop was called
    expect(result.current.stream).toBeNull();
    expect(result.current.audioContext).toBeNull();
  });

  it('resumes a suspended AudioContext before returning capture', async () => {
    audioContext.state = 'suspended';
    const stream = createStream([createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    vi.spyOn(engine, 'acquireMicrophone').mockResolvedValue({
      stream,
      mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode,
    });

    const { result } = renderHookWithProvider(() => useMicrophone());

    await act(async () => {
      await expect(result.current.start()).resolves.toEqual({
        capture: { stream, audioContext },
        error: null,
      });
    });

    expect(audioContext.resume).toHaveBeenCalledTimes(1);
  });

  it('does not release microphone on stop or unmount when never acquired', () => {
    const { result, unmount } = renderHookWithProvider(() => useMicrophone());

    act(() => result.current.stop());
    unmount();

    expect(engine.releaseMicrophone).not.toHaveBeenCalled();
  });

  it('allows restarting after cancelling an in-flight microphone request', async () => {
    let resolveFirst: (value: {
      stream: MediaStream;
      mediaStreamSource: MediaStreamAudioSourceNode;
    }) => void;
    const firstPromise = new Promise<{
      stream: MediaStream;
      mediaStreamSource: MediaStreamAudioSourceNode;
    }>((resolve) => {
      resolveFirst = resolve;
    });

    const secondStream = createStream([createTrack()]);
    const mockSource = { connect: vi.fn(), disconnect: vi.fn() };
    vi.spyOn(engine, 'acquireMicrophone')
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce({
        stream: secondStream,
        mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode,
      });

    const { result } = renderHookWithProvider(() => useMicrophone());

    const cancelledStart = result.current.start();
    act(() => result.current.stop());

    await act(async () => {
      await expect(result.current.start()).resolves.toEqual({
        capture: { stream: secondStream, audioContext },
        error: null,
      });
    });

    resolveFirst!({
      stream: createStream([createTrack()]),
      mediaStreamSource: mockSource as unknown as MediaStreamAudioSourceNode,
    });
    await act(async () => {
      await cancelledStart;
    });

    expect(result.current.stream).toBe(secondStream);
  });
});