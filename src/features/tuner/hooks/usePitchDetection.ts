/**
 * Hook that connects a microphone `MediaStream` to the pitch-detection `AudioWorkletNode`,
 * filters low-clarity frames, applies exponential moving average smoothing, and manages graph cleanup.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAudioEngine } from '../../audio-engine';
import type { PitchResult } from '../types';

const CLARITY_THRESHOLD = 0.7;
const EMA_ALPHA = 0.3;

/** Discriminated result returned by `usePitchDetection().start()`. */
export type PitchDetectionStartResult =
  | { started: true; error: null }
  | { started: false; error: string };

/** State and lifecycle controls returned by {@link usePitchDetection}. */
export interface UsePitchDetectionResult {
  pitch: PitchResult | null;
  isStarting: boolean;
  error: string | null;
  start: (
    context: AudioContext,
    stream: MediaStream,
  ) => Promise<PitchDetectionStartResult>;
  stop: () => void;
}

function isPitchDetectionMessage(value: unknown): value is { frequency: number; clarity: number } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Partial<{ frequency: number; clarity: number }>;
  return (
    typeof candidate.frequency === 'number' &&
    Number.isFinite(candidate.frequency) &&
    candidate.frequency > 0 &&
    typeof candidate.clarity === 'number' &&
    Number.isFinite(candidate.clarity) &&
    candidate.clarity >= CLARITY_THRESHOLD &&
    candidate.clarity <= 1
  );
}

/**
 * Manages the Web Audio pitch-detection graph (`MediaStreamAudioSourceNode` ->
 * `AudioWorkletNode` -> zero-gain sink) and emits EMA-smoothed {@link PitchResult} updates.
 */
export function usePitchDetection(): UsePitchDetectionResult {
  const { engine } = useAudioEngine();
  const [pitch, setPitch] = useState<PitchResult | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const smoothedFrequencyRef = useRef<number | null>(null);
  const startPromiseRef = useRef<Promise<PitchDetectionStartResult> | null>(null);
  const mountedRef = useRef(true);
  // Monotonic token incremented on stop/unmount to discard stale async module loads and port messages.
  const generationRef = useRef(0);

  const stop = useCallback(() => {
    generationRef.current += 1;
    startPromiseRef.current = null;
    const node = nodeRef.current;
    nodeRef.current = null;

    if (node) {
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    }

    const silentGain = silentGainRef.current;
    silentGainRef.current = null;
    if (silentGain) {
      silentGain.disconnect();
    }

    const source = sourceRef.current;
    sourceRef.current = null;
    if (source) {
      source.disconnect();
    }

    smoothedFrequencyRef.current = null;
    setPitch(null);
    setIsStarting(false);
  }, []);

  const start = useCallback(
    async (
      context: AudioContext,
      stream: MediaStream,
    ): Promise<PitchDetectionStartResult> => {
      if (startPromiseRef.current) {
        return startPromiseRef.current;
      }

      if (nodeRef.current) {
        return Promise.resolve({ started: true, error: null });
      }

      const currentGeneration = generationRef.current;

      const setup = (async (): Promise<PitchDetectionStartResult> => {
        setIsStarting(true);
        setError(null);
        let source: MediaStreamAudioSourceNode | null = null;
        let node: AudioWorkletNode | null = null;
        let silentGain: GainNode | null = null;

        try {
          await engine.loadPitchDetectionModule();

          if (!mountedRef.current || generationRef.current !== currentGeneration) {
            return {
              started: false,
              error: 'Unable to start pitch detection.',
            } as const;
          }

          source = context.createMediaStreamSource(stream);
          node = engine.createPitchDetectionNode();

          if (!node) {
            throw new Error('Failed to create pitch detection node');
          }

          // Route through a muted GainNode to destination so the browser pulls the AudioWorklet without audible feedback.
          silentGain = context.createGain();
          silentGain.gain.value = 0;

          source.connect(node);
          node.connect(silentGain);
          silentGain.connect(context.destination);

          node.port.onmessage = (event: MessageEvent) => {
            if (!isPitchDetectionMessage(event.data)) {
              return;
            }

            // Smooth consecutive readings with an exponential moving average (alpha = EMA_ALPHA).
            const previousFrequency = smoothedFrequencyRef.current;
            const smoothedFrequency =
              previousFrequency === null
                ? event.data.frequency
                : previousFrequency * (1 - EMA_ALPHA) + event.data.frequency * EMA_ALPHA;
            smoothedFrequencyRef.current = smoothedFrequency;

            if (mountedRef.current && generationRef.current === currentGeneration) {
              setPitch({
                frequency: smoothedFrequency,
                clarity: event.data.clarity,
                timestamp: Date.now(),
              });
            }
          };

          if (!mountedRef.current || generationRef.current !== currentGeneration) {
            node.port.onmessage = null;
            node.port.close();
            node.disconnect();
            silentGain.disconnect();
            source.disconnect();
            return {
              started: false,
              error: 'Unable to start pitch detection.',
            } as const;
          }

          nodeRef.current = node;
          sourceRef.current = source;
          silentGainRef.current = silentGain;
          return { started: true, error: null } as const;
        } catch {
          if (node) {
            node.port.onmessage = null;
            node.port.close();
            node.disconnect();
          }
          silentGain?.disconnect();
          source?.disconnect();

          const setupError = 'Unable to start pitch detection.';
          if (mountedRef.current && generationRef.current === currentGeneration) {
            setError(setupError);
          }

          return { started: false, error: setupError } as const;
        } finally {
          if (mountedRef.current && generationRef.current === currentGeneration) {
            setIsStarting(false);
          }
          if (generationRef.current === currentGeneration) {
            startPromiseRef.current = null;
          }
        }
      })();

      startPromiseRef.current = setup;
      return setup;
    },
    [engine],
  );

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      startPromiseRef.current = null;

      const node = nodeRef.current;
      nodeRef.current = null;

      if (node) {
        node.port.onmessage = null;
        node.port.close();
        node.disconnect();
      }

      const silentGain = silentGainRef.current;
      silentGainRef.current = null;
      if (silentGain) {
        silentGain.disconnect();
      }

      const source = sourceRef.current;
      sourceRef.current = null;
      if (source) {
        source.disconnect();
      }

      smoothedFrequencyRef.current = null;
    };
  }, []);

  return {
    pitch,
    isStarting,
    error,
    start,
    stop,
  };
}