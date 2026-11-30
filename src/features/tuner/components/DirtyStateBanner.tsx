/**
 * Alert banner displayed when the active tuning configuration draft has
 * unsaved modifications, exposing save/discard actions and validation errors.
 */

import { Button } from '../../../components/ui/Button';
import { useTuningConfig } from '../hooks/useTuningConfig';

/**
 * Renders a polite alert bar summarizing unsaved draft changes.
 *
 * Available save actions adapt to the draft origin: protected default configs
 * can only be saved as new, existing custom configs support overwriting or
 * cloning, and brand-new drafts save directly as new.
 */
export function DirtyStateBanner() {
  const {
    isDirty,
    draft,
    discardDraft,
    saveDraft,
    getValidationErrors,
  } = useTuningConfig();

  if (!isDirty || !draft) {
    return null;
  }

  const configName = draft.name || 'New Configuration';
  const validationErrors = getValidationErrors();
  const canSave = validationErrors.length === 0;
  const isDefaultConfig = draft.type === 'default';

  return (
    <div
      role="alert"
      aria-live="polite"
      style={{
        backgroundColor: 'var(--bg-warning)',
        border: '1px solid var(--border-warning)',
        borderRadius: '0.5rem',
        padding: '0.75rem 1rem',
        marginBottom: '1rem',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <span style={{ flex: 1, minWidth: 200 }}>
        You have unsaved changes in <strong>{configName}</strong>
      </span>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {/* Protected default configurations cannot be overwritten in place */}
        {draft.baseConfigId !== null && isDefaultConfig && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => saveDraft({ asNew: true })}
            disabled={!canSave}
          >
            Save as new
          </Button>
        )}

        {/* Existing custom configurations support both overwriting and cloning */}
        {draft.baseConfigId !== null && !isDefaultConfig && (
          <>
            <Button
              variant="primary"
              size="sm"
              onClick={() => saveDraft({ overwrite: true })}
              disabled={!canSave}
            >
              Save changes
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => saveDraft({ asNew: true })}
              disabled={!canSave}
            >
              Save as new
            </Button>
          </>
        )}

        {/* Unpersisted new drafts only offer a single Save action */}
        {draft.baseConfigId === null && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => saveDraft({ asNew: true })}
            disabled={!canSave}
          >
            Save
          </Button>
        )}

        <Button variant="ghost" size="sm" onClick={discardDraft}>
          Discard
        </Button>
      </div>

      {validationErrors.length > 0 && (
        <div
          style={{
            width: '100%',
            color: 'var(--far)',
            fontSize: '0.875rem',
            marginTop: '0.5rem',
          }}
          role="alert"
        >
          <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
            {validationErrors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}