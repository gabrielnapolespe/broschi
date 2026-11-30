/**
 * Visual overlay highlighting the user-selected playback range across timeline lanes.
 */
import type { PlaybackRange as PlaybackRangeData } from '../types';

interface PlaybackRangeProps {
  range: PlaybackRangeData | null;
  zoomLevel: number;
  onClear?: () => void;
}

/** Renders a highlighted playback span with an optional clear button when active. */
export function PlaybackRange({ range, zoomLevel, onClear }: PlaybackRangeProps) {
  if (!range || range.endTime <= range.startTime) {
    return null;
  }

  const left = range.startTime * zoomLevel;
  const width = Math.max(2, (range.endTime - range.startTime) * zoomLevel);

  return (
    <div
      className="playback-range"
      style={{ left: `${left}px`, width: `${width}px` }}
      role="region"
      data-testid="playback-range"
      aria-label={`Playback range from ${range.startTime.toFixed(1)}s to ${range.endTime.toFixed(1)}s`}
    >
      {onClear && (
        <button
          type="button"
          className="playback-range__clear"
          onClick={onClear}
          aria-label="Clear playback range"
          title="Clear playback range"
        >
          ×
        </button>
      )}
    </div>
  );
}
