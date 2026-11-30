/**
 * React hook wrapping `useTrackStore` with convenience callbacks and selectors
 * for track creation, deletion, renaming, mixer toggles, and reordering.
 */
import { useCallback } from 'react';

import { useTrackStore } from '../stores/useTrackStore';
import type { AudioTrack, TrackColor } from '../types';

/**
 * Provides memoized track mutations and query helpers bound to the track store.
 *
 * `deleteTrack` enforces the minimum-one-track invariant and returns `false` when blocked;
 * `renameTrack` catches validation errors and returns `false` instead of throwing.
 */
export function useTrackActions() {
  const tracks = useTrackStore((state) => state.tracks);
  const addTrack = useTrackStore((state) => state.addTrack);
  const removeTrack = useTrackStore((state) => state.removeTrack);
  const updateTrack = useTrackStore((state) => state.updateTrack);
  const reorderTracks = useTrackStore((state) => state.reorderTracks);
  const selectTrack = useTrackStore((state) => state.selectTrack);
  const armTrackForRecording = useTrackStore((state) => state.armTrackForRecording);
  const disarmAllTracks = useTrackStore((state) => state.disarmAllTracks);
  const updateTrackControls = useTrackStore((state) => state.updateTrackControls);
  const getTrackCount = useTrackStore((state) => state.getTrackCount);
  const getSelectedTrack = useTrackStore((state) => state.getSelectedTrack);
  const selectedTrackId = useTrackStore((state) => state.selectedTrackId);

  const createNewTrack = useCallback(
    (name?: string, colorIndex?: number, tuningConfigId?: string | null) => {
      return addTrack({ name, colorIndex, tuningConfigId });
    },
    [addTrack],
  );

  const deleteTrack = useCallback(
    (trackId: string) => {
      if (getTrackCount() <= 1) {
        return false;
      }
      removeTrack(trackId);
      return true;
    },
    [removeTrack, getTrackCount],
  );

  const renameTrack = useCallback(
    (trackId: string, newName: string) => {
      try {
        updateTrack(trackId, { name: newName });
        return true;
      } catch {
        return false;
      }
    },
    [updateTrack],
  );

  const changeTrackColor = useCallback(
    (trackId: string, color: TrackColor) => {
      updateTrack(trackId, { color });
    },
    [updateTrack],
  );

  const setTrackVolume = useCallback(
    (trackId: string, volume: number) => {
      updateTrackControls(trackId, { volume: Math.max(0, Math.min(1, volume)) });
    },
    [updateTrackControls],
  );

  const toggleTrackMute = useCallback(
    (trackId: string) => {
      const track = tracks.find((t) => t.id === trackId);
      if (!track) return;
      updateTrackControls(trackId, { mute: !track.mute });
    },
    [tracks, updateTrackControls],
  );

  const toggleTrackSolo = useCallback(
    (trackId: string) => {
      const track = tracks.find((t) => t.id === trackId);
      if (!track) return;
      updateTrackControls(trackId, { solo: !track.solo });
    },
    [tracks, updateTrackControls],
  );

  const toggleTrackRecordArm = useCallback(
    (trackId: string) => {
      const track = tracks.find((t) => t.id === trackId);
      if (!track) return;
      // Arming is exclusive across tracks, whereas disarming clears only the target track.
      if (!track.recordArm) {
        armTrackForRecording(trackId);
      } else {
        updateTrackControls(trackId, { recordArm: false });
      }
    },
    [tracks, armTrackForRecording, updateTrackControls],
  );

  const selectTrackById = useCallback(
    (trackId: string | null) => {
      selectTrack(trackId);
    },
    [selectTrack],
  );

  const moveTrackUp = useCallback(
    (trackId: string) => {
      const index = tracks.findIndex((t) => t.id === trackId);
      if (index > 0) {
        reorderTracks(index, index - 1);
      }
    },
    [tracks, reorderTracks],
  );

  const moveTrackDown = useCallback(
    (trackId: string) => {
      const index = tracks.findIndex((t) => t.id === trackId);
      if (index >= 0 && index < tracks.length - 1) {
        reorderTracks(index, index + 1);
      }
    },
    [tracks, reorderTracks],
  );

  const moveTrackToTop = useCallback(
    (trackId: string) => {
      const index = tracks.findIndex((t) => t.id === trackId);
      if (index > 0) {
        reorderTracks(index, 0);
      }
    },
    [tracks, reorderTracks],
  );

  const moveTrackToBottom = useCallback(
    (trackId: string) => {
      const index = tracks.findIndex((t) => t.id === trackId);
      if (index >= 0 && index < tracks.length - 1) {
        reorderTracks(index, tracks.length - 1);
      }
    },
    [tracks, reorderTracks],
  );

  const disarmAll = useCallback(() => {
    disarmAllTracks();
  }, [disarmAllTracks]);

  const getTrackById = useCallback(
    (trackId: string): AudioTrack | undefined => {
      return tracks.find((t) => t.id === trackId);
    },
    [tracks],
  );

  const getArmedTrack = useCallback((): AudioTrack | undefined => {
    return tracks.find((t) => t.recordArm);
  }, [tracks]);

  const getSoloedTracks = useCallback((): AudioTrack[] => {
    return tracks.filter((t) => t.solo);
  }, [tracks]);

  const getMutedTracks = useCallback((): AudioTrack[] => {
    return tracks.filter((t) => t.mute);
  }, [tracks]);

  return {
    tracks,
    selectedTrackId,
    trackCount: tracks.length,
    selectedTrack: getSelectedTrack(),
    createNewTrack,
    deleteTrack,
    renameTrack,
    changeTrackColor,
    setTrackVolume,
    toggleTrackMute,
    toggleTrackSolo,
    toggleTrackRecordArm,
    selectTrackById,
    moveTrackUp,
    moveTrackDown,
    moveTrackToTop,
    moveTrackToBottom,
    disarmAll,
    getTrackById,
    getArmedTrack,
    getSoloedTracks,
    getMutedTracks,
  };
}
