/**
 * Main multi-track timeline workspace combining zoom/grid/snap controls, the time
 * ruler, loop and playback range overlays, track lanes, recording preview, and playhead.
 */
import { useCallback, useRef } from 'react';

import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { useTimelineNavigation } from '../hooks/useTimelineNavigation';
import {
  getTimelineVisibleDuration,
  useTimelineStore,
} from '../stores/useTimelineStore';
import { MAX_ZOOM_LEVEL, MIN_ZOOM_LEVEL, type SnapMode } from '../types';
import { LoopRegion } from './LoopRegion';
import { PlaybackRange } from './PlaybackRange';
import { Playhead } from './Playhead';
import { TimeRuler } from './TimeRuler';
import { TrackLane } from './TrackLane';

interface TimelineRecordingState {
  trackId: string | null;
  startTime: number;
  elapsedSeconds: number;
}

interface TimelineProps {
  onSeek?: (time: number) => void;
  subscribeToTime?: (listener: (time: number) => void) => () => void;
  onDropFiles?: (files: FileList, trackId: string, startTime: number) => void;
  onMoveClipCommit?: (clipId: string, prevStart: number, nextStart: number) => void;
  onTrimClipCommit?: (
    clipId: string,
    previous: { sourceOffset: number; duration: number; startTime: number },
    next: { sourceOffset: number; duration: number; startTime: number },
  ) => void;
  onSplitClip?: (clipId: string) => void;
  onDuplicateClip?: (clipId: string) => void;
  onDeleteClip?: (clipId: string) => void;
  recordingState?: TimelineRecordingState | null;
}

/**
 * Renders the scrollable multi-track arrangement timeline and coordinates user
 * interactions between `useTimelineStore`, `useTrackStore`, and optional parent callbacks.
 */
