/**
 * Primary tuner workspace view coordinating live pitch detection, error and
 * unsaved-draft banners, numeric readout, pitch meter, and microphone control.
 */

import { Button } from '../../../components/ui/Button';
import { PitchMeter } from './PitchMeter';
import { TunerReadout } from './TunerReadout';
import { useTuner } from '../hooks/useTuner';
import { useTunerStore } from '../stores/useTunerStore';
import { DirtyStateBanner } from './DirtyStateBanner';

/**
 * Composes the main tuner panel wired to `useTuner` and `useTunerStore`,
 * presenting microphone status, capture/persistence errors, `TunerReadout`,
 * `PitchMeter`, and the Start/Stop tuning toggle.
 */
export function TunerView() {
  const { note, cents, isListening, error, start, stop } = useTuner();
  const tuningConfigs = useTunerStore((state) => state.tuningConfigs);
  const activeTuningConfigId = useTunerStore(
    (state) => state.activeTuningConfigId,
  );
  const activeStringId = useTunerStore((state) => state.activeStringId);
  const persistenceError = useTunerStore(
    (state) => state.persistenceError,
  );

  const targetString = tuningConfigs
    .find((config) => config.id === activeTuningConfigId)
    ?.strings.find((stringConfig) => stringConfig.id === activeStringId);

  const detectedNote = note
    ? {
        noteName: note.noteName,
        octave: note.octave,
        frequency: note.frequency,
        centsDeviation: note.centsDeviation,
      }
    : null;

  return (
    <section aria-labelledby="tuner-heading" className="tuner-view">
      <header>
        <h2 id="tuner-heading">Tuner</h2>
        <p role="status">
          {isListening ? 'Listening for a note' : 'Microphone is off'}
        </p>
      </header>

      <DirtyStateBanner />

      {error ? (
        <p role="alert" style={{ color: 'var(--far)' }}>
          {error}
        </p>
      ) : null}

      {persistenceError ? (
        <p role="alert" style={{ color: 'var(--far)' }}>
          {persistenceError}
        </p>
      ) : null}

      <TunerReadout
        detectedNote={detectedNote}
        targetString={targetString ?? null}
        cents={cents}
        isListening={isListening}
      />

      <PitchMeter
        cents={cents}
        disabled={!isListening}
        data-testid="pitch-meter"
      />

      <Button
        onClick={() => {
          if (isListening) {
            stop();
            return;
          }

          void start();
        }}
        size="lg"
        variant={isListening ? 'secondary' : 'primary'}
      >
        {isListening ? 'Stop tuning' : 'Start tuning'}
      </Button>
    </section>
  );
}