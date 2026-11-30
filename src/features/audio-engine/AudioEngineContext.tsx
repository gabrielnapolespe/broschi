/**
 * React context provider and hooks exposing the singleton `AudioEngine` instance,
 * initialization status, and shared microphone permission/access controls.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { AudioEngine } from './AudioEngine';
import type { MicrophonePermissionState } from './types';

interface AudioEngineContextValue {
  engine: AudioEngine;
  isInitialized: boolean;
  initializationError: Error | null;
  microphonePermission: MicrophonePermissionState;
  requestMicrophoneAccess: () => Promise<void>;
  releaseMicrophone: () => void;
}

const AudioEngineContext = createContext<AudioEngineContextValue | null>(null);

/** Props for `AudioEngineProvider`. */
export interface AudioEngineProviderProps {
  children: ReactNode;
  /** Whether to eagerly initialize the underlying `AudioContext` on mount (defaults to `true`). */
  autoInitialize?: boolean;
}

/**
 * Provides the shared `AudioEngine` singleton to descendant components, initializes the
 * `AudioContext` and permission state, and closes engine resources on unmount.
 */
export function AudioEngineProvider({ children, autoInitialize = true }: AudioEngineProviderProps) {
  const [engine] = useState(() => AudioEngine.getInstance());
  const [isInitialized, setIsInitialized] = useState(false);
  const [initializationError, setInitializationError] = useState<Error | null>(null);
  const [microphonePermission, setMicrophonePermission] = useState<MicrophonePermissionState>('unknown');

  const requestMicrophoneAccess = useMemo(
    () => async (): Promise<void> => {
      try {
        await engine.acquireMicrophone();
        setMicrophonePermission(engine.getPermissionState());
      } catch (error) {
        setMicrophonePermission(engine.getPermissionState());
        throw error;
      }
    },
    [engine],
  );

  const releaseMicrophone = useMemo(
    () => (): void => {
      engine.releaseMicrophone();
      setMicrophonePermission(engine.getPermissionState());
    },
    [engine],
  );

  useEffect(() => {
    // Guard against updating state after unmount if async permission or context init resolves late.
    let mounted = true;

    const initialize = async (): Promise<void> => {
      try {
        await engine.checkPermission().then((state) => {
          if (mounted) {
            setMicrophonePermission(state);
          }
        });

        if (autoInitialize) {
          await engine.getContext();
        }

        if (mounted) {
          setIsInitialized(true);
        }
      } catch (error) {
        if (mounted) {
          setInitializationError(error instanceof Error ? error : new Error('Failed to initialize audio engine'));
        }
      }
    };

    initialize();

    return () => {
      mounted = false;
    };
  }, [engine, autoInitialize]);

  // Separate unmount cleanup effect so toggling `autoInitialize` does not tear down the active AudioContext.
  useEffect(() => {
    return () => {
      engine.close().catch(() => undefined);
    };
  }, [engine]);

  const value = useMemo<AudioEngineContextValue>(
    () => ({
      engine,
      isInitialized,
      initializationError,
      microphonePermission,
      requestMicrophoneAccess,
      releaseMicrophone,
    }),
    [
      engine,
      isInitialized,
      initializationError,
      microphonePermission,
      requestMicrophoneAccess,
      releaseMicrophone,
    ],
  );

  return <AudioEngineContext.Provider value={value}>{children}</AudioEngineContext.Provider>;
}

/**
 * Returns the nearest `AudioEngineContextValue`.
 * @throws Error if called outside of an `AudioEngineProvider`.
 */
export function useAudioEngine(): AudioEngineContextValue {
  const context = useContext(AudioEngineContext);
  if (!context) {
    throw new Error('useAudioEngine must be used within an AudioEngineProvider');
  }
  return context;
}

/**
 * Convenience hook exposing the current shared microphone stream, Web Audio source node,
 * active ref-count status, permission state, and acquire/release helpers.
 */
export function useMicrophoneAccess(): {
  stream: MediaStream | null;
  source: MediaStreamAudioSourceNode | null;
  isActive: boolean;
  permission: MicrophonePermissionState;
  acquire: () => Promise<void>;
  release: () => void;
} {
  const { engine, requestMicrophoneAccess, releaseMicrophone, microphonePermission } = useAudioEngine();

  const stream = engine.getMicrophoneStream();
  const source = engine.getMicrophoneSource();
  const isActive = engine.getMicrophoneRefCount() > 0;

  return {
    stream,
    source,
    isActive,
    permission: microphonePermission,
    acquire: requestMicrophoneAccess,
    release: releaseMicrophone,
  };
}