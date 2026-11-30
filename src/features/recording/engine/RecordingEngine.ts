/**
 * Audio capture engine wrapping `MediaRecorder` over the shared `AudioEngine` microphone stream,
 * providing optional input monitoring, audio latency compensation, and decoded buffer output.
 */
import { AudioEngine } from '../../audio-engine/AudioEngine';
import { blobToArrayBuffer } from '../../persistence/db/ProjectDB';
import type { RecordingOptions, RecordingResult } from '../types';

/** Ordered list of container/codec MIME types preferred when instantiating `MediaRecorder`. */
const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
] as const;

/** Picks the first MIME type supported by the current browser's `MediaRecorder`, or `undefined` to use the browser default. */
function selectSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  for (const mime of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return undefined;
}

/**
 * Manages microphone audio capture using the shared AudioEngine MediaStream,
 * input monitoring with feedback prevention, and latency compensation.
 */
export class RecordingEngine {
  private static instance: RecordingEngine | null = null;

  private engine: AudioEngine;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private monitorGain: GainNode | null = null;
  private isRecording = false;
  private isMonitoringEnabled = false;
  private monitoringVolume = 0.5;
  private latencyOffsetMs = 0;
  private currentTrackId: string | null = null;
  private recordingStartTimelineTime = 0;
  private recordingStartContextTime = 0;
  private acquiredMicrophone = false;

  /**
   * Creates a `RecordingEngine` bound to the given `AudioEngine` (defaults to the global singleton).
   */
  constructor(engine: AudioEngine = AudioEngine.getInstance()) {
    this.engine = engine;
  }

  /** Returns the singleton `RecordingEngine` instance. */
  static getInstance(): RecordingEngine {
    if (!RecordingEngine.instance) {
      RecordingEngine.instance = new RecordingEngine(AudioEngine.getInstance());
    }
    return RecordingEngine.instance;
  }

  /** Cancels any active recording and resets the singleton instance (primarily for tests). */
  static resetInstance(): void {
    if (RecordingEngine.instance) {
      RecordingEngine.instance.cancelRecording();
      RecordingEngine.instance = null;
    }
  }

  /** Returns `true` while a `MediaRecorder` capture session is actively running. */
  getIsRecording(): boolean {
    return this.isRecording;
  }

  /**
   * Estimates total round-trip latency in seconds from `AudioContext.baseLatency`,
   * `AudioContext.outputLatency`, and the user's manual `latencyOffsetMs` calibration.
   * @returns Non-negative latency compensation duration in seconds.
   */
  measureTotalLatencySeconds(): number {
    const context = this.engine.getContextSync();
    const baseLatency =
      context && 'baseLatency' in context && typeof context.baseLatency === 'number'
        ? context.baseLatency
        : 0;
    const outputLatency =
      context && 'outputLatency' in context && typeof context.outputLatency === 'number'
        ? context.outputLatency
        : 0;
    const userOffset = this.latencyOffsetMs / 1000;
    return Math.max(0, baseLatency + outputLatency + userOffset);
  }

  /** Enables or disables live input monitoring and immediately updates the monitor gain node. */
  setMonitoringEnabled(enabled: boolean): void {
    this.isMonitoringEnabled = enabled;
    this.updateMonitorGain();
  }

  /** Sets the live input monitoring gain (clamped to linear `0..1`). */
  setMonitoringVolume(volume: number): void {
    this.monitoringVolume = Math.max(0, Math.min(1, volume));
    this.updateMonitorGain();
  }

  /** Sets the manual latency calibration offset in milliseconds (non-finite values reset to `0`). */
  setLatencyOffsetMs(offsetMs: number): void {
    this.latencyOffsetMs = Number.isFinite(offsetMs) ? offsetMs : 0;
  }

  private updateMonitorGain(): void {
    if (!this.monitorGain) return;
    // Feedback prevention: only pass audio while actively recording and monitoring is explicitly enabled
    const shouldPass = this.isRecording && this.isMonitoringEnabled;
    this.monitorGain.gain.value = shouldPass ? this.monitoringVolume : 0;
  }

