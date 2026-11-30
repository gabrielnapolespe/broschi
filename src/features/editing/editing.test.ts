/**
 * Unit tests for pure clip editing transformations (`EditingEngine`) and the
 * bounded command-based undo/redo store (`useHistoryStore`).
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { createTimelineClip } from '../timeline/types';
import {
  deleteClipPure,
  duplicateClipPure,
  moveClipPure,
  pasteClipsPure,
  snapPosition,
  splitClipPure,
  trimClipPure,
} from './engine/EditingEngine';
import { useHistoryStore } from './stores/useHistoryStore';

describe('EditingEngine & useHistoryStore', () => {
  beforeEach(() => {
    useHistoryStore.getState().clear();
    useHistoryStore.getState().setClipboard([]);
  });

  const sampleClip = createTimelineClip({
    id: 'clip-1',
    assetId: 'asset-1',
    trackId: 'track-1',
    name: 'Bass',
    startTime: 2,
    sourceOffset: 1,
    duration: 6,
    color: '#4ECDC4',
  });

  it('trims clip non-destructively within asset bounds', () => {
    const trimmed = trimClipPure(sampleClip, 2, 3, 3, 10);
    expect(trimmed.sourceOffset).toBe(2);
    expect(trimmed.duration).toBe(3);
    expect(trimmed.startTime).toBe(3);
    expect(sampleClip.duration).toBe(6); // immutable
  });

  it('splits clip into two valid clips with continuous source offsets', () => {
    const result = splitClipPure(sampleClip, 5);
    expect(result).not.toBeNull();
    const [left, right] = result ?? [];
    expect(left?.startTime).toBe(2);
    expect(left?.sourceOffset).toBe(1);
    expect(left?.duration).toBe(3);
    expect(right?.startTime).toBe(5);
    expect(right?.sourceOffset).toBe(4);
    expect(right?.duration).toBe(3);
  });

  it('returns null when split point is too close to edge', () => {
    expect(splitClipPure(sampleClip, 2.02)).toBeNull();
    expect(splitClipPure(sampleClip, 7.98)).toBeNull();
  });

  it('duplicates, moves, deletes, and pastes clips preserving relative spacing', () => {
    const dup = duplicateClipPure(sampleClip, 'track-2', 10);
    expect(dup.id).not.toBe(sampleClip.id);
    expect(dup.trackId).toBe('track-2');
    expect(dup.startTime).toBe(10);

    const moved = moveClipPure(sampleClip, 'track-3', 4);
    expect(moved.trackId).toBe('track-3');
    expect(moved.startTime).toBe(4);

    const remaining = deleteClipPure([sampleClip, dup], sampleClip.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe(dup.id);

    const pasted = pasteClipsPure([sampleClip, dup], 'track-9', 20);
    expect(pasted).toHaveLength(2);
    expect(pasted[0]?.startTime).toBe(20);
    expect(pasted[1]?.startTime).toBe(28);
    expect(pasted[0]?.trackId).toBe('track-9');
  });

  it('snaps positions when snap is enabled', () => {
    expect(snapPosition(2.03, true, 'second', 120, 4, 80)).toBe(2);
    expect(snapPosition(2.03, false, 'second', 120, 4, 80)).toBeCloseTo(2.03);
  });

  it('pushes, undoes, redoes, and bounds history to maxSize efficiently', () => {
    let counter = 0;
    const history = useHistoryStore.getState();

    for (let i = 0; i < 1200; i++) {
      const prev = counter;
      const next = counter + 1;
      counter = next;
      history.push({
        description: `inc ${next}`,
        undo: () => {
          counter = prev;
        },
        redo: () => {
          counter = next;
        },
      });
    }

    expect(useHistoryStore.getState().past).toHaveLength(100);
    expect(counter).toBe(1200);

    expect(useHistoryStore.getState().undo()).toBe(true);
    expect(counter).toBe(1199);

    expect(useHistoryStore.getState().redo()).toBe(true);
    expect(counter).toBe(1200);
  });
});
