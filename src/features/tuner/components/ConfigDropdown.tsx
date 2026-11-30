/**
 * Tuning configuration selector grouped into default and custom presets,
 * paired with actions to create a new configuration or edit the active one.
 */

import type { ChangeEvent } from 'react';

import { Button } from '../../../components/ui/Button';
import { BASE_INSTRUMENTS } from '../constants/instruments';
import { useTunerStore } from '../stores/useTunerStore';
import { useTuningConfig } from '../hooks/useTuningConfig';
import type { TuningConfig, TuningType } from '../types';

const SELECT_LABEL = 'Tuning configuration';
const SELECT_ID = 'tuning-configuration';
const EMPTY_EDIT_LABEL = 'Edit configuration';

/**
 * Resolves a human-readable instrument name from `BASE_INSTRUMENTS`,
 * falling back to the raw `instrumentId` for unknown or custom instruments.
 */
function findInstrumentName(instrumentId: string): string {
  const instrument = BASE_INSTRUMENTS.find(
    (candidate) => candidate.id === instrumentId,
  );

  return instrument?.name ?? instrumentId;
}

/** Formats a `<option>` label as `"{config.name} ({instrumentName})"`. */
function formatOptionLabel(config: TuningConfig): string {
  return `${config.name} (${findInstrumentName(config.instrumentId)})`;
}

/** Filters tuning configurations matching the requested preset category. */
function configsOfType(
  configs: TuningConfig[],
  type: TuningType,
): TuningConfig[] {
  return configs.filter((config) => config.type === type);
}

/**
 * Dropdown control for switching the active tuning preset and launching
 * configuration creation or editing drafts.
 */
export function ConfigDropdown() {
  const tuningConfigs = useTunerStore((state) => state.tuningConfigs);
  const activeTuningConfigId = useTunerStore(
    (state) => state.activeTuningConfigId,
  );
  const setActiveTuningConfig = useTunerStore(
    (state) => state.setActiveTuningConfig,
  );
  const { createDraft } = useTuningConfig();

  const activeConfig = tuningConfigs.find(
    (config) => config.id === activeTuningConfigId,
  );
  const defaultConfigs = configsOfType(tuningConfigs, 'default');
  const customConfigs = configsOfType(tuningConfigs, 'custom');
  const hasConfigs = tuningConfigs.length > 0;
  const editLabel = activeConfig
    ? `Edit ${activeConfig.name}`
    : EMPTY_EDIT_LABEL;

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setActiveTuningConfig(event.target.value);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
      }}
    >
      <label
        htmlFor={SELECT_ID}
        style={{
          fontSize: '0.875rem',
          fontWeight: 600,
          textTransform: 'uppercase',
        }}
      >
        {SELECT_LABEL}
      </label>

      <select
        id={SELECT_ID}
        onChange={handleChange}
        disabled={!hasConfigs}
        value={activeConfig?.id ?? ''}
        style={{
          backgroundColor: 'var(--bg-primary)',
          border: '1px solid var(--meter-center)',
          borderRadius: '0.375rem',
          color: 'var(--text-primary)',
          fontSize: '1rem',
          padding: '0.5rem 0.75rem',
          width: '100%',
        }}
      >
        {hasConfigs ? (
          <>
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
          <option value="">No configurations available</option>
        )}
      </select>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <Button
          onClick={() => createDraft(null)}
          size="sm"
          variant="secondary"
        >
          + New Configuration
        </Button>
        <Button
          disabled={!activeConfig}
          onClick={() => {
            if (activeConfig) {
              createDraft(activeConfig.id);
            }
          }}
          size="sm"
          variant="ghost"
        >
          {editLabel}
        </Button>
      </div>
    </div>
  );
}