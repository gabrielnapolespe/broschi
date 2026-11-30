/**
 * Track domain models.
 *
 * The track model mirrors the Phase 3 contract: `id`, `name`, `color`,
 * `volume`, `mute`, `solo`, `recordArm`, `selected` and `clips[]`.
 *
 * Runtime-only resources (Web Audio nodes) deliberately live in the
 * `AudioEngine`, never in this store, so the persisted snapshot stays a plain
 * JSON structure.
 */

/**
 * Track color palette - 12 distinct colors for track identification.
 */
export const TRACK_COLORS = [
  '#FF6B6B', // Red
  '#4ECDC4', // Teal
  '#45B7D1', // Blue
  '#96CEB4', // Green
  '#FFEAA7', // Yellow
  '#DDA0DD', // Plum
  '#98D8C8', // Mint
  '#F7DC6F', // Gold
  '#BB8FCE', // Lavender
  '#85C1E9', // Light Blue
  '#F8B500', // Orange
  '#EC7063', // Coral
] as const;

/** Union of valid hex color literals from {@link TRACK_COLORS}. */
export type TrackColor = (typeof TRACK_COLORS)[number];

/**
 * Per-track control state.
 *
 * `mute`, `solo`, `recordArm` and `selected` are ephemeral: they are reset on
 * reload and never written to storage.
 */
export interface TrackControls {
  /** Linear gain in the 0-1 range. */
  volume: number;
  mute: boolean;
  solo: boolean;
  recordArm: boolean;
  selected: boolean;
}

/**
 * Audio clip metadata.
 *
 * A clip is a non-destructive reference into an immutable audio asset: it
 * describes where the asset starts on the timeline and which slice of it is
 * used. Phase 4 adds the clip lifecycle actions to the timeline store.
 */
export interface AudioClip {
  id: string;
  /** Identifier of the immutable source asset. */
  assetId: string;
  /** Timeline position of the clip start, in seconds. */
  startTime: number;
  /** Offset into the source asset, in seconds. */
  sourceOffset: number;
  /** Playable length of the clip, in seconds. */
  duration: number;
  /** Clip-level gain in the 0-1 range. */
  gain: number;
  /** CSS color used for the waveform. */
  color: string;
}

/**
 * Audio track model.
 */
export interface AudioTrack {
  id: string;
  name: string;
  color: TrackColor;
  volume: number;
  mute: boolean;
  solo: boolean;
  recordArm: boolean;
  selected: boolean;
  clips: AudioClip[];
  /** Associated tuner configuration ID, or `null` when unassigned. */
  tuningConfigId: string | null;
}

/**
 * Fields that are never persisted: they describe the current session only.
 */
export const EPHEMERAL_TRACK_FIELDS = [
  'mute',
  'solo',
  'recordArm',
  'selected',
] as const;

const DEFAULT_TRACK_NAME_PREFIX = 'Track';

/**
 * Generates the next available sequential track name (e.g. "Track 1").
 */
export function generateNextTrackName(existingTracks: AudioTrack[]): string {
  let index = 1;
  while (existingTracks.some((t) => t.name === `${DEFAULT_TRACK_NAME_PREFIX} ${index}`)) {
    index++;
  }
  return `${DEFAULT_TRACK_NAME_PREFIX} ${index}`;
}

/**
 * Creates a track with the default control state.
 */
export function createTrack(
  name: string,
  colorIndex: number = 0,
  tuningConfigId: string | null = null,
): AudioTrack {
  return {
    id: `track-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name,
    color: TRACK_COLORS[colorIndex % TRACK_COLORS.length] ?? TRACK_COLORS[0],
    volume: 1,
    mute: false,
    solo: false,
    recordArm: false,
    selected: false,
    clips: [],
    tuningConfigId,
  };
}

/**
 * Creates a clip bound to a track.
 */
export function createClip(
  assetId: string,
  startTime: number,
  sourceOffset: number,
  duration: number,
  color: string
): AudioClip {
  return {
    id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    assetId,
    startTime,
    sourceOffset,
    duration,
    gain: 1,
    color,
  };
}

/**
 * Validates a track name against the rest of the list.
 */
export function validateTrackName(
  name: string,
  existingTracks: AudioTrack[],
  excludeTrackId?: string
): string | null {
  const trimmedName = name.trim();

  if (!trimmedName) {
    return 'Track name cannot be empty';
  }

  if (trimmedName.length > 50) {
    return 'Track name cannot exceed 50 characters';
  }

  const isDuplicate = existingTracks.some(
    (track) =>
      track.id !== excludeTrackId &&
      track.name.toLowerCase() === trimmedName.toLowerCase()
  );

  return isDuplicate ? 'A track with this name already exists' : null;
}

/**
 * Clamps a linear gain value into the 0-1 range.
 */
export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) {
    return 1;
  }
  return Math.max(0, Math.min(1, volume));
}

/**
 * Converts a linear gain value to decibels for display.
 */
export function volumeToDb(volume: number): number {
  if (volume <= 0) {
    return -Infinity;
  }
  return 20 * Math.log10(volume);
}

/**
 * Converts decibels to a linear gain value.
 */
export function dbToVolume(db: number): number {
  if (!Number.isFinite(db)) {
    return 0;
  }
  return Math.pow(10, db / 20);
}

/**
 * Computes the effective gain of a track given the solo state of the project.
 *
 * When any track is soloed, every non-soloed track is silent regardless of its
 * own mute flag.
 */
export function resolveTrackGain(track: AudioTrack, anySoloed: boolean): number {
  if (track.mute) {
    return 0;
  }

  if (anySoloed && !track.solo) {
    return 0;
  }

  return clampVolume(track.volume);
}
