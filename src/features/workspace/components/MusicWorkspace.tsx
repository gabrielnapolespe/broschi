/**
 * Top-level split-pane workspace shell coordinating the collapsible `TuningPanel`,
 * resizable `PanelDivider`, `AudioEditor`, bottom `TransportBar`, and the
 * `TuningConfigEditor` modal, with each major region isolated in an `ErrorBoundary`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { AudioEditor } from './AudioEditor';
import { PanelDivider } from './PanelDivider';
import { TransportBar } from './TransportBar';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { TuningConfigEditor } from '../../tuner/components/TuningConfigEditor';
import { useTuningConfig } from '../../tuner/hooks/useTuningConfig';
import { useTunerStore } from '../../tuner/stores/useTunerStore';
import { ErrorBoundary } from '../../ui';
import { useWorkspaceLayout } from '../hooks/useWorkspaceLayout';
import { TuningPanel } from './TuningPanel';

/**
 * Renders the main music studio workspace and synchronizes the tuner panel's
 * visibility and active tuning configuration whenever a track is selected.
 */
export function MusicWorkspace() {
  const {
    containerRef,
    dividerPosition,
    isDragging,
    handleMouseDown,
    handleKeyDown,
  } = useWorkspaceLayout();
  const { draft, discardDraft } = useTuningConfig();
  const tracks = useTrackStore((state) => state.tracks);
  const selectedTrackId = useTrackStore((state) => state.selectedTrackId);
  const selectionVersion = useTrackStore((state) => state.selectionVersion);

  const [isTunerOpen, setIsTunerOpen] = useState(false);
  const lastSeenSelectionVersionRef = useRef(selectionVersion);

  const selectedTrack = useMemo(
    () => tracks.find((track) => track.id === selectedTrackId) ?? null,
    [tracks, selectedTrackId],
  );

  // Sync the tuner panel with track selection: `selectionVersion` distinguishes explicit
  // user selection (which opens the tuner) from passive updates while the tuner is closed.
  useEffect(() => {
    if (!selectedTrack) {
      setIsTunerOpen(false);
      lastSeenSelectionVersionRef.current = selectionVersion;
      return;
    }

    const selectionTriggered = selectionVersion !== lastSeenSelectionVersionRef.current;
    lastSeenSelectionVersionRef.current = selectionVersion;

    const shouldSyncConfig = selectionTriggered || isTunerOpen;
    if (shouldSyncConfig && selectedTrack.tuningConfigId) {
      const tunerState = useTunerStore.getState();
      if (tunerState.activeTuningConfigId !== selectedTrack.tuningConfigId) {
        tunerState.setActiveTuningConfig(selectedTrack.tuningConfigId);
        // Clear any stale pitch reading from the previous tuning configuration.
        tunerState.setDetectedPitch(null);
      }
    }

    if (selectionTriggered) {
      setIsTunerOpen(true);
    }
  }, [isTunerOpen, selectedTrack, selectionVersion]);

  const handleCloseTuner = useCallback(() => {
    setIsTunerOpen(false);
  }, []);

  const isEditorOpen = draft !== null;

  const handleCloseEditor = () => {
    discardDraft();
  };

  return (
    <div
      ref={containerRef}
      className="music-workspace"
      data-testid="music-workspace"
    >
      <main className="music-workspace__main">
        <div
          className={`music-workspace__panels${isTunerOpen ? '' : ' music-workspace__panels--tuner-closed'}`}
          role="application"
          aria-label="Music workspace"
        >
          {isTunerOpen ? (
            <>
              <ErrorBoundary areaName="Tuner">
                <TuningPanel onClose={handleCloseTuner} />
              </ErrorBoundary>
              <PanelDivider
                dividerPosition={dividerPosition}
                isDragging={isDragging}
                onMouseDown={handleMouseDown}
                onKeyDown={handleKeyDown}
              />
            </>
          ) : null}
          <ErrorBoundary areaName="Audio Editor">
            <AudioEditor />
          </ErrorBoundary>
        </div>
      </main>
      <ErrorBoundary areaName="Transport">
        <TransportBar />
      </ErrorBoundary>
      <TuningConfigEditor isOpen={isEditorOpen} onClose={handleCloseEditor} />
    </div>
  );
}
