/**
 * Primary transport playback button cluster: return-to-start, rewind, play/pause, stop, and fast-forward.
 */
import type { TransportState } from '../types';

interface PlaybackControlsProps {
  state: TransportState;
  onReturnToStart: () => void;
  onRewind: () => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onFastForward: () => void;
}

/** Renders the grouped playback navigation and transport action buttons with keyboard-shortcut tooltips. */
export function PlaybackControls({
  state,
  onReturnToStart,
  onRewind,
  onTogglePlayPause,
  onStop,
  onFastForward,
}: PlaybackControlsProps) {
  const isPlaying = state === 'playing';

  return (
    <div className="transport-controls" role="group" aria-label="Playback controls">
      <button
        type="button"
        className="transport-btn"
        onClick={onReturnToStart}
        aria-label="Return to start"
        title="Return to start (Home)"
        data-testid="transport-start-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 3V13M13 3L6 8L13 13V3Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </button>

      <button
        type="button"
        className="transport-btn"
        onClick={onRewind}
        aria-label="Rewind 5 seconds"
        title="Rewind (←)"
        data-testid="transport-rewind-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 3L2 8L8 13V3ZM14 3L8 8L14 13V3Z" fill="currentColor" />
        </svg>
      </button>

      <button
        type="button"
        className={`transport-btn transport-btn--primary ${isPlaying ? 'active' : ''}`}
        onClick={onTogglePlayPause}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        aria-pressed={isPlaying}
        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
        data-testid="transport-play-btn"
      >
        {isPlaying ? (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="3" y="2.5" width="3.5" height="11" rx="0.75" fill="currentColor" />
            <rect x="9.5" y="2.5" width="3.5" height="11" rx="0.75" fill="currentColor" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 2.5L13.5 8L4 13.5V2.5Z" fill="currentColor" />
          </svg>
        )}
      </button>

      <button
        type="button"
        className="transport-btn"
        onClick={onStop}
        aria-label="Stop"
        title="Stop (Enter)"
        data-testid="transport-stop-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="10" height="10" rx="1.25" fill="currentColor" />
        </svg>
      </button>

      <button
        type="button"
        className="transport-btn"
        onClick={onFastForward}
        aria-label="Fast forward 5 seconds"
        title="Fast forward (→)"
        data-testid="transport-ff-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2 3L8 8L2 13V3ZM8 3L14 8L8 13V3Z" fill="currentColor" />
        </svg>
      </button>
    </div>
  );
}
