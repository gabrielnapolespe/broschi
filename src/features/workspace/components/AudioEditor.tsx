/**
 * Multitrack audio editor panel combining project/undo controls, track creation and
 * audio file import actions, the draggable `TrackList`, the interactive `Timeline`,
 * and global editor keyboard shortcuts.
 */
import { useCallback, useMemo, useRef, useState } from 'react';

import { useEditing, useKeyboardShortcuts } from '../../editing';
import { ProjectToolbar } from '../../persistence';
import { useRecordingStore } from '../../recording';
import { Timeline, useClipActions, useTimelineStore } from '../../timeline';
import { AddTrackModal, TrackList } from '../../tracks';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { useTransport } from '../../transport';
import { LoadingSpinner } from '../../ui';

/**
 * Renders the main multitrack editing workspace, wiring transport playback, clip editing
 * history, live recording state, file imports, and the `AddTrackModal`.
 */
export function AudioEditor() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAddTrackModalOpen, setIsAddTrackModalOpen] = useState(false);

  const tracks = useTrackStore((state) => state.tracks);

  const importProgress = useTimelineStore((state) => state.importProgress);
  const importError = useTimelineStore((state) => state.importError);
  const toggleSnap = useTimelineStore((state) => state.toggleSnap);

  const recordingStatus = useRecordingStore((state) => state.status);
  const recordingTrackId = useRecordingStore((state) => state.activeTrackId);
  const recordingStartTime = useRecordingStore((state) => state.startTime);
  const recordingElapsed = useRecordingStore((state) => state.elapsedSeconds);

  const { importAudioFiles } = useClipActions();
  const {
    togglePlayPause,
    stop,
    seek,
    toggleLoop,
    subscribeToTime,
    currentTime,
  } = useTransport();

  const {
    canUndo,
    canRedo,
    undo,
    redo,
    recordMoveClip,
    recordTrimClip,
    splitClipAtPlayhead,
    duplicateClipWithHistory,
    deleteClipWithHistory,
    copySelectedClips,
    pasteClipboardClips,
  } = useEditing();

  const handleAddTrack = useCallback(() => {
    setIsAddTrackModalOpen(true);
  }, []);

  const handleCloseAddTrackModal = useCallback(() => {
    setIsAddTrackModalOpen(false);
  }, []);

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (files && files.length > 0) {
        void importAudioFiles(files);
      }
      // Clear input value so selecting the exact same file again still fires `onChange`.
      event.target.value = '';
    },
    [importAudioFiles],
  );

  const handleDropFiles = useCallback(
    (files: FileList, trackId: string, startTime: number) => {
      void importAudioFiles(files, trackId, startTime);
    },
    [importAudioFiles],
  );

  const shortcutHandlers = useMemo(
    () => ({
      onTogglePlayPause: () => {
        void togglePlayPause();
      },
      onStop: () => {
        stop();
      },
      onSeekDelta: (delta: number) => {
        void seek(Math.max(0, currentTime + delta));
      },
      onSplit: () => {
        splitClipAtPlayhead();
      },
      onDuplicate: () => {
        duplicateClipWithHistory();
      },
      onDelete: () => {
        deleteClipWithHistory();
      },
      onUndo: () => {
        undo();
      },
      onRedo: () => {
        redo();
      },
      onCopy: () => {
        copySelectedClips();
      },
      onPaste: () => {
        pasteClipboardClips();
      },
      onToggleGridSnap: () => {
        toggleSnap();
      },
      onToggleLoop: () => {
        toggleLoop();
      },
    }),
    [
      copySelectedClips,
      currentTime,
      deleteClipWithHistory,
      duplicateClipWithHistory,
      pasteClipboardClips,
      redo,
      seek,
      splitClipAtPlayhead,
      stop,
      toggleLoop,
      togglePlayPause,
      toggleSnap,
      undo,
    ],
  );

  useKeyboardShortcuts(shortcutHandlers);

  // Only pass live recording geometry to `Timeline` while an active recording is in progress.
  const recordingState =
    recordingStatus === 'recording'
      ? {
          trackId: recordingTrackId,
          startTime: recordingStartTime,
          elapsedSeconds: recordingElapsed,
        }
      : null;

  return (
    <section
      className="audio-editor"
      data-testid="audio-editor"
      aria-label="Multitrack audio editor"
    >
      <header className="audio-editor__header">
        <div className="audio-editor__header-top">
          <h2 className="audio-editor__title">Audio Editor</h2>
          <ProjectToolbar
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undo}
            onRedo={redo}
          />
        </div>

        <div className="audio-editor__toolbar" data-testid="audio-editor-toolbar">
          <button
            type="button"
            className="audio-editor__add-track-btn"
            onClick={handleAddTrack}
            data-testid="add-track-btn"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M8 4V12M4 8H12"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <span>Add Track</span>
          </button>

          <button
            type="button"
            className="audio-editor__add-track-btn"
            onClick={handleImportClick}
            data-testid="import-audio-btn"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 2.5V10M8 10L5 7M8 10L11 7M3 12.5H13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Import Audio</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="visually-hidden"
            aria-label="Select audio files to import"
            tabIndex={-1}
            onChange={handleFileChange}
            data-testid="import-audio-input"
          />

          <div className="audio-editor__track-count" aria-live="polite">
            {tracks.length} track{tracks.length !== 1 ? 's' : ''}
          </div>

          {importProgress !== null && (
            <div className="audio-editor__import-status" role="status">
              <LoadingSpinner size="sm" label={`Importing audio ${importProgress}%`} />
              <span>Importing {importProgress}%</span>
            </div>
          )}

          {importError && (
            <span className="audio-editor__import-error" role="alert">
              {importError}
            </span>
          )}
        </div>
      </header>

      <div className="audio-editor__content" data-testid="audio-editor-content">
        <div className="audio-editor__track-list" data-testid="track-list">
          <TrackList onAddTrack={handleAddTrack} />
        </div>
        <div className="audio-editor__timeline">
          <Timeline
            onSeek={(time) => void seek(time)}
            subscribeToTime={subscribeToTime}
            onDropFiles={handleDropFiles}
            onMoveClipCommit={recordMoveClip}
            onTrimClipCommit={recordTrimClip}
            onSplitClip={(id) => {
              splitClipAtPlayhead(id);
            }}
            onDuplicateClip={(id) => {
              duplicateClipWithHistory(id);
            }}
            onDeleteClip={(id) => {
              deleteClipWithHistory(id);
            }}
            recordingState={recordingState}
          />
        </div>
      </div>
      <AddTrackModal
        isOpen={isAddTrackModalOpen}
        onClose={handleCloseAddTrackModal}
      />
    </section>
  );
}
