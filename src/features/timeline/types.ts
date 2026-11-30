/**
 * Domain types, layout constants, waveform peak downsampling, time/musical
 * formatting, grid snapping utilities, and clip factories for the timeline feature.
 */

/** Grid unit used when snapping clip edits and drags. */
export type SnapMode = 'second' | 'beat' | 'bar' | 'frame';
/** Display format used for time ruler tick labels. */
export type TimeFormat = 'time' | 'bars';

/** Metadata and downsampled waveform envelope for a decoded audio asset on the timeline. */
export interface TimelineAudioAsset {
  id: string;
  name: string;
  /** Total asset duration in seconds. */
  duration: number;
  /** Decoded sample rate in Hz. */
  sampleRate: number;
  channels: number;
  /** Interleaved [min, max, min, max, ...] peak samples normalized to [-1, 1]. */
  peaks: Float32Array;
  /** Optional raw encoded blob for IndexedDB persistence. */
  blob?: Blob;
  /** Optional content hash for IndexedDB deduplication. */
  hash?: string;
}

/** Positioned, trimmable instance of a `TimelineAudioAsset` placed on a track lane. */
export interface TimelineAudioClip {
  id: string;
  assetId: string;
  trackId: string;
  name: string;
  /** Start position on the timeline in seconds. */
  startTime: number;
  /** Offset into the source audio asset in seconds. */
  sourceOffset: number;
  /** Playable clip duration in seconds. */
  duration: number;
  /** Clip-level gain in [0, 1]. */
  gain: number;
  color: string;
}

/** Viewport zoom, scroll offsets, grid/snap configuration, and musical tempo settings. */
export interface TimelineViewState {
  /** Pixels per second. */
  zoomLevel: number;
  scrollX: number;
  scrollY: number;
  gridEnabled: boolean;
  snapEnabled: boolean;
  snapMode: SnapMode;
  timeFormat: TimeFormat;
  bpm: number;
  /** Musical time signature represented as `[beatsPerBar, beatUnit]`. */
  timeSignature: [number, number];
}

/** Highlighted time span on the timeline in seconds. */
export interface PlaybackRange {
  startTime: number;
  endTime: number;
}

/** Repeatable playback loop span in seconds along with its active toggle state. */
export interface LoopRegion {
  startTime: number;
  endTime: number;
  enabled: boolean;
}

/** Minimum horizontal timeline zoom in pixels per second. */
export const MIN_ZOOM_LEVEL = 10;
/** Maximum horizontal timeline zoom in pixels per second. */
export const MAX_ZOOM_LEVEL = 400;
/** Default horizontal timeline zoom in pixels per second. */
export const DEFAULT_ZOOM_LEVEL = 80;
/** Shortest allowable clip length in seconds to keep clips selectable and split-safe. */
export const MIN_CLIP_DURATION = 0.1; // 100ms
/** Baseline visible timeline span in seconds when a project is empty or short. */
export const DEFAULT_TIMELINE_DURATION = 60; // seconds minimum visible timeline

/**
 * Computes a downsampled min/max peak envelope from an AudioBuffer for fast
 * Canvas waveform rendering without blocking the main thread per frame.
 */
export function computePeakEnvelope(
  buffer: AudioBuffer,
  bucketCount = 1024,
): Float32Array {
  const safeBuckets = Math.max(1, Math.min(bucketCount, buffer.length || 1));
  const peaks = new Float32Array(safeBuckets * 2);

  if (buffer.length === 0 || buffer.numberOfChannels === 0) {
    return peaks;
  }

  const channelData = buffer.getChannelData(0);
  const samplesPerBucket = Math.max(1, Math.floor(channelData.length / safeBuckets));

  for (let b = 0; b < safeBuckets; b++) {
    const start = b * samplesPerBucket;
    // Extend the final bucket to the end of the buffer so remainder samples are not dropped.
    const end = b === safeBuckets - 1 ? channelData.length : Math.min(channelData.length, start + samplesPerBucket);
    let min = 1;
    let max = -1;

    for (let i = start; i < end; i++) {
      const sample = channelData[i] ?? 0;
      if (sample < min) min = sample;
      if (sample > max) max = sample;
    }

    if (min > max) {
      min = 0;
      max = 0;
    }

    peaks[b * 2] = min;
    peaks[b * 2 + 1] = max;
  }

  return peaks;
}

/**
 * Formats seconds as MM:SS.mmm.
 */
export function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalMs = Math.round(safe * 1000);
  const minutes = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/**
 * Formats seconds as Bar:Beat.Tick (1-indexed).
 */
export function formatBarsBeats(
  seconds: number,
  bpm = 120,
  beatsPerBar = 4,
): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const safeBpm = bpm > 0 ? bpm : 120;
  const safeBeats = beatsPerBar > 0 ? beatsPerBar : 4;
  const totalBeats = (safe * safeBpm) / 60;
  const bar = Math.floor(totalBeats / safeBeats) + 1;
  const beat = Math.floor(totalBeats % safeBeats) + 1;
  const sub = Math.floor((totalBeats - Math.floor(totalBeats)) * 100);
  return `${bar}:${beat}.${String(sub).padStart(2, '0')}`;
}

/**
 * Chooses a clean major tick interval in seconds based on zoomLevel (px/sec).
 */
export function getTickInterval(zoomLevel: number): number {
  if (zoomLevel >= 300) return 0.1;
  if (zoomLevel >= 160) return 0.5;
  if (zoomLevel >= 70) return 1;
  if (zoomLevel >= 35) return 2;
  if (zoomLevel >= 18) return 5;
  return 10;
}

/**
 * Returns the snap grid step in seconds for the given mode and tempo.
 */
export function getSnapStepSeconds(
  snapMode: SnapMode,
  bpm = 120,
  beatsPerBar = 4,
): number {
  const safeBpm = bpm > 0 ? bpm : 120;
  switch (snapMode) {
    case 'second':
      return 1;
    case 'beat':
      return 60 / safeBpm;
    case 'bar':
      return (60 / safeBpm) * beatsPerBar;
    case 'frame':
      return 1 / 30;
  }
}

/**
 * Snaps a time value in seconds to the nearest grid line if within threshold.
 */
export function snapTimeToGrid(
  time: number,
  snapMode: SnapMode,
  bpm = 120,
  beatsPerBar = 4,
  zoomLevel = DEFAULT_ZOOM_LEVEL,
  thresholdPx = 10,
): number {
  const step = getSnapStepSeconds(snapMode, bpm, beatsPerBar);
  if (step <= 0) {
    return Math.max(0, time);
  }
  const nearest = Math.round(time / step) * step;
  const distancePx = Math.abs(nearest - time) * zoomLevel;
  if (distancePx <= thresholdPx) {
    return Math.max(0, nearest);
  }
  return Math.max(0, time);
}

/**
 * Creates a normalized `TimelineAudioClip` with a generated ID if omitted and
 * bounds clamped to valid non-negative timing, minimum duration, and [0, 1] gain.
 */
export function createTimelineClip(params: {
  id?: string;
  assetId: string;
  trackId: string;
  name: string;
  startTime: number;
  sourceOffset?: number;
  duration: number;
  gain?: number;
  color: string;
}): TimelineAudioClip {
  return {
    id:
      params.id ??
      `clip-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    assetId: params.assetId,
    trackId: params.trackId,
    name: params.name,
    startTime: Math.max(0, params.startTime),
    sourceOffset: Math.max(0, params.sourceOffset ?? 0),
    duration: Math.max(MIN_CLIP_DURATION, params.duration),
    gain: Math.max(0, Math.min(1, params.gain ?? 1)),
    color: params.color,
  };
}
