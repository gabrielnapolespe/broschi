/**
 * Main-thread loader and AudioWorkletNode factory for the pitch-detection worklet.
 */
// AudioWorklet modules must be executable JavaScript, not raw TypeScript source.
import pitchDetectionWorkletUrl from '../workers/pitchDetection.worklet.ts?worker&url';

/** Registered processor identifier matching `registerProcessor` in the worklet file. */
export const PITCH_DETECTION_PROCESSOR_NAME = 'pitch-detection';

/** Resolved URL to the bundled JavaScript AudioWorklet module. */
export const PITCH_DETECTION_WORKLET_URL = new URL(
  pitchDetectionWorkletUrl,
  import.meta.url,
);

/** Message payload posted from the pitch-detection worklet to the main thread. */
export interface PitchDetectionMessage {
  /** Detected fundamental frequency in Hz. */
  frequency: number;
  /** YIN periodicity clarity score in `[0, 1]`. */
  clarity: number;
}

/** Registers the pitch-detection AudioWorklet module on the given `AudioContext`. */
export async function loadPitchDetectionModule(
  audioContext: AudioContext,
): Promise<void> {
  await audioContext.audioWorklet.addModule(PITCH_DETECTION_WORKLET_URL.href);
}

/** Creates a mono `AudioWorkletNode` bound to the pitch-detection processor. */
export function createPitchDetectionNode(
  audioContext: AudioContext,
): AudioWorkletNode {
  return new AudioWorkletNode(
    audioContext,
    PITCH_DETECTION_PROCESSOR_NAME,
    {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
    },
  );
}
