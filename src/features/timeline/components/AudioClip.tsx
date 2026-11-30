/**
 * Interactive timeline audio clip component supporting selection, drag-to-move,
 * non-destructive left/right edge trimming, waveform visualization, and quick actions.
 */
import { useCallback, useRef } from 'react';

import {
  MIN_CLIP_DURATION,
  snapTimeToGrid,
  type SnapMode,
  type TimelineAudioAsset,
  type TimelineAudioClip,
} from '../types';
import { Waveform } from './Waveform';

interface AudioClipProps {
  clip: TimelineAudioClip;
  asset: TimelineAudioAsset | undefined;
  zoomLevel: number;
  isSelected: boolean;
  snapEnabled: boolean;
  snapMode: SnapMode;
  bpm: number;
  beatsPerBar: number;
  onSelect: (clipId: string, additive: boolean) => void;
  onMove: (clipId: string, newStartTime: number) => void;
  onMoveCommit?: (clipId: string, previousStartTime: number, nextStartTime: number) => void;
  onTrim: (
    clipId: string,
    sourceOffset: number,
    duration: number,
    startTime: number,
  ) => void;
  onTrimCommit?: (
    clipId: string,
    previous: { sourceOffset: number; duration: number; startTime: number },
    next: { sourceOffset: number; duration: number; startTime: number },
  ) => void;
  onSplit: (clipId: string) => void;
  onDuplicate: (clipId: string) => void;
  onDelete: (clipId: string) => void;
}

/**
 * Renders a positioned audio clip on a track lane with mouse/keyboard selection,
 * snapping move and trim handles, waveform preview, and inline edit buttons.
 */