  /**
   * Acquires the shared microphone, attaches the muted-by-default monitor gain graph,
   * and starts chunked `MediaRecorder` capture for the target track.
   */
  async startRecording(options: RecordingOptions): Promise<void> {
    if (this.isRecording) {
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Audio recording is not supported in this browser.');
    }

    this.isMonitoringEnabled = options.monitoringEnabled;
    this.monitoringVolume = Math.max(0, Math.min(1, options.monitoringVolume));
    this.latencyOffsetMs = options.latencyOffsetMs;

    const { stream, mediaStreamSource } = await this.engine.acquireMicrophone();
    this.acquiredMicrophone = true;

    const context = await this.engine.getContext();
    if (context.state === 'suspended') {
      await this.engine.resume();
    }

    // Input monitoring graph (muted unless explicitly enabled)
    this.monitorGain = this.engine.createGainNode();
    if (this.monitorGain) {
      this.monitorGain.gain.value = 0;
      mediaStreamSource.connect(this.monitorGain);
    }

    this.chunks = [];
    const mimeType = selectSupportedMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.mediaRecorder = recorder;
    this.currentTrackId = options.trackId;
    this.recordingStartTimelineTime = Math.max(0, options.startTime);
    this.recordingStartContextTime = context.currentTime;
    this.isRecording = true;

    this.updateMonitorGain();
    // Request 100ms timeslices so data chunks flush incrementally rather than only on stop().
    recorder.start(100);
  }

  /**
   * Stops the active recording, releases microphone and monitoring resources, decodes the
   * captured blob into an `AudioBuffer`, and shifts `startTime` earlier by total measured latency.
   * @returns Decoded `RecordingResult`, or `null` if no recording was active.
   */
  async stopRecording(): Promise<RecordingResult | null> {
    if (!this.isRecording || !this.mediaRecorder || !this.currentTrackId) {
      this.cleanupResources();
      return null;
    }

    const recorder = this.mediaRecorder;
    const trackId = this.currentTrackId;
    const rawStartTime = this.recordingStartTimelineTime;
    const context = this.engine.getContextSync();
    // Fallback duration used if decoded metadata reports 0s (e.g., very short WebM captures).
    const fallbackDuration = context
      ? Math.max(0.1, context.currentTime - this.recordingStartContextTime)
      : 0.1;

    const blob = await new Promise<Blob>((resolve) => {
      const finalize = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        resolve(new Blob(this.chunks, { type: mimeType }));
      };

      if (recorder.state === 'inactive') {
        finalize();
        return;
      }

      recorder.onstop = finalize;
      recorder.stop();
    });

    // Measure latency before releasing engine resources, then release the mic immediately while decoding.
    const latencyCompensationSeconds = this.measureTotalLatencySeconds();
    this.cleanupResources();

    const arrayBuffer = await blobToArrayBuffer(blob);
    const buffer = await this.engine.decodeAudioData(arrayBuffer);
    // Pull the clip earlier on the timeline (clamped at 0) so recorded transients align with playback.
    const compensatedStart = Math.max(0, rawStartTime - latencyCompensationSeconds);

    return {
      trackId,
      startTime: compensatedStart,
      duration: buffer.duration > 0 ? buffer.duration : fallbackDuration,
      buffer,
      blob,
      latencyCompensationSeconds,
    };
  }

  /**
   * Aborts an in-progress recording, discards captured chunks, and releases the microphone lease.
   */
  cancelRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.ondataavailable = null;
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore stop errors on cancel
      }
    }
    this.chunks = [];
    this.cleanupResources();
  }

  /** Disconnects the input monitoring gain node and releases this engine's microphone lease. */
  private cleanupResources(): void {
    this.isRecording = false;
    this.mediaRecorder = null;
    this.currentTrackId = null;

    if (this.monitorGain) {
      this.monitorGain.gain.value = 0;
      try {
        this.engine.getMicrophoneSource()?.disconnect(this.monitorGain);
      } catch {
        // Source may already be disconnected
      }
      this.monitorGain.disconnect();
      this.monitorGain = null;
    }

    if (this.acquiredMicrophone) {
      this.engine.releaseMicrophone();
      this.acquiredMicrophone = false;
    }
  }
}
