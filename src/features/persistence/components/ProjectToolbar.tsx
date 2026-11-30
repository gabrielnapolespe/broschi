/**
 * Workspace toolbar for project naming, dirty/saved indicators, undo/redo buttons,
 * project lifecycle actions (New, Open, Save, Save As, Export WAV), crash-recovery
 * prompt, and Open / Save As modal dialogs.
 */
import { useState } from 'react';

import { Modal } from '../../../components/ui/Modal';
import { useProjectPersistence } from '../hooks/useProjectPersistence';

/**
 * Props for `ProjectToolbar`, wiring editing history controls from the workspace host.
 */
interface ProjectToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

/**
 * Renders the top-level project management bar and its associated Open/Save As modals.
 */
export function ProjectToolbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: ProjectToolbarProps) {
  const {
    projectName,
    isDirty,
    lastSaved,
    savedProjects,
    isSaving,
    isExporting,
    recoverySnapshot,
    error,
    setProjectName,
    newProject,
    openProject,
    saveProject,
    saveProjectAs,
    deleteSavedProject,
    exportWav,
    recoverSnapshot,
    dismissRecovery,
    refreshProjectList,
  } = useProjectPersistence();

  const [isOpenModalVisible, setIsOpenModalVisible] = useState(false);
  const [isSaveAsModalVisible, setIsSaveAsModalVisible] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');

  const handleOpenPicker = () => {
    void refreshProjectList();
    setIsOpenModalVisible(true);
  };

  const handleSaveAsSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!saveAsName.trim()) return;
    await saveProjectAs(saveAsName.trim());
    setIsSaveAsModalVisible(false);
    setSaveAsName('');
  };

  return (
    <div className="project-toolbar" data-testid="project-toolbar">
      <div className="project-toolbar__name-group">
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="project-toolbar__name-input"
          aria-label="Project name"
          maxLength={80}
          data-testid="project-name-input"
        />
        {isDirty && (
          <span
            className="project-toolbar__dirty-dot"
            role="status"
            title="Unsaved changes"
            aria-label="Unsaved changes"
            data-testid="project-dirty-indicator"
          />
        )}
        {lastSaved && !isDirty && (
          <span className="project-toolbar__saved-label">Saved</span>
        )}
      </div>

      <div className="project-toolbar__actions" role="group" aria-label="Project actions">
        <button
          type="button"
          className="project-toolbar__btn"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          data-testid="undo-btn"
        >
          Undo
        </button>
        <button
          type="button"
          className="project-toolbar__btn"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          data-testid="redo-btn"
        >
          Redo
        </button>

        <span className="project-toolbar__divider" aria-hidden="true" />

        <button
          type="button"
          className="project-toolbar__btn"
          onClick={newProject}
          data-testid="new-project-btn"
        >
          New
        </button>
        <button
          type="button"
          className="project-toolbar__btn"
          onClick={handleOpenPicker}
          data-testid="open-project-btn"
        >
          Open
        </button>
        <button
          type="button"
          className="project-toolbar__btn project-toolbar__btn--primary"
          onClick={() => void saveProject()}
          disabled={isSaving}
          data-testid="save-project-btn"
        >
          {isSaving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="project-toolbar__btn"
          onClick={() => {
            setSaveAsName(`${projectName} Copy`);
            setIsSaveAsModalVisible(true);
          }}
          data-testid="save-as-project-btn"
        >
          Save As
        </button>
        <button
          type="button"
          className="project-toolbar__btn"
          onClick={() => void exportWav()}
          disabled={isExporting}
          data-testid="export-wav-btn"
        >
          {isExporting ? 'Exporting…' : 'Export WAV'}
        </button>
      </div>

      {error && (
        <span className="project-toolbar__error" role="alert">
          {error}
        </span>
      )}

      {recoverySnapshot && (
        <div className="project-toolbar__recovery" role="status">
          <span>
            Unsaved session &quot;{recoverySnapshot.project.name}&quot; found.
          </span>
          <button
            type="button"
            className="project-toolbar__btn project-toolbar__btn--primary"
            onClick={() => void recoverSnapshot()}
          >
            Recover
          </button>
          <button
            type="button"
            className="project-toolbar__btn"
            onClick={() => void dismissRecovery()}
          >
            Dismiss
          </button>
        </div>
      )}

      <Modal
        isOpen={isOpenModalVisible}
        onClose={() => setIsOpenModalVisible(false)}
        title="Open Project"
      >
        {savedProjects.length === 0 ? (
          <p className="project-modal__empty">No saved projects yet.</p>
        ) : (
          <ul className="project-modal__list">
            {savedProjects.map((proj) => (
              <li key={proj.id} className="project-modal__item">
                <div className="project-modal__meta">
                  <strong>{proj.name}</strong>
                  <span>
                    {proj.trackCount} tracks · {proj.clipCount} clips ·{' '}
                    {new Date(proj.updatedAt).toLocaleString()}
                  </span>
                </div>
                <div className="project-modal__item-actions">
                  <button
                    type="button"
                    className="project-toolbar__btn project-toolbar__btn--primary"
                    onClick={() => {
                      void openProject(proj.id).then((ok) => {
                        if (ok) setIsOpenModalVisible(false);
                      });
                    }}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="project-toolbar__btn"
                    onClick={() => void deleteSavedProject(proj.id)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <Modal
        isOpen={isSaveAsModalVisible}
        onClose={() => setIsSaveAsModalVisible(false)}
        title="Save Project As"
      >
        <form onSubmit={(e) => void handleSaveAsSubmit(e)} className="project-modal__form">
          <label htmlFor="save-as-name">Project Name</label>
          <input
            id="save-as-name"
            type="text"
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            className="project-toolbar__name-input"
            autoFocus
            required
          />
          <div className="project-modal__item-actions">
            <button type="submit" className="project-toolbar__btn project-toolbar__btn--primary">
              Save Copy
            </button>
            <button
              type="button"
              className="project-toolbar__btn"
              onClick={() => setIsSaveAsModalVisible(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
