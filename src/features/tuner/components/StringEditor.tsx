/**
 * Fieldset form row for editing a single string entry (label, target frequency
 * in Hz, optional custom note name, ordering, and removal) inside
 * `TuningConfigEditor`.
 */

import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import type { TuningStringDraft } from '../types';
import { useTuningConfig } from '../hooks/useTuningConfig';

/** Props for {@link StringEditor}. */
interface StringEditorProps {
  /** Draft state for this string row, with frequency stored as an editable string. */
  stringDraft: TuningStringDraft;
  /** Zero-based position of this string in the ordered list. */
  index: number;
  /** Total number of active (non-deleted) strings, used to disable move-down on the last row. */
  totalStrings: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

/**
 * Renders editable inputs and reorder/remove controls for one tuning string draft.
 */
export function StringEditor({
  stringDraft,
  index,
  totalStrings,
  onMoveUp,
  onMoveDown,
  onRemove,
}: StringEditorProps) {
  const { updateStringDraft, validateDraft } = useTuningConfig();

  const handleLabelChange = (value: string) => {
    updateStringDraft(stringDraft.id, 'label', value);
  };

  const handleFrequencyChange = (value: string) => {
    updateStringDraft(stringDraft.id, 'targetFrequency', value);
    validateDraft();
  };

  const handleCustomNoteNameChange = (value: string) => {
    updateStringDraft(stringDraft.id, 'customNoteName', value);
  };

  // Validate against audible positive frequencies (0 < Hz < 20000) when non-empty
  const frequency = parseFloat(stringDraft.targetFrequency);
  const hasFrequencyError =
    stringDraft.targetFrequency !== '' &&
    (!Number.isFinite(frequency) || frequency <= 0 || frequency >= 20000);

  return (
    <fieldset
      style={{
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.5rem',
        padding: '1rem',
        marginBottom: '0.75rem',
        backgroundColor: 'var(--bg-subtle)',
      }}
    >
      <legend style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
        String {index + 1}
      </legend>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}>
        <Input
          label="Label"
          value={stringDraft.label}
          onChange={(e) => handleLabelChange(e.target.value)}
          required
          style={{ flex: '1 1 200px', minWidth: '200px' }}
        />

        <Input
          label="Frequency (Hz)"
          type="number"
          step="0.01"
          value={stringDraft.targetFrequency}
          onChange={(e) => handleFrequencyChange(e.target.value)}
          required
          error={hasFrequencyError ? 'Frequency must be a positive number less than 20000' : undefined}
          style={{ flex: '1 1 150px', minWidth: '150px' }}
        />

        <Input
          label="Custom Note Name (optional)"
          value={stringDraft.customNoteName ?? ''}
          onChange={(e) => handleCustomNoteNameChange(e.target.value)}
          style={{ flex: '1 1 150px', minWidth: '150px' }}
        />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.25rem',
            marginTop: 'auto',
          }}
        >
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <Button
              variant="ghost"
              size="sm"
              onClick={onMoveUp}
              disabled={index === 0}
              aria-label="Move string up"
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onMoveDown}
              disabled={index === totalStrings - 1}
              aria-label="Move string down"
            >
              ↓
            </Button>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={onRemove}
            aria-label={`Remove string ${index + 1}`}
          >
            Remove
          </Button>
        </div>
      </div>
    </fieldset>
  );
}