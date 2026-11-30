/**
 * Contextual summary bar showing the currently selected string's note name and
 * target frequency alongside a quick action to edit the active tuning.
 */

import { Button } from '../../../components/ui/Button';
import { useTunerStore } from '../stores/useTunerStore';
import { useTuningConfig } from '../hooks/useTuningConfig';
import { frequencyToNoteName } from '../services/noteIdentification';

/**
 * Displays the active string's target pitch details inside a polite status
 * region and opens a configuration draft when "Edit tuning" is clicked.
 * Returns `null` when no string is selected.
 */
export function StringContextBar() {
  const tuningConfigs = useTunerStore((state) => state.tuningConfigs);
  const activeTuningConfigId = useTunerStore(
    (state) => state.activeTuningConfigId,
  );
  const activeStringId = useTunerStore((state) => state.activeStringId);
  const { createDraft } = useTuningConfig();

  const activeConfig = tuningConfigs.find(
    (config) => config.id === activeTuningConfigId,
  );
  const activeString = activeConfig?.strings.find(
    (stringConfig) => stringConfig.id === activeStringId,
  );

  if (!activeString) {
    return null;
  }

  const noteName =
    activeString.customNoteName ??
    frequencyToNoteName(activeString.targetFrequency);
  const frequencyHz = activeString.targetFrequency.toFixed(2);

  return (
    <div
      style={{
        alignItems: 'center',
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        gap: 'var(--space-4)',
        justifyContent: 'space-between',
        padding: 'var(--space-3) var(--space-4)',
      }}
    >
      <div
        aria-live="polite"
        role="status"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-1)',
        }}
      >
        <span style={{ fontSize: '1.125rem', fontWeight: 600 }}>
          {noteName}
        </span>
        <span
          aria-label="Selected target"
          style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}
        >
          {frequencyHz} Hz
        </span>
      </div>

      <Button
        onClick={() => createDraft(activeTuningConfigId)}
        size="sm"
        style={{ flexShrink: 0 }}
        variant="secondary"
      >
        Edit tuning
      </Button>
    </div>
  );
}