export function AudioClip({
  clip,
  asset,
  zoomLevel,
  isSelected,
  snapEnabled,
  snapMode,
  bpm,
  beatsPerBar,
  onSelect,
  onMove,
  onMoveCommit,
  onTrim,
  onTrimCommit,
  onSplit,
  onDuplicate,
  onDelete,
}: AudioClipProps) {
  const dragOriginRef = useRef({
    clientX: 0,
    startTime: clip.startTime,
    sourceOffset: clip.sourceOffset,
    duration: clip.duration,
  });

  const left = clip.startTime * zoomLevel;
  const width = Math.max(16, clip.duration * zoomLevel);

  // Compute normalized [0, 1] slice of the backing audio asset corresponding to the clip's trim window.
  const assetDuration = asset?.duration ?? clip.duration + clip.sourceOffset;
  const startRatio = assetDuration > 0 ? clip.sourceOffset / assetDuration : 0;
  const endRatio =
    assetDuration > 0 ? Math.min(1, (clip.sourceOffset + clip.duration) / assetDuration) : 1;

  const applySnap = useCallback(
    (time: number) =>
      snapEnabled
        ? snapTimeToGrid(time, snapMode, bpm, beatsPerBar, zoomLevel)
        : Math.max(0, time),
    [snapEnabled, snapMode, bpm, beatsPerBar, zoomLevel],
  );

  const handleBodyMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      onSelect(clip.id, event.shiftKey || event.metaKey || event.ctrlKey);

      dragOriginRef.current = {
        clientX: event.clientX,
        startTime: clip.startTime,
        sourceOffset: clip.sourceOffset,
        duration: clip.duration,
      };
      let latestStart = clip.startTime;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const deltaSeconds = (moveEvent.clientX - dragOriginRef.current.clientX) / zoomLevel;
        latestStart = applySnap(dragOriginRef.current.startTime + deltaSeconds);
        onMove(clip.id, latestStart);
      };

      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        // Emit a single commit event on release so callers can record one undo entry per drag.
        if (latestStart !== dragOriginRef.current.startTime) {
          onMoveCommit?.(clip.id, dragOriginRef.current.startTime, latestStart);
        }
      };

      // Attach listeners on document so dragging continues smoothly if the pointer leaves the clip.
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [applySnap, clip.duration, clip.id, clip.sourceOffset, clip.startTime, onMove, onMoveCommit, onSelect, zoomLevel],
  );

  const handleTrimLeftMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const origin = {
        clientX: event.clientX,
        startTime: clip.startTime,
        sourceOffset: clip.sourceOffset,
        duration: clip.duration,
      };
      let latest = {
        sourceOffset: clip.sourceOffset,
        duration: clip.duration,
        startTime: clip.startTime,
      };

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const rawDelta = (moveEvent.clientX - origin.clientX) / zoomLevel;
        const snappedStart = applySnap(origin.startTime + rawDelta);
        const appliedDelta = snappedStart - origin.startTime;

        // Clamp left trim so sourceOffset never goes negative and duration stays >= MIN_CLIP_DURATION.
        const minDelta = -origin.sourceOffset;
        const maxDelta = origin.duration - MIN_CLIP_DURATION;
        const clampedDelta = Math.max(minDelta, Math.min(maxDelta, appliedDelta));

        latest = {
          startTime: Math.max(0, origin.startTime + clampedDelta),
          sourceOffset: Math.max(0, origin.sourceOffset + clampedDelta),
          duration: Math.max(MIN_CLIP_DURATION, origin.duration - clampedDelta),
        };
        onTrim(clip.id, latest.sourceOffset, latest.duration, latest.startTime);
      };

      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        if (
          latest.duration !== origin.duration ||
          latest.sourceOffset !== origin.sourceOffset
        ) {
          onTrimCommit?.(
            clip.id,
            {
              sourceOffset: origin.sourceOffset,
              duration: origin.duration,
              startTime: origin.startTime,
            },
            latest,
          );
        }
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [applySnap, clip.duration, clip.id, clip.sourceOffset, clip.startTime, onTrim, onTrimCommit, zoomLevel],
  );

  const handleTrimRightMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const origin = {
        clientX: event.clientX,
        startTime: clip.startTime,
        sourceOffset: clip.sourceOffset,
        duration: clip.duration,
      };
      let latestDuration = clip.duration;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const rawDelta = (moveEvent.clientX - origin.clientX) / zoomLevel;
        const snappedEnd = applySnap(origin.startTime + origin.duration + rawDelta);
        const rawDuration = snappedEnd - origin.startTime;
        const maxDuration = Math.max(
          MIN_CLIP_DURATION,
          assetDuration - origin.sourceOffset,
        );
        latestDuration = Math.max(MIN_CLIP_DURATION, Math.min(maxDuration, rawDuration));
        onTrim(clip.id, origin.sourceOffset, latestDuration, origin.startTime);
      };

      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        if (latestDuration !== origin.duration) {
          onTrimCommit?.(
            clip.id,
            {
              sourceOffset: origin.sourceOffset,
              duration: origin.duration,
              startTime: origin.startTime,
            },
            {
              sourceOffset: origin.sourceOffset,
              duration: latestDuration,
              startTime: origin.startTime,
            },
          );
        }
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [applySnap, assetDuration, clip.duration, clip.id, clip.sourceOffset, clip.startTime, onTrim, onTrimCommit, zoomLevel],
  );

  return (
    <div
      className={`audio-clip ${isSelected ? 'audio-clip--selected' : ''}`}
      style={{
        left: `${left}px`,
        width: `${width}px`,
        borderColor: clip.color,
      }}
      onMouseDown={handleBodyMouseDown}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`Audio clip ${clip.name}, starts at ${clip.startTime.toFixed(1)} seconds, duration ${clip.duration.toFixed(1)} seconds`}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(clip.id, event.shiftKey);
        } else if (event.key === 'Delete' || event.key === 'Backspace') {
          event.preventDefault();
          onDelete(clip.id);
        }
      }}
      data-testid={`audio-clip-${clip.id}`}
    >
      <div
        className="audio-clip__trim-handle audio-clip__trim-handle--left"
        onMouseDown={handleTrimLeftMouseDown}
        role="presentation"
        title="Drag to trim start"
        data-testid={`clip-trim-left-${clip.id}`}
      />

      <div className="audio-clip__header" style={{ backgroundColor: clip.color }}>
        <span className="audio-clip__name">{clip.name}</span>
        {/* Hide inline action buttons when the clip is too narrow to fit them cleanly. */}
        {isSelected && width >= 96 && (
          <div
            className="audio-clip__actions"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="audio-clip__action-btn"
              onClick={() => onSplit(clip.id)}
              title="Split at playhead (S)"
              aria-label={`Split ${clip.name}`}
            >
              S
            </button>
            <button
              type="button"
              className="audio-clip__action-btn"
              onClick={() => onDuplicate(clip.id)}
              title="Duplicate clip (D)"
              aria-label={`Duplicate ${clip.name}`}
            >
              D
            </button>
            <button
              type="button"
              className="audio-clip__action-btn"
              onClick={() => onDelete(clip.id)}
              title="Delete clip (Del)"
              aria-label={`Delete ${clip.name}`}
            >
              ×
            </button>
          </div>
        )}
      </div>

      <div className="audio-clip__waveform">
        <Waveform
          clipId={clip.id}
          peaks={asset?.peaks ?? null}
          width={Math.max(12, width - 4)}
          height={44}
          color={clip.color}
          startRatio={startRatio}
          endRatio={endRatio}
        />
      </div>

      <div
        className="audio-clip__trim-handle audio-clip__trim-handle--right"
        onMouseDown={handleTrimRightMouseDown}
        role="presentation"
        title="Drag to trim end"
        data-testid={`clip-trim-right-${clip.id}`}
      />
    </div>
  );
}
