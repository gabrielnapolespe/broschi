/**
 * Interactive transport readout displaying current playhead position and total duration
 * in either `MM:SS.mmm` wall-clock time or `Bars:Beats` musical notation.
 */
import {
  formatBarsBeats,
  formatTime,
  type TimeFormat,
} from '../../timeline/types';

interface TimeDisplayProps {
  /** Current playhead position in seconds. */
  currentTime: number;
  /** Total project duration in seconds. */
  duration: number;
  timeFormat: TimeFormat;
  /** Project tempo in beats per minute (used when `timeFormat === 'bars'`). */
  bpm: number;
  /** Numerator of the active time signature (used when `timeFormat === 'bars'`). */
  beatsPerBar: number;
  onToggleFormat: () => void;
}

/** Clickable readout button that switches between wall-clock time and bars:beats formatting. */
export function TimeDisplay({
  currentTime,
  duration,
  timeFormat,
  bpm,
  beatsPerBar,
  onToggleFormat,
}: TimeDisplayProps) {
  const formattedCurrent =
    timeFormat === 'bars'
      ? formatBarsBeats(currentTime, bpm, beatsPerBar)
      : formatTime(currentTime);
  const formattedDuration =
    timeFormat === 'bars'
      ? formatBarsBeats(duration, bpm, beatsPerBar)
      : formatTime(duration);

  return (
    <button
      type="button"
      className="time-display"
      onClick={onToggleFormat}
      title="Click to switch between MM:SS.mmm and Bars:Beats"
      data-testid="time-display"
    >
      <span className="time-display__current">{formattedCurrent}</span>
      <span className="time-display__separator" aria-hidden="true">
        /
      </span>
      <span className="time-display__total">{formattedDuration}</span>
    </button>
  );
}
