/**
 * High-level tuner orchestration hook combining microphone capture, AudioWorklet pitch
 * detection, note/cents calculation against the active target string, and sustained
 * in-tune auto-advance with audio confirmation feedback.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { playConfirmationTone } from '../services/audioFeedback';
import { frequencyToNote } from '../services/noteIdentification';
import { useTunerStore } from '../stores/useTunerStore';
import { calculateCents, IN_TUNE_CENTS_THRESHOLD } from '../tunerConstants';
import type {
  NoteInfo,
  StringConfig,
  TuningConfig,
} from '../types';
import { useMicrophone } from './useMicrophone';
import { usePitchDetection } from './usePitchDetection';

/** Time the pitch must stay in tune before moving to the next string. */
const IN_TUNE_WINDOW_MS = 500;

/** Return value exposed by {@link useTuner} to tuner UI components. */
export interface UseTunerResult {
  /** Nearest chromatic note derived from the detected frequency, or `null` when idle/silent. */
  note: NoteInfo | null;
  /** Signed pitch deviation in cents relative to `targetString` (or nearest note if none selected). */
  cents: number;
  isListening: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  targetString: StringConfig | null;
}

/**
 * Returns the string that follows `activeStringId` in the active tuning, or
 * `null` when the active string is the last one (or the selection is invalid).
 * Order comes from the `order` field, so it does not depend on array position.
 */
function findNextString(
  tuningConfigs: TuningConfig[],
  activeTuningConfigId: string | null,
  activeStringId: string | null,
): StringConfig | null {
  const activeConfig = tuningConfigs.find(
    (candidate) => candidate.id === activeTuningConfigId,
  );

  if (!activeConfig) {
    return null;
  }

  const orderedStrings = [...activeConfig.strings].sort(
    (left, right) => left.order - right.order,
  );
  const currentIndex = orderedStrings.findIndex(
    (stringConfig) => stringConfig.id === activeStringId,
  );

  if (currentIndex < 0) {
    return null;
  }

  return orderedStrings[currentIndex + 1] ?? null;
}

/**
 * Coordinates the microphone and pitch-detection hooks with `useTunerStore`,
 * exposing live note/cents readings, lifecycle actions (`start`/`stop`), and
 * automatic progression to the next string after staying in tune for 500 ms.
 */