export function Timeline({
  onSeek,
  subscribeToTime,
  onDropFiles,
  onMoveClipCommit,
  onTrimClipCommit,
  onSplitClip,
  onDuplicateClip,
  onDeleteClip,
  recordingState,
}: TimelineProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const tracks = useTrackStore((state) => state.tracks);
  const selectTrack = useTrackStore((state) => state.selectTrack);

  const clips = useTimelineStore((state) => state.clips);
  const assets = useTimelineStore((state) => state.assets);
  const playheadTime = useTimelineStore((state) => state.playheadTime);
  const playbackRange = useTimelineStore((state) => state.playbackRange);
  const loopRegion = useTimelineStore((state) => state.loopRegion);
  const selectedClipIds = useTimelineStore((state) => state.selectedClipIds);
  const setPlayheadTime = useTimelineStore((state) => state.setPlayheadTime);
  const setPlaybackRange = useTimelineStore((state) => state.setPlaybackRange);
  const selectClips = useTimelineStore((state) => state.selectClips);
  const toggleClipSelection = useTimelineStore((state) => state.toggleClipSelection);
  const clearSelection = useTimelineStore((state) => state.clearSelection);
  const moveClip = useTimelineStore((state) => state.moveClip);
  const trimClip = useTimelineStore((state) => state.trimClip);
  const splitClip = useTimelineStore((state) => state.splitClip);
  const duplicateClip = useTimelineStore((state) => state.duplicateClip);
  const removeClip = useTimelineStore((state) => state.removeClip);
  const getProjectDuration = useTimelineStore((state) => state.getProjectDuration);

  const {
    timeline,
    zoomLevel,
    setZoom,
    zoomIn,
    zoomOut,
    toggleGrid,
    toggleSnap,
    setSnapMode,
    setTimeFormat,
    handleWheel,
    handleScroll,
  } = useTimelineNavigation(scrollContainerRef);

  const visibleDuration = getTimelineVisibleDuration(getProjectDuration());
  const totalWidth = Math.max(600, Math.ceil(visibleDuration * zoomLevel));

  const handleSeek = useCallback(
    (time: number) => {
      setPlayheadTime(time);
      onSeek?.(time);
    },
    [onSeek, setPlayheadTime],
  );

  const handleSelectRange = useCallback(
    (startTime: number, endTime: number) => {
      setPlaybackRange({ startTime, endTime });
    },
    [setPlaybackRange],
  );

  const handleSelectClip = useCallback(
    (clipId: string, additive: boolean) => {
      if (additive) {
        toggleClipSelection(clipId);
      } else {
        selectClips([clipId]);
      }
    },
    [selectClips, toggleClipSelection],
  );

  const handleMoveClip = useCallback(
    (clipId: string, startTime: number) => {
      const clip = clips.find((c) => c.id === clipId);
      if (!clip) return;
      moveClip(clipId, clip.trackId, startTime);
    },
    [clips, moveClip],
  );

  // Delegate clip mutations to parent callbacks when provided (e.g., to wrap them in undo/redo),
  // falling back to direct store actions otherwise.
  const handleSplitClip = useCallback(
    (clipId: string) => {
      if (onSplitClip) {
        onSplitClip(clipId);
        return;
      }
      splitClip(clipId, playheadTime);
    },
    [onSplitClip, playheadTime, splitClip],
  );

  const handleDuplicateClip = useCallback(
    (clipId: string) => {
      if (onDuplicateClip) {
        onDuplicateClip(clipId);
        return;
      }
      duplicateClip(clipId);
    },
    [duplicateClip, onDuplicateClip],
  );

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      if (onDeleteClip) {
        onDeleteClip(clipId);
        return;
      }
      removeClip(clipId);
    },
    [onDeleteClip, removeClip],
  );

  return (
    <div className="timeline" data-testid="timeline">
      <div className="timeline__toolbar" role="toolbar" aria-label="Timeline controls">
        <div className="timeline__zoom-controls">
          <button
            type="button"
            className="timeline__tool-btn"
            onClick={zoomOut}
            aria-label="Zoom out timeline"
            title="Zoom out"
          >
            −
          </button>
          <input
            type="range"
            min={MIN_ZOOM_LEVEL}
            max={MAX_ZOOM_LEVEL}
            step={5}
            value={zoomLevel}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="timeline__zoom-slider"
            aria-label="Timeline zoom level"
            data-testid="timeline-zoom-slider"
          />
          <button
            type="button"
            className="timeline__tool-btn"
            onClick={zoomIn}
            aria-label="Zoom in timeline"
            title="Zoom in"
          >
            +
          </button>
          <span className="timeline__zoom-value" aria-hidden="true">
            {zoomLevel}px/s
          </span>
        </div>

        <div className="timeline__grid-controls">
          <button
            type="button"
            className={`timeline__tool-btn ${timeline.gridEnabled ? 'active' : ''}`}
            onClick={toggleGrid}
            aria-pressed={timeline.gridEnabled}
            title="Toggle grid lines"
          >
            Grid
          </button>
          <button
            type="button"
            className={`timeline__tool-btn ${timeline.snapEnabled ? 'active' : ''}`}
            onClick={toggleSnap}
            aria-pressed={timeline.snapEnabled}
            title="Toggle snap to grid (G)"
            data-testid="snap-toggle-btn"
          >
            Snap
          </button>
          <select
            className="timeline__select"
            value={timeline.snapMode}
            onChange={(e) => setSnapMode(e.target.value as SnapMode)}
            aria-label="Snap grid unit"
          >
            <option value="second">Seconds</option>
            <option value="beat">Beats</option>
            <option value="bar">Bars</option>
            <option value="frame">Frames</option>
          </select>
          <button
            type="button"
            className="timeline__tool-btn"
            onClick={() =>
              setTimeFormat(timeline.timeFormat === 'time' ? 'bars' : 'time')
            }
            title="Toggle ruler time format"
          >
            {timeline.timeFormat === 'time' ? 'MM:SS' : 'Bars'}
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        className="timeline__viewport"
        onWheel={handleWheel}
        onScroll={handleScroll}
      >
        <div className="timeline__canvas" style={{ width: `${totalWidth}px` }}>
          <div className="timeline__ruler-row">
            <TimeRuler
              duration={visibleDuration}
              zoomLevel={zoomLevel}
              timeFormat={timeline.timeFormat}
              bpm={timeline.bpm}
              beatsPerBar={timeline.timeSignature[0]}
              onSeek={handleSeek}
              onSelectRange={handleSelectRange}
            />
            <LoopRegion loop={loopRegion} zoomLevel={zoomLevel} />
          </div>

          <div className="timeline__lanes">
            <PlaybackRange
              range={playbackRange}
              zoomLevel={zoomLevel}
              onClear={() => setPlaybackRange(null)}
            />

            {tracks.length === 0 ? (
              <div className="timeline__empty" data-testid="timeline-empty">
                Add a track or import an audio file to start arranging clips.
              </div>
            ) : (
              tracks.map((track) => {
                const trackClips = clips.filter((c) => c.trackId === track.id);
                const isRecordingTrack =
                  recordingState?.trackId === track.id &&
                  recordingState.elapsedSeconds >= 0;

                return (
                  <TrackLane
                    key={track.id}
                    track={track}
                    clips={trackClips}
                    assets={assets}
                    selectedClipIds={selectedClipIds}
                    zoomLevel={zoomLevel}
                    totalWidth={totalWidth}
                    gridEnabled={timeline.gridEnabled}
                    snapEnabled={timeline.snapEnabled}
                    snapMode={timeline.snapMode}
                    bpm={timeline.bpm}
                    beatsPerBar={timeline.timeSignature[0]}
                    recordingPreview={
                      isRecordingTrack
                        ? {
                            startTime: recordingState.startTime,
                            duration: recordingState.elapsedSeconds,
                          }
                        : null
                    }
                    onSelectTrack={selectTrack}
                    onSelectClip={handleSelectClip}
                    onClearClipSelection={clearSelection}
                    onMoveClip={handleMoveClip}
                    onMoveClipCommit={onMoveClipCommit}
                    onTrimClip={trimClip}
                    onTrimClipCommit={onTrimClipCommit}
                    onSplitClip={handleSplitClip}
                    onDuplicateClip={handleDuplicateClip}
                    onDeleteClip={handleDeleteClip}
                    onDropFiles={onDropFiles}
                  />
                );
              })
            )}
          </div>

          <Playhead
            currentTime={playheadTime}
            zoomLevel={zoomLevel}
            onSeek={handleSeek}
            subscribeToTime={subscribeToTime}
          />
        </div>
      </div>
    </div>
  );
}
