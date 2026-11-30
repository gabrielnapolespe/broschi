/**
 * AudioWorklet processor and YIN pitch-detection implementation.
 * Buffers incoming mono audio into fixed-size frames and posts detected fundamental
 * frequency and clarity measurements back to the main thread over the worklet MessagePort.
 */

// Ambient Web Audio AudioWorklet global declarations (not included in standard DOM lib).
declare abstract class AudioWorkletProcessor {
  constructor(options?: AudioWorkletNodeOptions);

  readonly port: MessagePort;

  abstract process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>,
  ): boolean;
}

declare const sampleRate: number;

declare function registerProcessor(
  name: string,
  processorConstructor: new (options?: AudioWorkletNodeOptions) => AudioWorkletProcessor,
): void;

/** Number of PCM samples accumulated per analysis window (~85 ms at 48 kHz). */
export const PITCH_FRAME_SIZE = 4_096;
/** Minimum YIN clarity score (`1 - CMND`) required to emit a pitch reading. */
export const PITCH_CLARITY_THRESHOLD = 0.7;

const MINIMUM_FREQUENCY = 25;
const MAXIMUM_FREQUENCY = 2_000;
const YIN_CMND_THRESHOLD = 0.3;
const MINIMUM_RMS = 0.01;

/** Raw pitch measurement returned by {@link detectPitchYin}. */
export interface YinDetectionResult {
  /** Estimated fundamental frequency in Hz. */
  frequency: number;
  /** Periodicity confidence score in `[0, 1]`. */
  clarity: number;
}

/** Optional bounds and sensitivity overrides for {@link detectPitchYin}. */
export interface YinDetectionOptions {
  /** Lowest detectable frequency in Hz. */
  minimumFrequency?: number;
  /** Highest detectable frequency in Hz. */
  maximumFrequency?: number;
  /** Minimum clarity threshold in `[0, 1]`. */
  clarityThreshold?: number;
}

/**
 * Estimates the fundamental frequency of a mono PCM frame using the YIN algorithm
 * (difference function, cumulative mean normalized difference, absolute threshold
 * search, and parabolic interpolation).
 *
 * @param samples - Mono PCM samples in `[-1, 1]`.
 * @param audioSampleRate - Audio context sample rate in Hz.
 * @param options - Optional frequency bounds and clarity threshold overrides.
 * @returns Frequency/clarity measurement, or `null` when silent, aperiodic, or out of range.
 */
