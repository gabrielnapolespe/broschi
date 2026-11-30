/**
 * Compact status indicator rendered while audio recording or post-capture saving is active,
 * displaying the recording badge, elapsed clock, and an optional discard action.
 */
import { formatTime } from '../../timeline/types';
import type { RecordingStatus } from '../types';

interface RecordingIndicatorProps {
  status: RecordingStatus;
  /** Elapsed recording time in seconds. */
  elapsedSeconds: number;
  /** Optional handler to cancel and discard the in-progress recording. */
  onCancel?: () => void;
}

/**
 * Displays an accessible live status badge (`REC` / `SAVING…`) and elapsed `MM:SS.xx` timer
 * whenever recording is active or finalizing; renders `null` while idle or in error.
 */
export function RecordingIndicator({
  status,
  elapsedSeconds,
  onCancel,
}: RecordingIndicatorProps) {
  if (status !== 'recording' && status !== 'processing') {
    return null;
  }

  return (
    // Polite live region announces recording/saving transitions without interrupting ongoing focus.
    <div
      className="recording-indicator"
      role="status"
      aria-live="polite"
      data-testid="recording-indicator"
    >
      <span className="recording-indicator__dot" aria-hidden="true" />
      <span className="recording-indicator__label">
        {status === 'processing' ? 'SAVING…' : 'REC'}
      </span>
      <span className="recording-indicator__time">
        {/* Trim millisecond precision from formatTime() output to HH:MM:SS / MM:SS.xx display width. */}
        {formatTime(elapsedSeconds).slice(0, 8)}
      </span>
      {status === 'recording' && onCancel && (
        <button
          type="button"
          className="recording-indicator__cancel"
          onClick={onCancel}
          aria-label="Discard recording"
          title="Discard recording"
          data-testid="cancel-recording-btn"
        >
          Discard
        </button>
      )}
    </div>
  );
}
