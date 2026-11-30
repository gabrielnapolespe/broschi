/**
 * Numeric and textual readout panel displaying the detected note, frequency in
 * Hz, signed cents deviation, microphone listening status, and selected target.
 */

import { IN_TUNE_CENTS_THRESHOLD } from '../tunerConstants';
import type { StringConfig } from '../types';

export interface TunerReadoutProps {
  /** Detected pitch information, or null when no signal is available. */
  detectedNote: {
    noteName: string;
    octave: number;
    frequency: number;
    centsDeviation: number;
  } | null;
  /** The currently selected target string configuration. */
  targetString: StringConfig | null;
  /** Signed deviation from the target pitch, in cents. NaN when no reading. */
  cents: number;
  /** Whether the tuner is currently listening for input. */
  isListening: boolean;
}

/**
 * Readout panel showing the detected pitch, target pitch, and their deviation.
 *
 * All numeric values use tabular numerals (via `font-variant-numeric: tabular-nums`
 * on the body) so they do not shift horizontally as digits change.
 */
export function TunerReadout({
  detectedNote,
  targetString,
  cents,
  isListening,
}: TunerReadoutProps) {
  const hasReading = detectedNote !== null && Number.isFinite(cents);
  const inTune = hasReading && Math.abs(cents) <= IN_TUNE_CENTS_THRESHOLD;

  const targetNoteName = targetString
    ? targetString.customNoteName ??
      (targetString.targetFrequency
        ? `${targetString.targetFrequency}`
        : '')
    : null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-2)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 'var(--space-1)',
        }}
      >
        {hasReading ? (
          <>
            <p
              aria-label="Detected note"
              style={{
                fontSize: 'var(--space-6)',
                fontWeight: 700,
                margin: 0,
                color: inTune ? 'var(--in-tune)' : 'var(--text-primary)',
              }}
            >
              {detectedNote.noteName}{detectedNote.octave}
            </p>
            <p
              aria-label="Detected frequency"
              style={{
                fontSize: 'var(--space-3)',
                margin: 0,
                color: 'var(--text-muted)',
              }}
            >
              {detectedNote.frequency.toFixed(2)} Hz
            </p>
            <p
              aria-label="Cents deviation"
              style={{
                fontSize: 'var(--space-4)',
                fontWeight: 600,
                margin: 0,
                color: inTune ? 'var(--in-tune)' : 'var(--text-primary)',
              }}
            >
              {cents > 0 ? '+' : ''}{cents.toFixed(1)} cents
            </p>
          </>
        ) : isListening ? (
          <p
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--space-5)',
              fontWeight: 500,
              margin: 0,
            }}
          >
            Waiting for signal…
          </p>
        ) : (
          <p
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--space-5)',
              fontWeight: 500,
              margin: 0,
            }}
          >
            Microphone is off
          </p>
        )}
      </div>

      {targetString ? (
        <div
          aria-label="Selected target"
          style={{
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--space-1)',
            paddingTop: 'var(--space-2)',
            borderTop: '1px solid var(--border-subtle)',
            width: '100%',
          }}
        >
          <p style={{ fontWeight: 600, margin: 0 }}>
            {targetString.customNoteName ?? targetNoteName}
          </p>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            {targetString.targetFrequency.toFixed(2)} Hz
          </p>
        </div>
      ) : (
        <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          No target selected
        </p>
      )}
    </div>
  );
}