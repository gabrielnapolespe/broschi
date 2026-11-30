/**
 * Shared TypeScript contracts for the centralized Web Audio engine,
 * microphone permission/stream lifecycle, decoded audio buffer cache, and master gain state.
 */

/** Configuration options controlling the audio engine's buffer cache and default sample rate. */
export interface AudioEngineConfig {
  /** Maximum decoded AudioBuffer cache footprint in bytes before LRU eviction runs. */
  maxAudioBufferCacheSize: number;
  /** Default audio sample rate in Hz. */
  defaultSampleRate: number;
}

/** Handle returned when acquiring shared microphone access from the audio engine. */
export interface MicrophoneAccessResult {
  stream: MediaStream;
  mediaStreamSource: MediaStreamAudioSourceNode;
}

/** Normalized browser microphone permission state, including `'unknown'` when the Permissions API is unavailable. */
export type MicrophonePermissionState = 'granted' | 'denied' | 'prompt' | 'unknown';

/** Callback contract for audio engine lifecycle and permission change notifications. */
export interface AudioEngineEvents {
  onMicrophonePermissionChange: (state: MicrophonePermissionState) => void;
  onAudioContextStateChange: (state: AudioContextState) => void;
  onError: (error: Error) => void;
}

/** Metadata and decoded PCM payload for a cached audio asset. */
export interface AudioAsset {
  id: string;
  name: string;
  buffer: AudioBuffer;
  /** Asset length in seconds. */
  duration: number;
  /** Sample rate in Hz. */
  sampleRate: number;
  channels: number;
}

/** Internal LRU cache record tracking a decoded AudioBuffer and its estimated byte footprint. */
export interface AudioBufferCacheEntry {
  buffer: AudioBuffer;
  /** Unix timestamp in milliseconds of the most recent cache hit or insert. */
  lastAccessed: number;
  /** Estimated uncompressed float32 PCM size in bytes (`length * numberOfChannels * 4`). */
  size: number;
}

/** Snapshot of the master output gain configuration. */
export interface MasterGainState {
  /** Linear master gain in the range `0..1`. */
  volume: number;
  isMuted: boolean;
}