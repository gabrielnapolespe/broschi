/**
 * Side-panel tuner view stacking the active configuration header, interactive
 * `InstrumentView`, `StringContextBar`, live detected pitch readout, `PitchMeter`,
 * and microphone listening toggle.
 */
import { Button } from '../../../components/ui/Button';
import { useTheme } from '../../../context/ThemeContext';
import { DirtyStateBanner } from '../../tuner/components/DirtyStateBanner';
import { InstrumentView } from '../../tuner/components/InstrumentView';
import { PitchMeter } from '../../tuner/components/PitchMeter';
import { StringContextBar } from '../../tuner/components/StringContextBar';
import { BASE_INSTRUMENTS } from '../../tuner/constants/instruments';
import { useTuner } from '../../tuner/hooks/useTuner';
import { useTunerStore } from '../../tuner/stores/useTunerStore';

/** Props for {@link TuningPanel}. */
export interface TuningPanelProps {
  /** Optional handler to hide the tuning panel; when omitted, the close button is not rendered. */
  onClose?: () => void;
}

/**
 * Renders the live instrument tuner panel, combining theme switching, string selection,
 * microphone pitch detection controls, and real-time cents deviation feedback.
 */
export function TuningPanel({ onClose }: TuningPanelProps = {}) {
  const { note, cents, isListening, error, start, stop } = useTuner();
  const { theme, toggleTheme } = useTheme();
  const persistenceError = useTunerStore((state) => state.persistenceError);
  const activeConfig = useTunerStore((state) =>
    state.activeTuningConfigId
      ? state.tuningConfigs.find((config) => config.id === state.activeTuningConfigId) ?? null
      : null,
  );
  const activeInstrumentName = useTunerStore((state) => {
    if (!activeConfig) {
      return null;
    }
    const instrument =
      state.instruments.find((candidate) => candidate.id === activeConfig.instrumentId) ??
      BASE_INSTRUMENTS.find((candidate) => candidate.id === activeConfig.instrumentId);
    return instrument?.name ?? activeConfig.instrumentId;
  });

  const activeConfigLabel = activeConfig
    ? `${activeConfig.name} (${activeInstrumentName ?? activeConfig.instrumentId})`
    : null;

  const detectedLabel = note
    ? `${note.noteName}${note.octave} (${note.frequency.toFixed(1)} Hz)`
    : isListening
      ? 'Listening…'
      : 'Mic off';

  return (
    <section
      className="tuning-panel"
      data-testid="tuning-panel"
      aria-label="Tuning workspace"
    >
      <div className="tuning-panel__header">
        <div className="tuning-panel__title-row">
          <h1 className="tuning-panel__title">Tuner</h1>
          <div className="tuning-panel__actions">
            <button
              type="button"
              className="tuning-panel__theme-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              data-testid="theme-toggle-btn"
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            {onClose ? (
              <button
                type="button"
                className="tuning-panel__close-btn"
                onClick={onClose}
                aria-label="Close tuner"
                title="Close tuner"
                data-testid="close-tuner-btn"
              >
                ×
              </button>
            ) : null}
          </div>
        </div>
        {activeConfigLabel ? (
          <p
            className="tuning-panel__config-name"
            data-testid="tuning-panel-config-name"
          >
            {activeConfigLabel}
          </p>
        ) : null}
        <DirtyStateBanner />
      </div>

      <div className="tuning-panel__body">
        <div
          className="tuning-panel__instrument"
          data-testid="tuning-panel-instrument"
        >
          <InstrumentView />
        </div>

        <div
          className="tuning-panel__string-context"
          data-testid="tuning-panel-string-context"
        >
          <StringContextBar />
        </div>

        <div
          className="tuning-panel__indicator"
          data-testid="tuning-panel-indicator"
        >
          <div
            className="tuning-panel__detected"
            role="status"
            aria-live="polite"
            data-testid="tuner-detected-readout"
          >
            <span className="tuning-panel__detected-note">{detectedLabel}</span>
            {note !== null && isListening && (
              <span className="tuning-panel__detected-cents">
                {cents >= 0 ? `+${Math.round(cents)}` : `${Math.round(cents)}`}¢
              </span>
            )}
          </div>

          {/* Pass NaN when no note is detected so PitchMeter enters its no-signal state rather than 0¢. */}
          <PitchMeter
            cents={note !== null ? cents : Number.NaN}
            disabled={!isListening}
            data-testid="pitch-meter"
          />

          {error ? (
            <p role="alert" className="tuning-panel__error">
              {error}
            </p>
          ) : null}

          {persistenceError ? (
            <p role="alert" className="tuning-panel__error">
              {persistenceError}
            </p>
          ) : null}

          <Button
            onClick={() => {
              if (isListening) {
                stop();
                return;
              }
              void start();
            }}
            size="md"
            variant={isListening ? 'secondary' : 'primary'}
            data-testid="tuner-listen-btn"
          >
            {isListening ? 'Stop tuning' : 'Start tuning'}
          </Button>
        </div>
      </div>
    </section>
  );
}
