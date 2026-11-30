/**
 * Transport recording button group providing record start/stop, input monitoring toggle,
 * and live recording status/cancel indicator.
 */
import { RecordingIndicator } from '../../recording/components/RecordingIndicator';
import type { RecordingStatus } from '../../recording/types';

interface RecordingControlsProps {
  status: RecordingStatus;
  /** Elapsed duration of the active take in seconds. */
  elapsedSeconds: number;
  monitoringEnabled: boolean;
  onToggleRecord: () => void;
  onCancelRecord: () => void;
  onToggleMonitoring: () => void;
}

/**
 * Renders the record trigger, live input monitoring toggle, and `RecordingIndicator`.
 * Disables the record button while recorded audio is being finalized (`status === 'processing'`).
 */
export function RecordingControls({
  status,
  elapsedSeconds,
  monitoringEnabled,
  onToggleRecord,
  onCancelRecord,
  onToggleMonitoring,
}: RecordingControlsProps) {
  const isRecording = status === 'recording';

  return (
    <div className="recording-controls" role="group" aria-label="Recording controls">
      <button
        type="button"
        className={`transport-btn transport-btn--record ${isRecording ? 'active recording' : ''}`}
        onClick={onToggleRecord}
        aria-pressed={isRecording}
        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
        title={isRecording ? 'Stop recording' : 'Record on armed track'}
        disabled={status === 'processing'}
        data-testid="transport-record-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="5.5" fill="currentColor" />
        </svg>
      </button>

      <button
        type="button"
        className={`transport-btn ${monitoringEnabled ? 'active' : ''}`}
        onClick={onToggleMonitoring}
        aria-pressed={monitoringEnabled}
        aria-label={monitoringEnabled ? 'Disable input monitoring' : 'Enable input monitoring'}
        title={monitoringEnabled ? 'Input monitoring ON' : 'Input monitoring OFF'}
        data-testid="transport-monitor-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M3 9V7.5C3 4.74 5.24 2.5 8 2.5C10.76 2.5 13 4.74 13 7.5V9"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <rect x="2" y="8.5" width="2.5" height="4.5" rx="1" fill="currentColor" />
          <rect x="11.5" y="8.5" width="2.5" height="4.5" rx="1" fill="currentColor" />
        </svg>
      </button>

      <RecordingIndicator
        status={status}
        elapsedSeconds={elapsedSeconds}
        onCancel={onCancelRecord}
      />
    </div>
  );
}