export function detectPitchYin(
  samples: Float32Array,
  audioSampleRate: number,
  options: YinDetectionOptions = {},
): YinDetectionResult | null {
  if (
    !Number.isFinite(audioSampleRate) ||
    audioSampleRate <= 0 ||
    samples.length < 2
  ) {
    return null;
  }

  const minimumFrequency = options.minimumFrequency ?? MINIMUM_FREQUENCY;
  const maximumFrequency = options.maximumFrequency ?? MAXIMUM_FREQUENCY;
  const clarityThreshold = options.clarityThreshold ?? PITCH_CLARITY_THRESHOLD;

  if (
    !Number.isFinite(minimumFrequency) ||
    !Number.isFinite(maximumFrequency) ||
    minimumFrequency <= 0 ||
    maximumFrequency <= minimumFrequency ||
    !Number.isFinite(clarityThreshold) ||
    clarityThreshold < 0 ||
    clarityThreshold > 1
  ) {
    return null;
  }

  // Reject low-energy frames early to avoid reporting background noise as pitch.
  let squaredSum = 0;
  for (const sample of samples) {
    squaredSum += sample * sample;
  }

  if (Math.sqrt(squaredSum / samples.length) < MINIMUM_RMS) {
    return null;
  }

  // Convert frequency bounds into lag (tau) bounds in samples.
  const minimumTau = Math.max(
    2,
    Math.floor(audioSampleRate / maximumFrequency),
  );
  const maximumTau = Math.min(
    Math.floor(audioSampleRate / minimumFrequency),
    samples.length - 1,
  );

  if (maximumTau <= minimumTau) {
    return null;
  }

  // Step 1: Squared difference function d(tau).
  const difference = new Float32Array(maximumTau + 1);

  for (let tau = 1; tau <= maximumTau; tau += 1) {
    const comparisonLength = samples.length - tau;
    let tauDifference = 0;

    for (let index = 0; index < comparisonLength; index += 1) {
      const delta = samples[index]! - samples[index + tau]!;
      tauDifference += delta * delta;
    }

    difference[tau] = tauDifference;
  }

  // Step 2: Cumulative mean normalized difference d'(tau).
  const normalizedDifference = new Float32Array(maximumTau + 1);
  normalizedDifference[0] = 1;
  let runningSum = 0;

  for (let tau = 1; tau <= maximumTau; tau += 1) {
    runningSum += difference[tau]!;
    normalizedDifference[tau] =
      runningSum === 0 ? 1 : (difference[tau]! * tau) / runningSum;
  }

  // Step 3: Pick the first local minimum below the YIN CMND threshold to avoid octave errors.
  let selectedTau = -1;

  for (let tau = minimumTau; tau <= maximumTau; tau += 1) {
    if (normalizedDifference[tau]! < YIN_CMND_THRESHOLD) {
      while (
        tau + 1 <= maximumTau &&
        normalizedDifference[tau + 1]! < normalizedDifference[tau]!
      ) {
        tau += 1;
      }
      selectedTau = tau;
      break;
    }
  }

  if (selectedTau < 0) {
    return null;
  }

  const clarity = 1 - normalizedDifference[selectedTau]!;

  if (clarity < clarityThreshold) {
    return null;
  }

  // Step 4: Parabolic interpolation around selectedTau for sub-sample frequency precision.
  let offset = 0;
  if (selectedTau > 1 && selectedTau < maximumTau) {
    const previousTau = selectedTau - 1;
    const nextTau = selectedTau + 1;
    const denominator =
      normalizedDifference[previousTau]! -
      2 * normalizedDifference[selectedTau]! +
      normalizedDifference[nextTau]!;
    if (denominator !== 0) {
      offset =
        (normalizedDifference[previousTau]! - normalizedDifference[nextTau]!) /
        (2 * denominator);
    }
  }
  const interpolatedTau = selectedTau + offset;
  if (!Number.isFinite(interpolatedTau) || interpolatedTau <= 0) {
    return null;
  }
  const frequency = audioSampleRate / interpolatedTau;

  if (
    !Number.isFinite(frequency) ||
    frequency < minimumFrequency ||
    frequency > maximumFrequency
  ) {
    return null;
  }

  return { frequency, clarity };
}

/**
 * AudioWorkletProcessor that collects 128-sample render quanta into a
 * {@link PITCH_FRAME_SIZE} buffer and runs YIN pitch detection on each full frame.
 */
class PitchDetectionProcessor extends AudioWorkletProcessor {
  private readonly frame = new Float32Array(PITCH_FRAME_SIZE);
  private frameOffset = 0;

  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
  ): boolean {
    const input = inputs[0];
    const output = outputs[0];

    // Explicitly silence outputs so connecting this node to destination never causes feedback.
    if (output) {
      for (let channel = 0; channel < output.length; channel += 1) {
        output[channel]?.fill(0);
      }
    }

    if (!input || input.length === 0 || !input[0]) {
      return true;
    }

    const samples = input[0];
    let sampleOffset = 0;

    while (sampleOffset < samples.length) {
      const availableSamples = Math.min(
        samples.length - sampleOffset,
        PITCH_FRAME_SIZE - this.frameOffset,
      );
      this.frame.set(
        samples.subarray(sampleOffset, sampleOffset + availableSamples),
        this.frameOffset,
      );
      this.frameOffset += availableSamples;
      sampleOffset += availableSamples;

      if (this.frameOffset === PITCH_FRAME_SIZE) {
        const result = detectPitchYin(this.frame, sampleRate);

        if (result) {
          this.port.postMessage(result);
        }

        this.frame.fill(0);
        this.frameOffset = 0;
      }
    }

    return true;
  }
}

registerProcessor('pitch-detection', PitchDetectionProcessor);
