/**
 * Domain types for microphone recording lifecycle status, take placement modes,
 * recording start options, and decoded recording results.
 */

/** Lifecycle state of a microphone recording session. */
export type RecordingStatus = 'idle' | 'recording' | 'processing' | 'error';

/** Strategy determining how a newly recorded take is placed relative to existing clips on the armed track. */
export type RecordingTakeMode = 'layer' | 'overwrite' | 'new-track';

/** Decoded audio payload and timing metadata produced when a recording stops cleanly. */
export interface RecordingResult {
  trackId: string;
  /** Latency-compensated timeline start position in seconds. */
  startTime: number;
  /** Decoded recording length in seconds. */
  duration: number;
  buffer: AudioBuffer;
  /** Raw encoded MediaRecorder audio blob retained for persistence. */
  blob: Blob;
  /** Total latency compensation subtracted from the raw timeline start time, in seconds. */
  latencyCompensationSeconds: number;
}

/** Configuration passed to `RecordingEngine.startRecording`. */
export interface RecordingOptions {
  trackId: string;
  /** Timeline playhead position in seconds where recording begins. */
  startTime: number;
  /** Whether live microphone input monitoring is routed to output during capture. */
  monitoringEnabled: boolean;
  /** Linear monitoring gain in the range `0..1`. */
  monitoringVolume: number;
  /** User-configured manual latency calibration offset in milliseconds. */
  latencyOffsetMs: number;
}