export function useTuner(): UseTunerResult {
  const {
    start: microphoneStart,
    stop: microphoneStop,
    error: microphoneError,
  } = useMicrophone();
  const {
    start: pitchStart,
    stop: pitchStop,
    pitch: detectedPitchFromHook,
    error: pitchError,
  } = usePitchDetection();
  const detectedPitch = useTunerStore((state) => state.detectedPitch);
  const activeTuningConfigId = useTunerStore(
    (state) => state.activeTuningConfigId,
  );
  const activeStringId = useTunerStore((state) => state.activeStringId);
  const isListening = useTunerStore((state) => state.isListening);
  const storedError = useTunerStore((state) => state.microphoneError);
  const tuningConfigs = useTunerStore((state) => state.tuningConfigs);
  const setListening = useTunerStore((state) => state.setListening);
  const setMicrophoneError = useTunerStore(
    (state) => state.setMicrophoneError,
  );
  const setDetectedPitch = useTunerStore(
    (state) => state.setDetectedPitch,
  );
  const generationRef = useRef(0);
  const advanceTimerIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceStringIdRef = useRef<string | null>(null);

  const targetString = useMemo(() => {
    const activeConfig = tuningConfigs.find(
      (candidate) => candidate.id === activeTuningConfigId,
    );
    return activeConfig?.strings.find(
      (stringConfig) => stringConfig.id === activeStringId,
    );
  }, [activeStringId, activeTuningConfigId, tuningConfigs]);

  const note = useMemo(() => {
    if (!detectedPitch) {
      return null;
    }

    try {
      return frequencyToNote(detectedPitch.frequency);
    } catch {
      return null;
    }
  }, [detectedPitch]);

  const cents = useMemo(() => {
    if (!detectedPitch) {
      return 0;
    }

    if (targetString) {
      return calculateCents(
        detectedPitch.frequency,
        targetString.targetFrequency,
      );
    }

    return note?.centsDeviation ?? 0;
  }, [detectedPitch, note, targetString]);

  const cancelAutoAdvance = useCallback(() => {
    if (advanceTimerIdRef.current !== null) {
      clearTimeout(advanceTimerIdRef.current);
      advanceTimerIdRef.current = null;
    }

    advanceStringIdRef.current = null;
  }, []);

  /**
   * Moves to the next string once the in-tune window closes. Readings are taken
   * from the store at fire time so a config change during the window cannot
   * advance to a stale string, and a tone that fails to play does not block the
   * advance (the string is already in tune).
   */
  const advanceToNextString = useCallback(() => {
    advanceTimerIdRef.current = null;
    advanceStringIdRef.current = null;

    const state = useTunerStore.getState();
    const sourceStringId = state.activeStringId;
    const nextString = findNextString(
      state.tuningConfigs,
      state.activeTuningConfigId,
      sourceStringId,
    );

    if (!nextString) {
      return;
    }

    void playConfirmationTone()
      .catch(() => undefined)
      .then(() => {
        // Ignore the result if the selection moved on while the tone played.
        if (useTunerStore.getState().activeStringId === sourceStringId) {
          useTunerStore.getState().setActiveString(nextString.id);
        }
      });
  }, []);

  /**
   * Auto-advance: while the detected pitch stays within 5 cents of the active
   * string, a 500 ms window runs. Drifting out of tune, losing the target string
   * or losing the pitch cancels it, so the window always measures sustained
   * accuracy rather than a single lucky frame.
   */
  useEffect(() => {
    if (
      !targetString ||
      !detectedPitch ||
      Math.abs(cents) > IN_TUNE_CENTS_THRESHOLD
    ) {
      cancelAutoAdvance();
      return;
    }

    // The window is already counting for this string: let it finish.
    if (
      advanceTimerIdRef.current !== null &&
      advanceStringIdRef.current === targetString.id
    ) {
      return;
    }

    cancelAutoAdvance();
    advanceStringIdRef.current = targetString.id;
    advanceTimerIdRef.current = setTimeout(
      advanceToNextString,
      IN_TUNE_WINDOW_MS,
    );
  }, [
    advanceToNextString,
    cancelAutoAdvance,
    cents,
    detectedPitch,
    targetString,
  ]);

  useEffect(() => {
    setDetectedPitch(detectedPitchFromHook);
  }, [detectedPitchFromHook, setDetectedPitch]);

  const stop = useCallback(() => {
    generationRef.current += 1;
    pitchStop();
    microphoneStop();
    setListening(false);
    setDetectedPitch(null);
    setMicrophoneError(null);
  }, [
    microphoneStop,
    pitchStop,
    setDetectedPitch,
    setListening,
    setMicrophoneError,
  ]);

  useEffect(() => {
    return () => {
      cancelAutoAdvance();
      generationRef.current += 1;
      pitchStop();
      microphoneStop();
      setListening(false);
      setDetectedPitch(null);
      setMicrophoneError(null);
    };
  }, [
    cancelAutoAdvance,
    microphoneStop,
    pitchStop,
    setDetectedPitch,
    setListening,
    setMicrophoneError,
  ]);

  const start = useCallback(async () => {
    const currentGeneration = generationRef.current;
    setMicrophoneError(null);
    setDetectedPitch(null);

    const microphoneResult = await microphoneStart();
    if (!microphoneResult.capture || generationRef.current !== currentGeneration) {
      if (microphoneResult.capture) {
        // The capture arrived after stop() already ran: release it through the
        // microphone hook so its internal state is reset, not just the tracks.
        microphoneStop();
      } else {
        setMicrophoneError(microphoneResult.error);
      }
      setListening(false);
      return;
    }

    const pitchResult = await pitchStart(
      microphoneResult.capture.audioContext,
      microphoneResult.capture.stream,
    );

    if (!pitchResult.started || generationRef.current !== currentGeneration) {
      microphoneStop();
      // stop() may have run before the pitch node existed, so this abort path
      // has to release the detection loop it just created.
      pitchStop();
      setMicrophoneError(pitchResult.error);
      setListening(false);
      return;
    }

    setListening(true);
    setMicrophoneError(null);
  }, [
    microphoneStart,
    microphoneStop,
    pitchStart,
    pitchStop,
    setDetectedPitch,
    setListening,
    setMicrophoneError,
  ]);

  const error = storedError ?? microphoneError ?? pitchError;

  return {
    note,
    cents,
    isListening,
    error,
    start,
    stop,
    targetString: targetString ?? null,
  };
}
