/**
 * Hook bundling clip editing actions with multi-file audio import, decoding via
 * `AudioEngine`, waveform peak computation, and store registration.
 */
import { useCallback } from 'react';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { useTimelineStore } from '../stores/useTimelineStore';
import {
  computePeakEnvelope,
  createTimelineClip,
  type TimelineAudioAsset,
  type TimelineAudioClip,
} from '../types';

/**
 * Exposes timeline clip CRUD operations alongside `importAudioFiles`, which decodes
 * audio files through `AudioEngine`, computes waveform peaks, and places clips sequentially.
 */
export function useClipActions() {
  const addClip = useTimelineStore((state) => state.addClip);
  const removeClip = useTimelineStore((state) => state.removeClip);
  const moveClip = useTimelineStore((state) => state.moveClip);
  const trimClip = useTimelineStore((state) => state.trimClip);
  const splitClip = useTimelineStore((state) => state.splitClip);
  const duplicateClip = useTimelineStore((state) => state.duplicateClip);
  const registerAsset = useTimelineStore((state) => state.registerAsset);
  const setImportState = useTimelineStore((state) => state.setImportState);

  const importAudioFiles = useCallback(
    async (
      files: FileList | File[],
      targetTrackId?: string,
      startTime?: number,
    ): Promise<TimelineAudioClip[]> => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) {
        return [];
      }

      const engine = AudioEngine.getInstance();
      const trackStore = useTrackStore.getState();
      const timelineStore = useTimelineStore.getState();

      // Fall back to the selected track, first track, or a newly created track if none exist.
      let trackId = targetTrackId ?? trackStore.selectedTrackId ?? trackStore.tracks[0]?.id;
      if (!trackId) {
        trackId = trackStore.addTrack();
      }

      const targetTrack = useTrackStore
        .getState()
        .tracks.find((t) => t.id === trackId);
      const clipColor = targetTrack?.color ?? '#4ECDC4';

      const createdClips: TimelineAudioClip[] = [];
      let cursorTime = startTime ?? timelineStore.playheadTime;

      setImportState(0, null);

      try {
        for (let i = 0; i < fileArray.length; i++) {
          const file = fileArray[i];
          if (!file) continue;

          const arrayBuffer = await file.arrayBuffer();
          const assetId = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
          const decoded = await engine.loadAudioAsset(assetId, arrayBuffer, file.name);
          const peaks = computePeakEnvelope(decoded.buffer);

          const timelineAsset: TimelineAudioAsset = {
            id: decoded.id,
            name: decoded.name,
            duration: decoded.duration,
            sampleRate: decoded.sampleRate,
            channels: decoded.channels,
            peaks,
            blob: file,
          };

          registerAsset(timelineAsset);

          const clip = createTimelineClip({
            assetId: decoded.id,
            trackId,
            name: file.name.replace(/\.[^/.]+$/, ''),
            startTime: cursorTime,
            sourceOffset: 0,
            duration: decoded.duration,
            color: clipColor,
          });

          addClip(clip);
          createdClips.push(clip);
          // Place subsequent imported files back-to-back along the same track.
          cursorTime += decoded.duration;

          setImportState(Math.round(((i + 1) / fileArray.length) * 100), null);
        }

        setImportState(null, null);
        return createdClips;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to decode audio file.';
        setImportState(null, message);
        // Return any clips successfully created before the decode failure.
        return createdClips;
      }
    },
    [addClip, registerAsset, setImportState],
  );

  return {
    addClip,
    removeClip,
    moveClip,
    trimClip,
    splitClip,
    duplicateClip,
    importAudioFiles,
  };
}
