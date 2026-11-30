/**
 * Modal editor for creating and modifying tuning configurations, managing
 * configuration metadata, instrument selection, ordered string lists,
 * validation feedback, and draft save/discard actions.
 */

import { useEffect, useRef } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { StringEditor } from './StringEditor';
import { useTunerStore } from '../stores/useTunerStore';
import { useTuningConfig } from '../hooks/useTuningConfig';

/** Props for {@link TuningConfigEditor}. */
interface TuningConfigEditorProps {
  /** Controls visibility of the underlying modal dialog. */
  isOpen: boolean;
  /** Callback invoked when the modal finishes closing or discards its draft. */
  onClose: () => void;
}

/**
 * Dialog form bound to the active tuning draft from `useTuningConfig`.
 *
 * Supports keyboard shortcuts (`Ctrl/Cmd+Enter` to save, `Escape` to cancel),
 * enforces protection of default presets (save-as-new only), and returns
 * `null` when no draft is active.
 */
export function TuningConfigEditor({ isOpen, onClose }: TuningConfigEditorProps) {
  const {
    draft,
    updateDraft,
    addStringDraft,
    removeStringDraft,
    reorderStringDraft,
    validateDraft,
    saveDraft,
    discardDraft,
    getValidationErrors,
  } = useTuningConfig();

  const instruments = useTunerStore((state) => state.instruments);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const hasOpenedRef = useRef(false);

  // Focus first input when modal opens
  useEffect(() => {
    if (isOpen && !hasOpenedRef.current) {
      hasOpenedRef.current = true;
      if (firstInputRef.current) {
        firstInputRef.current.focus();
      }
    }
    if (!isOpen) {
      hasOpenedRef.current = false;
    }
  }, [isOpen]);

  // Discard draft when modal closes via backdrop/Escape
  useEffect(() => {
    if (!isOpen && draft) {
      discardDraft();
      onClose();
    }
  }, [isOpen, draft, discardDraft, onClose]);

  if (!draft) {
    return null;
  }

  const validationErrors = getValidationErrors();
  const canSave = validationErrors.length === 0;

  const handleSave = () => {
    validateDraft();
    if (getValidationErrors().length === 0) {
      saveDraft({ asNew: true });
      // onClose is called via the effect when draft becomes null
    }
  };

  const handleCancel = () => {
    discardDraft();
    // onClose is called via the effect when draft becomes null
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      handleSave();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancel();
    }
  };

  // Exclude soft-deleted strings while keeping them in draft state until save
  const stringDrafts = draft.strings.filter((s) => !s.isDeleted);

  const handleMoveUp = (index: number) => {
    if (index > 0) {
      reorderStringDraft(index, index - 1);
    }
  };

  const handleMoveDown = (index: number) => {
    if (index < stringDrafts.length - 1) {
      reorderStringDraft(index, index + 1);
    }
  };

  const handleRemove = (stringId: string) => {
    removeStringDraft(stringId);
  };

  const handleAddString = () => {
    addStringDraft();
  };

  const handleInstrumentChange = (instrumentId: string) => {
    updateDraft('instrumentId', instrumentId);
  };

  const handleNameChange = (value: string) => {
    updateDraft('name', value);
  };

  // Protected defaults can only be cloned as new; existing custom configs can also be overwritten
  const isDefaultBase = draft.type === 'default' && draft.baseConfigId !== null;
  const isEditingCustom = draft.type === 'custom' && draft.baseConfigId !== null;

  const handleSaveAsNew = () => {
    validateDraft();
    if (getValidationErrors().length === 0) {
      saveDraft({ asNew: true });
    }
  };

  const handleSaveOverwrite = () => {
    validateDraft();
    if (getValidationErrors().length === 0) {
      saveDraft({ overwrite: true });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCancel}
      title={
        isDefaultBase
          ? `Save as new from "${draft.name}"`
          : isEditingCustom
            ? `Edit "${draft.name}"`
            : 'New Configuration'
      }
      size="lg"
    >
      <form onKeyDown={handleKeyDown} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Input
            ref={firstInputRef}
            label="Configuration Name"
            value={draft.name}
            onChange={(e) => handleNameChange(e.target.value)}
            required
            name="name"
            error={validationErrors.some((e) => e.includes('name') || e.includes('Name')) ? validationErrors.find((e) => e.includes('name') || e.includes('Name')) : undefined}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ fontWeight: 500 }}>Instrument</label>
            <select
              value={draft.instrumentId}
              onChange={(e) => handleInstrumentChange(e.target.value)}
              style={{
                border: '1px solid var(--border)',
                borderRadius: '0.375rem',
                padding: '0.5rem',
                fontSize: '1rem',
                width: '100%',
                maxWidth: '300px',
              }}
            >
              {instruments.map((instrument) => (
                <option key={instrument.id} value={instrument.id}>
                  {instrument.name} ({instrument.defaultStringCount} strings)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Strings</h3>
            <Button variant="secondary" size="sm" onClick={handleAddString}>
              + Add String
            </Button>
          </div>

          {stringDrafts.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', padding: '2rem' }}>
              No strings added yet. Click &ldquo;Add String&rdquo; to start.
            </p>
          ) : (
            stringDrafts.map((stringDraft, index) => (
              <StringEditor
                key={stringDraft.id}
                stringDraft={stringDraft}
                index={index}
                totalStrings={stringDrafts.length}
                onMoveUp={() => handleMoveUp(index)}
                onMoveDown={() => handleMoveDown(index)}
                onRemove={() => handleRemove(stringDraft.id)}
              />
            ))
          )}
        </div>

        {validationErrors.length > 0 && (
          <div
            style={{
              padding: '0.75rem',
              backgroundColor: 'var(--bg-danger)',
              border: '1px solid var(--border-danger)',
              borderRadius: '0.375rem',
              color: 'var(--far)',
            }}
            role="alert"
          >
            <strong>Validation errors:</strong>
            <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem' }}>
              {validationErrors.map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
          <Button variant="ghost" onClick={handleCancel}>
            Cancel
          </Button>
          {isEditingCustom && (
            <Button variant="primary" onClick={handleSaveOverwrite} disabled={!canSave}>
              Save changes
            </Button>
          )}
          <Button variant="primary" onClick={handleSaveAsNew} disabled={!canSave}>
            {isDefaultBase ? 'Save as new' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}