/**
 * Schema and storage record types for persisted audio projects, deduplicated audio blobs,
 * crash-recovery snapshots, and project picker summaries.
 */
import type {
  LoopRegion,
  PlaybackRange,
  TimelineAudioClip,
  TimelineViewState,
} from '../timeline/types';
import type { TrackColor } from '../tracks/types';

/** Current serialized project schema version used for forward migrations. */
export const PROJECT_SCHEMA_VERSION = 1;

/**
 * Persisted representation of a track (transient mute/solo/record-arm states are excluded).
 */
export interface SerializedTrack {
  id: string;
  name: string;
  color: TrackColor;
  /** Linear track gain in the range `0..1` (or mixer scale). */
  volume: number;
  tuningConfigId?: string | null;
}

/**
 * Metadata reference linking a timeline asset ID to its deduplicated binary blob hash.
 */
export interface SerializedAssetRef {
  id: string;
  name: string;
  /** Content hash key referencing an `AudioAssetRecord` in `ProjectDB`. */
  hash: string;
  /** Asset duration in seconds. */
  duration: number;
  /** Sample rate in Hz. */
  sampleRate: number;
  channels: number;
}

/**
 * Versioned project document stored in the IndexedDB `projects` object store.
 */
export interface AudioProjectRecord {
  id: string;
  name: string;
  version: number;
  /** Creation timestamp in Unix epoch milliseconds. */
  createdAt: number;
  /** Last-saved timestamp in Unix epoch milliseconds. */
  updatedAt: number;
  tracks: SerializedTrack[];
  assets: SerializedAssetRef[];
  clips: TimelineAudioClip[];
  timeline: TimelineViewState;
  transport: {
    loopRegion: LoopRegion | null;
    playbackRange: PlaybackRange | null;
  };
}

/**
 * Deduplicated binary audio asset stored in the IndexedDB `audioAssets` object store.
 */
export interface AudioAssetRecord {
  /** Content hash used as the primary key. */
  hash: string;
  name: string;
  mimeType: string;
  /** Blob byte length. */
  size: number;
  blob: Blob;
  refCount: number;
  /** Creation timestamp in Unix epoch milliseconds. */
  createdAt: number;
}

/**
 * Periodic auto-save snapshot used to recover unsaved work after an unexpected reload/crash.
 */
export interface ProjectSnapshotRecord {
  id: string;
  projectId: string;
  /** Snapshot timestamp in Unix epoch milliseconds. */
  savedAt: number;
  project: AudioProjectRecord;
}

/**
 * Lightweight project metadata rendered in the Open Project list without loading audio blobs.
 */
export interface ProjectSummary {
  id: string;
  name: string;
  /** Last-saved timestamp in Unix epoch milliseconds. */
  updatedAt: number;
  trackCount: number;
  clipCount: number;
}
