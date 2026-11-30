/**
 * Domain types and listener signatures for the multitrack transport subsystem.
 */
import type { LoopRegion, PlaybackRange, TimeFormat } from '../timeline/types';

/** High-level lifecycle state of the transport and playback engine. */
export type TransportState = 'stopped' | 'playing' | 'paused' | 'recording';

/** Serializable view of the current transport state, timing, loop/range bounds, and master output. */
export interface TransportSnapshot {
  state: TransportState;
  /** Current playhead position in seconds. */
  currentTime: number;
  /** Total project duration in seconds. */
  duration: number;
  loopRegion: LoopRegion | null;
  playbackRange: PlaybackRange | null;
  /** Linear master output gain in the range 0..1. */
  masterVolume: number;
  isMasterMuted: boolean;
  timeFormat: TimeFormat;
}

/** Callback invoked with the current timeline position in seconds. */
export type TimeUpdateListener = (currentTime: number) => void;
/** Callback invoked whenever the transport transitions to a new state. */
export type StateChangeListener = (state: TransportState) => void;
/** Callback invoked when playback reaches the end of the project or active playback range. */
export type EndedListener = () => void;
