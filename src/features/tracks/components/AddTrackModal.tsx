/**
 * Modal dialog for creating a new audio track with a validated unique name
 * and a required tuning configuration selected from default or custom presets.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';

import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { BASE_INSTRUMENTS } from '../../tuner/constants/instruments';
import { useTunerStore } from '../../tuner/stores/useTunerStore';
import type { TuningConfig, TuningType } from '../../tuner/types';
import { useTrackStore } from '../stores/useTrackStore';
import { generateNextTrackName, validateTrackName } from '../types';

/** Props for {@link AddTrackModal}. */
export interface AddTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Optional callback invoked with the newly created track ID after submission. */
  onTrackAdded?: (trackId: string) => void;
}

const TUNING_REQUIRED_ERROR = 'Please select a tuning configuration';
const NO_CONFIGS_ERROR = 'No tuning configurations available. Create one in the tuner first.';

function configsOfType(configs: TuningConfig[], type: TuningType): TuningConfig[] {
  return configs.filter((config) => config.type === type);
}

/**
 * Renders the "Add Track" modal form, previewing the selected tuning's strings
 * and enforcing name uniqueness and tuning selection before adding to the store.
 */
export function AddTrackModal({
  isOpen,
  onClose,
  onTrackAdded,
}: AddTrackModalProps) {
  const tracks = useTrackStore((state) => state.tracks);
  const addTrack = useTrackStore((state) => state.addTrack);
  const tuningConfigs = useTunerStore((state) => state.tuningConfigs);
  const instruments = useTunerStore((state) => state.instruments);

  const [trackName, setTrackName] = useState('');
  const [selectedTuningConfigId, setSelectedTuningConfigId] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [tuningTouched, setTuningTouched] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const tuningSelectRef = useRef<HTMLSelectElement>(null);
  const wasOpenRef = useRef(false);

  const tuningSelectId = useId();
  const tuningErrorId = `${tuningSelectId}-error`;
  const tuningHintId = `${tuningSelectId}-hint`;

  // Reset fields and focus only on the closed -> open edge so store updates don't wipe user input.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      setTrackName(generateNextTrackName(useTrackStore.getState().tracks));
      setSelectedTuningConfigId('');
      setNameTouched(false);
      setTuningTouched(false);
      setHasAttemptedSubmit(false);
      setSubmitError(null);

      if (tuningSelectRef.current && !tuningSelectRef.current.disabled) {
        tuningSelectRef.current.focus();
      } else {
        nameInputRef.current?.focus();
      }
    }

    if (!isOpen) {
      wasOpenRef.current = false;
    }
  }, [isOpen]);

  // Merge built-in instruments with store instruments so custom instrument names resolve in option labels.
  const instrumentNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const instrument of BASE_INSTRUMENTS) {
      map.set(instrument.id, instrument.name);
    }
    for (const instrument of instruments) {
      map.set(instrument.id, instrument.name);
    }
    return map;
  }, [instruments]);

  const formatOptionLabel = (config: TuningConfig): string => {
    const instrumentName = instrumentNames.get(config.instrumentId) ?? config.instrumentId;
    return `${config.name} (${instrumentName})`;
  };

  const defaultConfigs = useMemo(
    () => configsOfType(tuningConfigs, 'default'),
    [tuningConfigs],
  );
  const customConfigs = useMemo(
    () => configsOfType(tuningConfigs, 'custom'),
    [tuningConfigs],
  );
  const hasConfigs = tuningConfigs.length > 0;

  const selectedConfig = useMemo(
    () => tuningConfigs.find((config) => config.id === selectedTuningConfigId) ?? null,
    [tuningConfigs, selectedTuningConfigId],
  );

  const selectedStringsPreview = useMemo(() => {
    if (!selectedConfig) {
      return null;
    }
    return [...selectedConfig.strings]
      .sort((left, right) => left.order - right.order)
      .map((s) => s.customNoteName || s.label)
      .join(' · ');
  }, [selectedConfig]);

  const rawNameError = validateTrackName(trackName, tracks);
  const nameError =
    hasAttemptedSubmit || nameTouched ? (rawNameError ?? undefined) : undefined;

  const rawTuningError = !hasConfigs
    ? NO_CONFIGS_ERROR
    : selectedConfig === null
      ? TUNING_REQUIRED_ERROR
      : null;
  const tuningError =
    !hasConfigs || hasAttemptedSubmit || tuningTouched ? rawTuningError : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasAttemptedSubmit(true);
    setSubmitError(null);

    if (rawNameError) {
      nameInputRef.current?.focus();
      return;
    }

    if (rawTuningError || !selectedConfig) {
      tuningSelectRef.current?.focus();
      return;
    }

    try {
      const trackId = addTrack({
        name: trackName.trim(),
        tuningConfigId: selectedConfig.id,
      });
      onTrackAdded?.(trackId);
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to add track.',
      );
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Track" size="sm">
      <form
        className="add-track-modal__form"
        onSubmit={handleSubmit}
        noValidate
        data-testid="add-track-form"
      >
        <Input
          ref={nameInputRef}
          label="Track Name"
          name="trackName"
          value={trackName}
          onChange={(event) => {
            setTrackName(event.target.value);
            setNameTouched(true);
            setSubmitError(null);
          }}
          maxLength={50}
          required
          error={nameError}
          data-testid="add-track-name-input"
        />

        <div className="add-track-modal__field">
          <label htmlFor={tuningSelectId} className="add-track-modal__label">
            Tuning Configuration
            <span aria-hidden="true"> *</span>
          </label>
          <select
            ref={tuningSelectRef}
            id={tuningSelectId}
            name="tuningConfigId"
            value={selectedConfig?.id ?? ''}
            onChange={(event) => {
              setSelectedTuningConfigId(event.target.value);
              setTuningTouched(true);
              setSubmitError(null);
            }}
            onBlur={() => setTuningTouched(true)}
            disabled={!hasConfigs}
            required
            aria-invalid={tuningError ? true : undefined}
            aria-describedby={
              [
                tuningError ? tuningErrorId : undefined,
                selectedStringsPreview ? tuningHintId : undefined,
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
            className={`add-track-modal__select ${tuningError ? 'add-track-modal__select--error' : ''}`}
            data-testid="add-track-tuning-select"
          >
            {hasConfigs ? (
              <>
                <option value="">Select a tuning configuration…</option>
                {defaultConfigs.length > 0 ? (
                  <optgroup label="Default">
                    {defaultConfigs.map((config) => (
                      <option key={config.id} value={config.id}>
                        {formatOptionLabel(config)}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                {customConfigs.length > 0 ? (
                  <optgroup label="Custom">
                    {customConfigs.map((config) => (
                      <option key={config.id} value={config.id}>
                        {formatOptionLabel(config)}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </>
            ) : (
              <option value="">No tuning configurations available</option>
            )}
          </select>

          {selectedStringsPreview ? (
            <p
              id={tuningHintId}
              className="add-track-modal__preview"
              data-testid="add-track-tuning-preview"
            >
              {selectedStringsPreview}
            </p>
          ) : null}

          {tuningError ? (
            <p
              id={tuningErrorId}
              role="alert"
              className="add-track-modal__error"
              data-testid="add-track-tuning-error"
            >
              {tuningError}
            </p>
          ) : null}
        </div>

        {submitError ? (
          <p role="alert" className="add-track-modal__error">
            {submitError}
          </p>
        ) : null}

        <div className="add-track-modal__actions">
          <Button variant="ghost" onClick={onClose} data-testid="add-track-cancel-btn">
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!hasConfigs}
            data-testid="add-track-confirm-btn"
          >
            Add Track
          </Button>
        </div>
      </form>
    </Modal>
  );
}
