/**
 * Master output volume fader, mute toggle, and decibel readout for the transport bar.
 */
import { volumeToDb } from '../../tracks/types';

interface MasterVolumeProps {
  /** Linear master gain in the range 0..1. */
  volume: number;
  isMuted: boolean;
  onChangeVolume: (volume: number) => void;
  onToggleMute: () => void;
}

/**
 * Renders the master mute button, linear 0..1 gain range slider, and dB readout.
 * Displays effective output (0 / `-∞ dB`) while muted without overwriting the stored volume.
 */
export function MasterVolume({
  volume,
  isMuted,
  onChangeVolume,
  onToggleMute,
}: MasterVolumeProps) {
  // Reflect silence visually when muted while preserving the underlying volume level for unmute.
  const effectiveVolume = isMuted ? 0 : volume;
  const db = volumeToDb(effectiveVolume);
  const dbText = db > -Infinity ? `${db.toFixed(1)} dB` : '-∞ dB';

  return (
    <div
      className="master-volume"
      role="group"
      aria-label="Master volume"
      data-testid="master-volume"
    >
      <button
        type="button"
        className={`transport-btn ${isMuted ? 'active' : ''}`}
        onClick={onToggleMute}
        aria-pressed={isMuted}
        aria-label={isMuted ? 'Unmute master output' : 'Mute master output'}
        title={isMuted ? 'Unmute master' : 'Mute master'}
        data-testid="master-mute-btn"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M2.5 6H5.5L9.5 3V13L5.5 10H2.5V6Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {isMuted ? (
            <path
              d="M11.5 6L14.5 10M14.5 6L11.5 10"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M11.5 5.5C12.5 6.5 12.5 9.5 11.5 10.5M13.2 4C15 6 15 10 13.2 12"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          )}
        </svg>
      </button>

      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={effectiveVolume}
        onChange={(e) => onChangeVolume(Number(e.target.value))}
        className="master-volume__slider"
        aria-label={`Master volume: ${dbText}`}
        data-testid="master-volume-slider"
      />
      <span className="master-volume__db" aria-hidden="true">
        {dbText}
      </span>
    </div>
  );
}
