/**
 * Draggable track header row displaying track identity, inline rename, color cycling,
 * assigned tuning badge, volume slider, mute/solo/record-arm controls, and delete confirmation.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { BASE_INSTRUMENTS } from '../../tuner/constants/instruments';
import { useTunerStore } from '../../tuner/stores/useTunerStore';
import { useTrackStore } from '../stores/useTrackStore';
import { TRACK_COLORS, volumeToDb } from '../types';

interface TrackHeaderProps {
  trackId: string;
  onDragStart?: (event: React.DragEvent, trackId: string) => void;
  onDragEnd?: () => void;
  onDragOver?: (event: React.DragEvent) => void;
  onDrop?: (event: React.DragEvent, targetTrackId: string) => void;
}

/**
 * Renders the sidebar header for a single track. Clicking the row selects the track,
 * while nested controls stop click propagation so mixer edits do not re-trigger selection.
 */
export function TrackHeader({
  trackId,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: TrackHeaderProps) {
  const track = useTrackStore((state) => state.tracks.find((t) => t.id === trackId));
  const selectedTrackId = useTrackStore((state) => state.selectedTrackId);
  const updateTrack = useTrackStore((state) => state.updateTrack);
  const updateTrackControls = useTrackStore((state) => state.updateTrackControls);
  const armTrackForRecording = useTrackStore((state) => state.armTrackForRecording);
  const selectTrack = useTrackStore((state) => state.selectTrack);
  const removeTrack = useTrackStore((state) => state.removeTrack);
  const getTrackCount = useTrackStore((state) => state.getTrackCount);
  const tuningConfig = useTunerStore((state) =>
    track?.tuningConfigId
      ? state.tuningConfigs.find((config) => config.id === track.tuningConfigId) ?? null
      : null,
  );
  const tuningInstrumentName = useTunerStore((state) => {
    if (!tuningConfig) {
      return null;
    }
    const instrument =
      state.instruments.find((candidate) => candidate.id === tuningConfig.instrumentId) ??
      BASE_INSTRUMENTS.find((candidate) => candidate.id === tuningConfig.instrumentId);
    return instrument?.name ?? tuningConfig.instrumentId;
  });
  const tuningLabel = tuningConfig
    ? `${tuningConfig.name} (${tuningInstrumentName ?? tuningConfig.instrumentId})`
    : null;

  const [isEditingName, setIsEditingName] = useState(false);
  const [editName, setEditName] = useState(track?.name ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (!isEditingName && track) {
      setEditName(track.name);
    }
  }, [isEditingName, track]);

  // Commit inline rename on blur/Enter, reverting to the persisted name if validation fails.
  const handleNameBlur = useCallback(() => {
    if (isEditingName && editName.trim() && editName.trim() !== track?.name) {
      try {
        updateTrack(trackId, { name: editName.trim() });
      } catch {
        setEditName(track?.name ?? '');
      }
    } else if (track) {
      setEditName(track.name);
    }
    setIsEditingName(false);
  }, [isEditingName, editName, track, trackId, updateTrack]);

  const handleNameKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'Enter') {
        handleNameBlur();
      } else if (event.key === 'Escape') {
        setEditName(track?.name ?? '');
        setIsEditingName(false);
      }
    },
    [handleNameBlur, track?.name],
  );

  const handleColorClick = useCallback(
    (event?: React.MouseEvent) => {
      event?.stopPropagation();
      if (!track) return;
      const currentIndex = TRACK_COLORS.indexOf(track.color);
      const nextIndex = (currentIndex + 1) % TRACK_COLORS.length;
      const nextColor = TRACK_COLORS[nextIndex] ?? TRACK_COLORS[0];
      updateTrack(trackId, { color: nextColor });
    },
    [track, trackId, updateTrack],
  );

  const handleVolumeChange = useCallback(
    (volume: number) => {
      updateTrackControls(trackId, { volume: Math.max(0, Math.min(1, volume)) });
    },
    [trackId, updateTrackControls],
  );

  const handleMuteToggle = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!track) return;
      updateTrackControls(trackId, { mute: !track.mute });
    },
    [track, trackId, updateTrackControls],
  );

  const handleSoloToggle = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!track) return;
      updateTrackControls(trackId, { solo: !track.solo });
    },
    [track, trackId, updateTrackControls],
  );

  const handleRecordArmToggle = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (!track) return;
      if (!track.recordArm) {
        armTrackForRecording(trackId);
      } else {
        updateTrackControls(trackId, { recordArm: false });
      }
    },
    [track, trackId, armTrackForRecording, updateTrackControls],
  );

  const handleSelect = useCallback(() => {
    selectTrack(trackId);
  }, [trackId, selectTrack]);

  const handleDelete = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (getTrackCount() <= 1) return;
      setShowDeleteConfirm(true);
    },
    [getTrackCount],
  );

  const confirmDelete = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      removeTrack(trackId);
      setShowDeleteConfirm(false);
    },
    [trackId, removeTrack],
  );

  if (!track) {
    return null;
  }

  const isSelected = track.selected || selectedTrackId === track.id;
  const isMuted = track.mute;
  const isSoloed = track.solo;
  const isRecordArmed = track.recordArm;
  const volume = track.volume;
  const volumeDb = volumeToDb(volume);

  return (
    <div
      className={`track-header ${isSelected ? 'selected' : ''} ${isRecordArmed ? 'armed' : ''}`}
      data-testid={`track-header-${trackId}`}
      role="listitem"
      aria-current={isSelected ? 'true' : undefined}
      draggable={true}
      onDragStart={(e) => onDragStart?.(e, trackId)}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={(e) => onDrop?.(e, trackId)}
      onClick={handleSelect}
    >
      <div className="track-header__top-row">
        <button
          type="button"
          className="track-header__drag-handle"
          aria-label="Drag to reorder track"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          tabIndex={-1}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="5" cy="4" r="1.5" fill="currentColor" />
            <circle cx="5" cy="8" r="1.5" fill="currentColor" />
            <circle cx="5" cy="12" r="1.5" fill="currentColor" />
            <circle cx="11" cy="4" r="1.5" fill="currentColor" />
            <circle cx="11" cy="8" r="1.5" fill="currentColor" />
            <circle cx="11" cy="12" r="1.5" fill="currentColor" />
          </svg>
        </button>

        <button
          type="button"
          className="track-header__color"
          style={{ backgroundColor: track.color }}
          onClick={handleColorClick}
          aria-label={`Track color: ${track.color}. Click to change.`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleColorClick();
            }
          }}
        />

        {isEditingName ? (
          <input
            ref={inputRef}
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleNameBlur}
            onKeyDown={handleNameKeyDown}
            onClick={(e) => e.stopPropagation()}
            className="track-header__name-input"
            aria-label="Track name"
            autoFocus
          />
        ) : (
          <button
            type="button"
            className="track-header__name"
            onClick={(e) => {
              e.stopPropagation();
              setEditName(track.name);
              setIsEditingName(true);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditName(track.name);
              setIsEditingName(true);
            }}
            aria-label={`Track name: ${track.name}. Click to edit.`}
          >
            {track.name}
          </button>
        )}

        <div className="track-header__controls" role="group" aria-label="Track controls">
          <button
            type="button"
            className={`track-header__btn track-header__btn--mute ${isMuted ? 'active' : ''}`}
            onClick={handleMuteToggle}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Unmute track' : 'Mute track'}
            title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
          >
            M
          </button>

          <button
            type="button"
            className={`track-header__btn track-header__btn--solo ${isSoloed ? 'active' : ''}`}
            onClick={handleSoloToggle}
            aria-pressed={isSoloed}
            aria-label={isSoloed ? 'Unsolo track' : 'Solo track'}
            title={isSoloed ? 'Unsolo (S)' : 'Solo (S)'}
          >
            S
          </button>

          <button
            type="button"
            className={`track-header__btn track-header__btn--arm ${isRecordArmed ? 'active armed' : ''}`}
            onClick={handleRecordArmToggle}
            aria-pressed={isRecordArmed}
            aria-label={isRecordArmed ? 'Disarm track for recording' : 'Arm track for recording'}
            title={isRecordArmed ? 'Disarm (R)' : 'Arm for Recording (R)'}
          >
            R
          </button>

          <button
            type="button"
            className="track-header__btn track-header__btn--danger"
            onClick={handleDelete}
            aria-label="Delete track"
            title="Delete Track"
            disabled={getTrackCount() <= 1}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 5H12M6 5V13C6 13.5523 6.44772 14 7 14H9C9.55228 14 10 13.5523 10 13V5M9 5V3C9 2.44772 8.55228 2 8 2H7C6.44772 2 6 2.44772 6 3V5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {tuningLabel ? (
        <div className="track-header__meta">
          <span
            className="track-header__tuning"
            data-testid={`track-tuning-${trackId}`}
            title={`Tuning: ${tuningLabel}`}
          >
            {tuningLabel}
          </span>
        </div>
      ) : null}

      <div
        className="track-header__volume"
        role="group"
        aria-label="Track volume"
        onClick={(e) => e.stopPropagation()}
      >
        <label htmlFor={`volume-${trackId}`} className="visually-hidden">
          Volume
        </label>
        <input
          id={`volume-${trackId}`}
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(e) => handleVolumeChange(Number(e.target.value))}
          className="track-header__volume-slider"
          aria-label={`Volume: ${volumeDb > -Infinity ? volumeDb.toFixed(1) : '-∞'} dB`}
        />
        <span className="track-header__volume-db" aria-hidden="true">
          {volumeDb > -Infinity ? `${volumeDb.toFixed(1)} dB` : '-∞ dB'}
        </span>
      </div>

      {showDeleteConfirm && (
        <div
          className="track-header__delete-confirm"
          role="alertdialog"
          aria-labelledby={`delete-confirm-title-${trackId}`}
          onClick={(e) => e.stopPropagation()}
        >
          <p id={`delete-confirm-title-${trackId}`} className="visually-hidden">
            Confirm track deletion
          </p>
          <p>Delete &quot;{track.name}&quot;?</p>
          <div className="track-header__delete-actions">
            <button
              type="button"
              className="track-header__btn track-header__btn--danger"
              onClick={confirmDelete}
            >
              Delete
            </button>
            <button
              type="button"
              className="track-header__btn"
              onClick={(e) => {
                e.stopPropagation();
                setShowDeleteConfirm(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
