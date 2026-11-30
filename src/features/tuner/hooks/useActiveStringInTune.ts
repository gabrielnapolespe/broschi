/**
 * Selector and hook deriving a primitive boolean indicating whether the currently
 * selected string is within the in-tune cents threshold.
 */
import {
  useTunerStore,
  type TunerStoreState,
} from '../stores/useTunerStore';
import { calculateCents, IN_TUNE_CENTS_THRESHOLD } from '../tunerConstants';

/**
 * Derives whether the detected pitch sits within the in-tune tolerance of the
 * active string's target frequency.
 *
 * The selector returns a primitive on purpose: `useTunerStore` only notifies
 * subscribers when that boolean flips, so a consumer (such as the instrument
 * SVG) does not re-render on every detected pitch frame.
 */
export function selectIsActiveStringInTune(state: TunerStoreState): boolean {
  const {
    activeTuningConfigId,
    activeStringId,
    detectedPitch,
    tuningConfigs,
  } = state;

  if (!detectedPitch || activeTuningConfigId === null || activeStringId === null) {
    return false;
  }

  const activeConfig = tuningConfigs.find(
    (config) => config.id === activeTuningConfigId,
  );
  const activeString = activeConfig?.strings.find(
    (tuningString) => tuningString.id === activeStringId,
  );

  if (!activeString) {
    return false;
  }

  const { frequency } = detectedPitch;
  const { targetFrequency } = activeString;

  if (!Number.isFinite(frequency) || frequency <= 0) {
    return false;
  }

  if (!Number.isFinite(targetFrequency) || targetFrequency <= 0) {
    return false;
  }

  const cents = calculateCents(frequency, targetFrequency);

  if (!Number.isFinite(cents)) {
    return false;
  }

  return Math.abs(cents) <= IN_TUNE_CENTS_THRESHOLD;
}

/**
 * Returns whether the active string is currently in tune.
 */
export function useActiveStringInTune(): boolean {
  return useTunerStore(selectIsActiveStringInTune);
}
