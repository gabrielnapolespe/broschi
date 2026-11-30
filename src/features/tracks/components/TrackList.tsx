/**
 * Vertical track header list supporting empty-state onboarding and HTML5 drag-and-drop
 * track reordering via `useTrackStore`.
 */
import { useCallback, useState } from 'react';

import { useTrackStore } from '../stores/useTrackStore';
import { TrackHeader } from './TrackHeader';

interface TrackListProps {
  /** Callback triggered by the empty-state "Add Track" button. */
  onAddTrack?: () => void;
}

/**
 * Renders all project `TrackHeader` rows with drag-and-drop reordering and a trailing
 * drop zone for moving tracks to the bottom of the list.
 */
export function TrackList({ onAddTrack }: TrackListProps) {
  const tracks = useTrackStore((state) => state.tracks);
  const reorderTracks = useTrackStore((state) => state.reorderTracks);

  const [draggedTrackId, setDraggedTrackId] = useState<string | null>(null);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);

  const handleDragStart = useCallback(
    (event: React.DragEvent, trackId: string) => {
      const trackIndex = tracks.findIndex((t) => t.id === trackId);
      if (trackIndex === -1) return;

      setDraggedTrackId(trackId);
      event.dataTransfer.effectAllowed = 'move';
      // Carry the dragged track ID in `text/plain` so drop targets remain stateless across renders.
      event.dataTransfer.setData('text/plain', trackId);
    },
    [tracks]
  );

  const handleDragOver = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    },
    []
  );

  const handleDragLeave = useCallback(
    (event: React.DragEvent) => {
      // Only clear if leaving the track header entirely
      const relatedTarget = event.relatedTarget as HTMLElement | null;
      if (
        relatedTarget &&
        !relatedTarget.closest('[data-testid^="track-header-"]')
      ) {
        setDragOverTrackId(null);
      }
    },
    []
  );

  const handleDrop = useCallback(
    (event: React.DragEvent, targetTrackId: string) => {
      event.preventDefault();
      const droppedTrackId = event.dataTransfer.getData('text/plain');

      if (!droppedTrackId || droppedTrackId === targetTrackId) {
        setDraggedTrackId(null);
        setDragOverTrackId(null);
        return;
      }

      const fromIndex = tracks.findIndex((t) => t.id === droppedTrackId);
      const toIndex = tracks.findIndex((t) => t.id === targetTrackId);

      if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
        reorderTracks(fromIndex, toIndex);
      }

      setDraggedTrackId(null);
      setDragOverTrackId(null);
    },
    [tracks, reorderTracks]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedTrackId(null);
    setDragOverTrackId(null);
  }, []);

  const handleAddTrack = useCallback(() => {
    onAddTrack?.();
  }, [onAddTrack]);

  return (
    <div className="track-list" role="list" aria-label="Audio tracks">
      {tracks.length === 0 ? (
        <div className="track-list__empty" data-testid="track-list-empty">
          <p className="track-list__empty-text">No tracks yet</p>
          <button
            className="track-list__add-btn"
            onClick={handleAddTrack}
            data-testid="add-first-track-btn"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.5" />
              <path
                d="M10 5V15M5 10H15"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <span>Add Track</span>
          </button>
        </div>
      ) : (
        <>
          {tracks.map((track) => (
            <TrackHeader
              key={track.id}
              trackId={track.id}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            />
          ))}

          {/* Drop zone at the end */}
          <div
            className={`track-list__drop-zone ${dragOverTrackId === null && draggedTrackId ? 'active' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={(e) => {
              e.preventDefault();
              const droppedTrackId = e.dataTransfer.getData('text/plain');
              if (droppedTrackId && tracks.length > 0) {
                reorderTracks(
                  tracks.findIndex((t) => t.id === droppedTrackId),
                  tracks.length - 1
                );
              }
              setDraggedTrackId(null);
              setDragOverTrackId(null);
            }}
            role="listitem"
            aria-label="Drop to move track to end"
          >
            <span className="visually-hidden">Drop to move track to end</span>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 5V19M5 12L12 19L19 12"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}