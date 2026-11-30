/**
 * React hook coordinating timeline clip edits with undo/redo history and clipboard state.
 */
import { useCallback } from 'react';

import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import {
  duplicateClipPure,
  pasteClipsPure,
  splitClipPure,
} from '../engine/EditingEngine';
import { useHistoryStore } from '../stores/useHistoryStore';

/**
 * Provides history-aware clip editing commands (move/trim recording, split, duplicate,
 * delete, copy, paste) and reactive undo/redo/clipboard availability flags.
 */
export function useEditing() {
  const past = useHistoryStore((s) => s.past);
  const future = useHistoryStore((s) => s.future);
  const clipboard = useHistoryStore((s) => s.clipboard);
  const pushHistory = useHistoryStore((s) => s.push);
  const undoHistory = useHistoryStore((s) => s.undo);
  const redoHistory = useHistoryStore((s) => s.redo);
  const setClipboard = useHistoryStore((s) => s.setClipboard);

  // Records a completed drag-move gesture (already applied live during drag) into undo history.
  const recordMoveClip = useCallback(
    (clipId: string, previousStartTime: number, nextStartTime: number) => {
      if (previousStartTime === nextStartTime) return;
      const clip = useTimelineStore.getState().clips.find((c) => c.id === clipId);
      if (!clip) return;
      const trackId = clip.trackId;

      pushHistory({
        description: `Move ${clip.name}`,
        undo: () => {
          useTimelineStore.getState().moveClip(clipId, trackId, previousStartTime);
        },
        redo: () => {
          useTimelineStore.getState().moveClip(clipId, trackId, nextStartTime);
        },
      });
    },
    [pushHistory],
  );

  // Records a completed edge-trim gesture into undo history with before/after trim geometry.
  const recordTrimClip = useCallback(
    (
      clipId: string,
      previous: { sourceOffset: number; duration: number; startTime: number },
      next: { sourceOffset: number; duration: number; startTime: number },
    ) => {
      const clip = useTimelineStore.getState().clips.find((c) => c.id === clipId);
      if (!clip) return;

      pushHistory({
        description: `Trim ${clip.name}`,
        undo: () => {
          useTimelineStore
            .getState()
            .trimClip(clipId, previous.sourceOffset, previous.duration, previous.startTime);
        },
        redo: () => {
          useTimelineStore
            .getState()
            .trimClip(clipId, next.sourceOffset, next.duration, next.startTime);
        },
      });
    },
    [pushHistory],
  );

  const splitClipAtPlayhead = useCallback(
    (clipId?: string) => {
      const timeline = useTimelineStore.getState();
      const targetId = clipId ?? timeline.selectedClipIds[0];
      if (!targetId) return false;

      const original = timeline.clips.find((c) => c.id === targetId);
      if (!original) return false;

      // Split at the playhead when it intersects the clip; otherwise fall back to the clip midpoint.
      const splitPoint =
        timeline.playheadTime > original.startTime &&
        timeline.playheadTime < original.startTime + original.duration
          ? timeline.playheadTime
          : original.startTime + original.duration / 2;

      const result = splitClipPure(original, splitPoint);
      if (!result) return false;

      const [firstClip, secondClip] = result;

      // Capture the split clips in closure so undo/redo preserves deterministic IDs.
      const applySplit = () => {
        const state = useTimelineStore.getState();
        useTimelineStore.setState({
          clips: state.clips.flatMap((c) =>
            c.id === original.id ? [firstClip, secondClip] : [c],
          ),
          selectedClipIds: [firstClip.id, secondClip.id],
        });
      };

      const revertSplit = () => {
        const state = useTimelineStore.getState();
        useTimelineStore.setState({
          clips: state.clips
            .filter((c) => c.id !== secondClip.id)
            .map((c) => (c.id === firstClip.id ? original : c)),
          selectedClipIds: [original.id],
        });
      };

      applySplit();
      pushHistory({
        description: `Split ${original.name}`,
        undo: revertSplit,
        redo: applySplit,
      });
      return true;
    },
    [pushHistory],
  );

  const duplicateClipWithHistory = useCallback(
    (clipId?: string) => {
      const timeline = useTimelineStore.getState();
      const targetIds = clipId ? [clipId] : timeline.selectedClipIds;
      if (targetIds.length === 0) return false;

      const originals = timeline.clips.filter((c) => targetIds.includes(c.id));
      if (originals.length === 0) return false;

      const copies = originals.map((c) => duplicateClipPure(c));
      const copyIds = copies.map((c) => c.id);

      const apply = () => {
        const state = useTimelineStore.getState();
        useTimelineStore.setState({
          clips: [...state.clips, ...copies],
          selectedClipIds: copyIds,
        });
      };

      const revert = () => {
        useTimelineStore.getState().removeClips(copyIds);
        useTimelineStore.getState().selectClips(targetIds);
      };

      apply();
      pushHistory({
        description: `Duplicate ${copies.length} clip(s)`,
        undo: revert,
        redo: apply,
      });
      return true;
    },
    [pushHistory],
  );

  const deleteClipWithHistory = useCallback(
    (clipId?: string) => {
      const timeline = useTimelineStore.getState();
      const targetIds = clipId ? [clipId] : timeline.selectedClipIds;
      if (targetIds.length === 0) return false;

      const removed = timeline.clips.filter((c) => targetIds.includes(c.id));
      if (removed.length === 0) return false;

      const apply = () => {
        useTimelineStore.getState().removeClips(targetIds);
      };

      const revert = () => {
        const state = useTimelineStore.getState();
        useTimelineStore.setState({
          clips: [...state.clips, ...removed],
          selectedClipIds: targetIds,
        });
      };

      apply();
      pushHistory({
        description: `Delete ${removed.length} clip(s)`,
        undo: revert,
        redo: apply,
      });
      return true;
    },
    [pushHistory],
  );

  const copySelectedClips = useCallback(() => {
    const timeline = useTimelineStore.getState();
    const selected = timeline.clips.filter((c) =>
      timeline.selectedClipIds.includes(c.id),
    );
    if (selected.length === 0) return false;
    setClipboard(selected);
    return true;
  }, [setClipboard]);

  const pasteClipboardClips = useCallback(() => {
    const currentClipboard = useHistoryStore.getState().clipboard;
    if (currentClipboard.length === 0) return false;

    // Paste onto the selected track, falling back to the first track or creating one if empty.
    const trackStore = useTrackStore.getState();
    const targetTrackId =
      trackStore.selectedTrackId ?? trackStore.tracks[0]?.id ?? trackStore.addTrack();
    const playheadTime = useTimelineStore.getState().playheadTime;

    const pasted = pasteClipsPure(currentClipboard, targetTrackId, playheadTime);
    const pastedIds = pasted.map((c) => c.id);

    const apply = () => {
      const state = useTimelineStore.getState();
      useTimelineStore.setState({
        clips: [...state.clips, ...pasted],
        selectedClipIds: pastedIds,
      });
    };

    const revert = () => {
      useTimelineStore.getState().removeClips(pastedIds);
    };

    apply();
    pushHistory({
      description: `Paste ${pasted.length} clip(s)`,
      undo: revert,
      redo: apply,
    });
    return true;
  }, [pushHistory]);

  return {
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    hasClipboard: clipboard.length > 0,
    undo: undoHistory,
    redo: redoHistory,
    recordMoveClip,
    recordTrimClip,
    splitClipAtPlayhead,
    duplicateClipWithHistory,
    deleteClipWithHistory,
    copySelectedClips,
    pasteClipboardClips,
  };
}
