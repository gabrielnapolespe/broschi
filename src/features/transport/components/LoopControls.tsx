/**
 * Transport loop toggle button controlling whether playback wraps within the active loop region.
 */
import type { LoopRegion } from '../../timeline/types';

interface LoopControlsProps {
  loopRegion: LoopRegion | null;
  onToggleLoop: () => void;
}

/** Renders an accessible toggle button (`aria-pressed`) for enabling or disabling timeline looping. */
export function LoopControls({ loopRegion, onToggleLoop }: LoopControlsProps) {
  const isEnabled = Boolean(loopRegion?.enabled);

  return (
    <button
      type="button"
      className={`transport-btn ${isEnabled ? 'active' : ''}`}
      onClick={onToggleLoop}
      aria-pressed={isEnabled}
      aria-label={isEnabled ? 'Disable loop' : 'Enable loop'}
      title={isEnabled ? 'Disable loop (L)' : 'Enable loop (L)'}
      data-testid="transport-loop-btn"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M12.5 5.5H4.5C3.4 5.5 2.5 6.4 2.5 7.5V8M3.5 10.5H11.5C12.6 10.5 13.5 9.6 13.5 8.5V8"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M10.5 3.5L12.5 5.5L10.5 7.5M5.5 8.5L3.5 10.5L5.5 12.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
