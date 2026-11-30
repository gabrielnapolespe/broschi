/**
 * Unit tests for timeline domain utilities (time/bars formatting, grid snapping,
 * peak envelope computation) and `useTimelineStore` clip, zoom, range, and loop actions.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import {
  computePeakEnvelope,
  createTimelineClip,
  formatBarsBeats,
  formatTime,
  snapTimeToGrid,
} from '../types';
import { useTimelineStore } from './useTimelineStore';

describe('useTimelineStore & timeline utilities', () => {
  beforeEach(() => {
    useTimelineStore.getState().resetTimeline();
  });

  it('formats time and bars:beats accurately', () => {
    expect(formatTime(0)).toBe('00:00.000');
    expect(formatTime(65.125)).toBe('01:05.125');
    expect(formatBarsBeats(0, 120, 4)).toBe('1:1.00');
    expect(formatBarsBeats(2, 120, 4)).toBe('2:1.00');
  });

  it('snaps time to grid when within threshold', () => {
    expect(snapTimeToGrid(1.04, 'second', 120, 4, 80, 10)).toBe(1);
    expect(snapTimeToGrid(1.4, 'second', 120, 4, 80, 10)).toBeCloseTo(1.4);
  });

  it('computes min/max peak envelopes from an AudioBuffer', () => {
    const samples = new Float32Array([0, 0.5, -0.75, 0.25, 1, -1, 0.1, -0.2]);
    // Minimal AudioBuffer stub exposing only the single-channel API used by computePeakEnvelope.
    const fakeBuffer = {
      length: samples.length,
      numberOfChannels: 1,
      getChannelData: () => samples,
    } as unknown as AudioBuffer;

    const peaks = computePeakEnvelope(fakeBuffer, 2);
    expect(peaks.length).toBe(4);
    expect(peaks[0]).toBeCloseTo(-0.75);
    expect(peaks[1]).toBeCloseTo(0.5);
    expect(peaks[2]).toBeCloseTo(-1);
    expect(peaks[3]).toBeCloseTo(1);
  });

  it('supports clip CRUD, move, trim, split, and duplicate', () => {
    const store = useTimelineStore.getState();
    store.registerAsset({
      id: 'asset-1',
      name: 'guitar.wav',
      duration: 10,
      sampleRate: 44100,
      channels: 1,
      peaks: new Float32Array(20),
    });

    const clip = createTimelineClip({
      id: 'clip-1',
      assetId: 'asset-1',
      trackId: 'track-1',
      name: 'Guitar',
      startTime: 2,
      sourceOffset: 0,
      duration: 6,
      color: '#4ECDC4',
    });

    store.addClip(clip);
    expect(useTimelineStore.getState().clips).toHaveLength(1);

    useTimelineStore.getState().moveClip('clip-1', 'track-2', 4);
    expect(useTimelineStore.getState().clips[0]?.trackId).toBe('track-2');
    expect(useTimelineStore.getState().clips[0]?.startTime).toBe(4);

    useTimelineStore.getState().trimClip('clip-1', 1, 4, 5);
    const trimmed = useTimelineStore.getState().clips[0];
    expect(trimmed?.sourceOffset).toBe(1);
    expect(trimmed?.duration).toBe(4);
    expect(trimmed?.startTime).toBe(5);

    const splitResult = useTimelineStore.getState().splitClip('clip-1', 7);
    expect(splitResult).not.toBeNull();
    expect(useTimelineStore.getState().clips).toHaveLength(2);
    expect(splitResult?.[0].duration).toBe(2);
    expect(splitResult?.[1].sourceOffset).toBe(3);
    expect(splitResult?.[1].duration).toBe(2);

    const duplicated = useTimelineStore.getState().duplicateClip('clip-1');
    expect(duplicated).not.toBeNull();
    expect(useTimelineStore.getState().clips).toHaveLength(3);

    useTimelineStore.getState().removeClip('clip-1');
    expect(useTimelineStore.getState().clips).toHaveLength(2);
  });

  it('manages zoom, loop toggle, and playback range', () => {
    const store = useTimelineStore.getState();
    store.setZoom(150);
    expect(useTimelineStore.getState().timeline.zoomLevel).toBe(150);

    store.setPlaybackRange({ startTime: 4, endTime: 1 });
    expect(useTimelineStore.getState().playbackRange).toEqual({
      startTime: 1,
      endTime: 4,
    });

    store.toggleLoop();
    expect(useTimelineStore.getState().loopRegion?.enabled).toBe(true);
    expect(useTimelineStore.getState().loopRegion?.startTime).toBe(1);
    expect(useTimelineStore.getState().loopRegion?.endTime).toBe(4);

    store.toggleLoop();
    expect(useTimelineStore.getState().loopRegion?.enabled).toBe(false);
  });
});
