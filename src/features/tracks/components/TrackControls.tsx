/**
 * Reusable accessible track mixer controls: volume slider with dB readout,
 * mute/solo/record-arm toggle buttons, cyclic color swatch picker, and track name input.
 */
import type { TrackColor } from '../types';

interface VolumeSliderProps {
  trackId: string;
  /** Linear gain in the 0–1 range. */
  volume: number;
  onChange: (volume: number) => void;
  disabled?: boolean;
}

/** Linear gain range slider (0–1) paired with a decibel readout (`20 * log10(volume)`). */
export function VolumeSlider({ trackId, volume, onChange, disabled }: VolumeSliderProps) {
  const volumeDb = volume > 0 ? 20 * Math.log10(volume) : -Infinity;

  return (
    <div className="track-controls__volume" role="group" aria-label="Track volume">
      <label htmlFor={`volume-${trackId}`} className="visually-hidden">
        Volume
      </label>
      <input
        id={`volume-${trackId}`}
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        className="track-controls__volume-slider"
        aria-label={`Volume: ${volumeDb > -Infinity ? volumeDb.toFixed(1) : '-∞'} dB`}
      />
      <span className="track-controls__volume-db" aria-hidden="true">
        {volumeDb > -Infinity ? `${volumeDb.toFixed(1)} dB` : '-∞ dB'}
      </span>
    </div>
  );
}

interface MuteButtonProps {
  trackId: string;
  isMuted: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

/** Accessible toggle button for muting or unmuting a track. */
export function MuteButton({ trackId, isMuted, onToggle, disabled }: MuteButtonProps) {
  return (
    <button
      className={`track-controls__btn track-controls__btn--mute ${isMuted ? 'active' : ''}`}
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={isMuted}
      aria-label={isMuted ? 'Unmute track' : 'Mute track'}
      data-testid={`mute-btn-${trackId}`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        {isMuted ? (
          <>
            <path
              d="M4 4L12 12M12 4L4 12"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M3 11V5C3 3.89543 3.89543 3 5 3H9L13 7V9"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <path
            d="M3 11V5C3 3.89543 3.89543 3 5 3H9L13 7V9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </button>
  );
}

interface SoloButtonProps {
  trackId: string;
  isSoloed: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

/** Accessible toggle button for soloing or unsoloing a track. */
export function SoloButton({ trackId, isSoloed, onToggle, disabled }: SoloButtonProps) {
  return (
    <button
      className={`track-controls__btn track-controls__btn--solo ${isSoloed ? 'active' : ''}`}
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={isSoloed}
      aria-label={isSoloed ? 'Unsolo track' : 'Solo track'}
      data-testid={`solo-btn-${trackId}`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="8" cy="8" r="3" fill="currentColor" />
      </svg>
    </button>
  );
}

interface RecordArmButtonProps {
  trackId: string;
  isArmed: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

/** Accessible toggle button for arming or disarming a track for recording. */
export function RecordArmButton({ trackId, isArmed, onToggle, disabled }: RecordArmButtonProps) {
  return (
    <button
      className={`track-controls__btn track-controls__btn--record ${isArmed ? 'active armed' : ''}`}
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={isArmed}
      aria-label={isArmed ? 'Disarm track for recording' : 'Arm track for recording'}
      data-testid={`record-arm-btn-${trackId}`}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" />
        {isArmed && <circle cx="8" cy="8" r="4" fill="currentColor" />}
      </svg>
    </button>
  );
}

interface ColorPickerProps {
  trackId: string;
  color: TrackColor;
  onChange: (color: TrackColor) => void;
  disabled?: boolean;
}

import { TRACK_COLORS } from '../types';

/** Swatch button that cycles sequentially through {@link TRACK_COLORS} on click or keyboard activation. */
export function ColorPicker({ trackId, color, onChange, disabled }: ColorPickerProps) {
  const currentIndex = TRACK_COLORS.indexOf(color);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;

  const handleClick = () => {
    if (disabled) return;
    const nextIndex = (safeIndex + 1) % TRACK_COLORS.length;
    const nextColor = TRACK_COLORS[nextIndex] ?? TRACK_COLORS[0];
    onChange(nextColor);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClick();
    }
  };

  return (
    <button
      className="track-controls__color"
      style={{ backgroundColor: color }}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      aria-label={`Track color: ${color}. Click to change.`}
      data-testid={`color-picker-${trackId}`}
    />
  );
}

interface TrackNameInputProps {
  trackId: string;
  name: string;
  onChange: (name: string) => void;
  disabled?: boolean;
}

/** Controlled text input for editing a track's display name (max 50 characters). */
export function TrackNameInput({ trackId, name, onChange, disabled }: TrackNameInputProps) {
  return (
    <input
      type="text"
      value={name}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className="track-controls__name-input"
      aria-label="Track name"
      data-testid={`track-name-${trackId}`}
      maxLength={50}
    />
  );
}