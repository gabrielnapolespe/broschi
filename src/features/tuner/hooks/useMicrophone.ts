/**
 * Hook wrapping `AudioEngine` microphone acquisition with React lifecycle safety,
 * duplicate-start deduplication, user-friendly permission errors, and unmount cleanup.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAudioEngine } from '../../audio-engine';

/** Active microphone media stream paired with its running Web Audio context. */
export interface MicrophoneCapture {
  stream: MediaStream;
  audioContext: AudioContext;
}

/** Discriminated result returned by `useMicrophone().start()`. */
export type MicrophoneStartResult =
  | { capture: MicrophoneCapture; error: null }
  | { capture: null; error: string };

/** State and lifecycle controls returned by {@link useMicrophone}. */
export interface UseMicrophoneResult {
  stream: MediaStream | null;
  audioContext: AudioContext | null;
  isRequesting: boolean;
  error: string | null;
  start: () => Promise<MicrophoneStartResult>;
  stop: () => void;
}

function getMicrophoneError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') {
      return 'Microphone permission was denied.';
    }

    if (error.name === 'NotFoundError') {
      return 'No microphone device was found.';
    }

    if (error.name === 'NotReadableError') {
      return 'The microphone is already in use or could not be read.';
    }
  }

  if (error instanceof Error && error.name === 'NotAllowedError') {
    return 'Microphone permission was denied.';
  }

  if (error instanceof Error && error.name === 'NotFoundError') {
    return 'No microphone device was found.';
  }

  return 'Unable to access the microphone.';
}

/**
 * Manages microphone acquisition and release through the shared `AudioEngine`.
 * Safe against concurrent `start()` calls, mid-flight `stop()` cancellations, and unmount races.
 */
export function useMicrophone(): UseMicrophoneResult {
  const { engine } = useAudioEngine();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [audioContext, setAudioContext] = useState<AudioContext | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const hasAcquiredRef = useRef(false);
  const startPromiseRef = useRef<Promise<MicrophoneStartResult> | null>(null);
  const mountedRef = useRef(true);
  // Monotonic token incremented on stop/unmount so late async acquisitions release immediately.
  const generationRef = useRef(0);

  const stop = useCallback(() => {
    generationRef.current += 1;
    startPromiseRef.current = null;
    if (hasAcquiredRef.current) {
      hasAcquiredRef.current = false;
      engine.releaseMicrophone();
    }
    streamRef.current = null;
    audioContextRef.current = null;
    setStream(null);
    setAudioContext(null);
    setIsRequesting(false);
    setError(null);
  }, [engine]);

  const start = useCallback((): Promise<MicrophoneStartResult> => {
    if (startPromiseRef.current) {
      return startPromiseRef.current;
    }

    if (streamRef.current && audioContextRef.current) {
      return Promise.resolve({
        capture: {
          stream: streamRef.current,
          audioContext: audioContextRef.current,
        },
        error: null,
      });
    }

    const currentGeneration = generationRef.current;

    const request = (async () => {
      setIsRequesting(true);
      setError(null);
      let acquiredInThisCall = false;

      try {
        const result = await engine.acquireMicrophone();
        acquiredInThisCall = true;

        if (!mountedRef.current || generationRef.current !== currentGeneration) {
          engine.releaseMicrophone();
          acquiredInThisCall = false;
          return { capture: null, error: 'Unable to access the microphone.' };
        }

        const context = await engine.getContext();
        if (context.state === 'suspended' && typeof context.resume === 'function') {
          await context.resume();
        }

        if (!mountedRef.current || generationRef.current !== currentGeneration) {
          engine.releaseMicrophone();
          acquiredInThisCall = false;
          return { capture: null, error: 'Unable to access the microphone.' };
        }

        hasAcquiredRef.current = true;
        acquiredInThisCall = false;
        streamRef.current = result.stream;
        audioContextRef.current = context;
        setStream(result.stream);
        setAudioContext(context);

        return {
          capture: { stream: result.stream, audioContext: context },
          error: null,
        };
      } catch (requestError) {
        if (acquiredInThisCall) {
          engine.releaseMicrophone();
        }
        const requestErrorMessage = getMicrophoneError(requestError);
        if (mountedRef.current && generationRef.current === currentGeneration) {
          setError(requestErrorMessage);
        }

        return { capture: null, error: requestErrorMessage };
      } finally {
        if (mountedRef.current && generationRef.current === currentGeneration) {
          setIsRequesting(false);
        }
        if (generationRef.current === currentGeneration) {
          startPromiseRef.current = null;
        }
      }
    })();

    startPromiseRef.current = request;
    return request;
  }, [engine]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      startPromiseRef.current = null;
      if (hasAcquiredRef.current) {
        hasAcquiredRef.current = false;
        engine.releaseMicrophone();
      }
      streamRef.current = null;
      audioContextRef.current = null;
    };
  }, [engine]);

  return {
    stream,
    audioContext,
    isRequesting,
    error,
    start,
    stop,
  };
}