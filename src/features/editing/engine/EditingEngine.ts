/**
 * Pure, stateless clip transformation utilities for non-destructive timeline editing
 * (trim, split, duplicate, move, delete, paste, and grid snapping). All time values are in seconds.
 */
import {
  createTimelineClip,
  MIN_CLIP_DURATION,
  snapTimeToGrid,
  type SnapMode,
  type TimelineAudioClip,
} from '../../timeline/types';

/**
 * Pure, immutable clip transformation functions for non-destructive editing.
 */
export function trimClipPure(
  clip: TimelineAudioClip,
  newSourceOffset: number,
  newDuration: number,
  newStartTime: number = clip.startTime,
  assetDuration?: number,
): TimelineAudioClip {
  // Clamp sourceOffset and duration so the clip stays within [0, assetDuration] and >= MIN_CLIP_DURATION.
  const maxOffset =
    assetDuration !== undefined
      ? Math.max(0, assetDuration - MIN_CLIP_DURATION)
      : Infinity;
  const clampedOffset = Math.max(0, Math.min(newSourceOffset, maxOffset));
  const maxDuration =
    assetDuration !== undefined
      ? Math.max(MIN_CLIP_DURATION, assetDuration - clampedOffset)
      : Infinity;
  const clampedDuration = Math.max(
    MIN_CLIP_DURATION,
    Math.min(newDuration, maxDuration),
  );

  return {
    ...clip,
    startTime: Math.max(0, newStartTime),
    sourceOffset: clampedOffset,
    duration: clampedDuration,
  };
}

/**
 * Splits a clip at `splitTime` (seconds) into two adjacent clips with continuous source offsets.
 *
 * @param clip - Original clip to divide.
 * @param splitTime - Timeline position in seconds where the cut occurs.
 * @returns Tuple `[clipBefore, clipAfter]`, or `null` if either resulting segment would be shorter than `MIN_CLIP_DURATION`.
 */
export function splitClipPure(
  clip: TimelineAudioClip,
  splitTime: number,
): [TimelineAudioClip, TimelineAudioClip] | null {
  const relativeSplit = splitTime - clip.startTime;
  if (
    relativeSplit < MIN_CLIP_DURATION ||
    clip.duration - relativeSplit < MIN_CLIP_DURATION
  ) {
    return null;
  }

  // Keep the original ID on the leading segment and mint a new clip for the trailing segment.
  const clipBefore: TimelineAudioClip = {
    ...clip,
    duration: relativeSplit,
  };

  const clipAfter = createTimelineClip({
    assetId: clip.assetId,
    trackId: clip.trackId,
    name: `${clip.name} (2)`,
    startTime: splitTime,
    sourceOffset: clip.sourceOffset + relativeSplit,
    duration: clip.duration - relativeSplit,
    gain: clip.gain,
    color: clip.color,
  });

  return [clipBefore, clipAfter];
}

/**
 * Creates a new clip copying timing, gain, color, and asset reference from `clip`.
 *
 * @param targetTrackId - Destination track ID (defaults to the source clip's track).
 * @param targetTime - Destination start time in seconds (defaults to immediately after `clip`).
 */
export function duplicateClipPure(
  clip: TimelineAudioClip,
  targetTrackId: string = clip.trackId,
  targetTime: number = clip.startTime + clip.duration,
): TimelineAudioClip {
  return createTimelineClip({
    assetId: clip.assetId,
    trackId: targetTrackId,
    name: `${clip.name} Copy`,
    startTime: Math.max(0, targetTime),
    sourceOffset: clip.sourceOffset,
    duration: clip.duration,
    gain: clip.gain,
    color: clip.color,
  });
}

/**
 * Returns a copy of `clip` moved to `targetTrackId` and `targetTime` (clamped to `>= 0` seconds).
 */
export function moveClipPure(
  clip: TimelineAudioClip,
  targetTrackId: string,
  targetTime: number,
): TimelineAudioClip {
  return {
    ...clip,
    trackId: targetTrackId,
    startTime: Math.max(0, targetTime),
  };
}

/**
 * Returns a new clip array with `clipId` removed.
 */
export function deleteClipPure(
  clips: TimelineAudioClip[],
  clipId: string,
): TimelineAudioClip[] {
  return clips.filter((clip) => clip.id !== clipId);
}

/**
 * Materializes clipboard clips onto `targetTrackId` starting at `playheadTime` (seconds),
 * preserving the relative time offsets between multiple copied clips.
 */
export function pasteClipsPure(
  clipboard: TimelineAudioClip[],
  targetTrackId: string,
  playheadTime: number,
): TimelineAudioClip[] {
  if (clipboard.length === 0) {
    return [];
  }

  // Anchor the earliest copied clip to playheadTime while preserving inter-clip spacing.
  const earliestStart = Math.min(...clipboard.map((c) => c.startTime));
  return clipboard.map((clip) =>
    createTimelineClip({
      assetId: clip.assetId,
      trackId: targetTrackId,
      name: `${clip.name} (Paste)`,
      startTime: Math.max(0, playheadTime + (clip.startTime - earliestStart)),
      sourceOffset: clip.sourceOffset,
      duration: clip.duration,
      gain: clip.gain,
      color: clip.color,
    }),
  );
}

/**
 * Snaps a timeline position in seconds to the active musical/time grid when snapping is enabled,
 * or clamps it to `>= 0` when disabled.
 */
export function snapPosition(
  time: number,
  snapEnabled: boolean,
  snapMode: SnapMode,
  bpm: number,
  beatsPerBar: number,
  zoomLevel: number,
): number {
  if (!snapEnabled) {
    return Math.max(0, time);
  }
  return snapTimeToGrid(time, snapMode, bpm, beatsPerBar, zoomLevel);
}
