/**
 * Horizontal timeline lane for a single audio track, rendering its clips, optional
 * time grid background, live recording preview bar, and drag-and-drop file import zone.
 */
import { useCallback, useState } from 'react';

import type { AudioTrack } from '../../tracks/types';
import type {
  SnapMode,
  TimelineAudioAsset,
  TimelineAudioClip,
} from '../types';
import { AudioClip } from './AudioClip';

interface RecordingPreview {
  startTime: number;
  duration: number;
}

interface TrackLaneProps {
  track: AudioTrack;
  clips: TimelineAudioClip[];
  assets: Record<string, TimelineAudioAsset>;
  selectedClipIds: string[];
  zoomLevel: number;
  totalWidth: number;
  gridEnabled: boolean;
  snapEnabled: boolean;
  snapMode: SnapMode;
  bpm: number;
  beatsPerBar: number;
  recordingPreview?: RecordingPreview | null;
  onSelectTrack: (trackId: string) => void;
  onSelectClip: (clipId: string, additive: boolean) => void;
  onClearClipSelection: () => void;
  onMoveClip: (clipId: string, startTime: number) => void;
  onMoveClipCommit?: (clipId: string, prevStart: number, nextStart: number) => void;
  onTrimClip: (
    clipId: string,
    sourceOffset: number,
    duration: number,
    startTime: number,
  ) => void;
  onTrimClipCommit?: (
    clipId: string,
    previous: { sourceOffset: number; duration: number; startTime: number },
    next: { sourceOffset: number; duration: number; startTime: number },
  ) => void;
  onSplitClip: (clipId: string) => void;
  onDuplicateClip: (clipId: string) => void;
  onDeleteClip: (clipId: string) => void;
  onDropFiles?: (files: FileList, trackId: string, startTime: number) => void;
}

/**
 * Renders an individual track's horizontal lane with clip items, file drop target,
 * and an active recording region preview when the track is recording.
 */
export function TrackLane({
  track,
  clips,
  assets,
  selectedClipIds,
  zoomLevel,
  totalWidth,
  gridEnabled,
  snapEnabled,
  snapMode,
  bpm,
  beatsPerBar,
  recordingPreview,
  onSelectTrack,
  onSelectClip,
  onClearClipSelection,
  onMoveClip,
  onMoveClipCommit,
  onTrimClip,
  onTrimClipCommit,
  onSplitClip,
  onDuplicateClip,
  onDeleteClip,
  onDropFiles,
}: TrackLaneProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragOver(false);

      if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
        // Convert the drop X coordinate relative to the lane into a non-negative timeline timestamp in seconds.
        const rect = event.currentTarget.getBoundingClientRect();
        const startTime = Math.max(0, (event.clientX - rect.left) / zoomLevel);
        onDropFiles?.(event.dataTransfer.files, track.id, startTime);
      }
    },
    [onDropFiles, track.id, zoomLevel],
  );

  return (
    <div
      className={`track-lane ${track.selected ? 'track-lane--selected' : ''} ${track.recordArm ? 'track-lane--armed' : ''} ${gridEnabled ? 'track-lane--grid' : ''} ${isDragOver ? 'track-lane--dragover' : ''}`}
      style={{
        width: `${totalWidth}px`,
        backgroundSize: gridEnabled ? `${zoomLevel}px 100%` : undefined,
      }}
      onClick={() => {
        onSelectTrack(track.id);
        onClearClipSelection();
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-testid={`track-lane-${track.id}`}
      role="region"
      aria-label={`Timeline lane for ${track.name}`}
    >
      {clips.map((clip) => (
        <AudioClip
          key={clip.id}
          clip={clip}
          asset={assets[clip.assetId]}
          zoomLevel={zoomLevel}
          isSelected={selectedClipIds.includes(clip.id)}
          snapEnabled={snapEnabled}
          snapMode={snapMode}
          bpm={bpm}
          beatsPerBar={beatsPerBar}
          onSelect={onSelectClip}
          onMove={onMoveClip}
          onMoveCommit={onMoveClipCommit}
          onTrim={onTrimClip}
          onTrimCommit={onTrimClipCommit}
          onSplit={onSplitClip}
          onDuplicate={onDuplicateClip}
          onDelete={onDeleteClip}
        />
      ))}

      {recordingPreview && (
        <div
          className="track-lane__recording-region"
          style={{
            left: `${recordingPreview.startTime * zoomLevel}px`,
            width: `${Math.max(4, recordingPreview.duration * zoomLevel)}px`,
          }}
          data-testid={`recording-region-${track.id}`}
          aria-label="Recording in progress"
        >
          <span className="track-lane__recording-label">REC</span>
        </div>
      )}
    </div>
  );
}
