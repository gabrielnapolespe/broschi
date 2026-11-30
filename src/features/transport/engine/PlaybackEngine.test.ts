/**
 * Unit tests for `PlaybackEngine`, verifying transport state transitions,
 * sample-accurate clip scheduling with mid-clip offsets, solo/mute filtering,
 * playback range clamping, and synchronized multitrack startup.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { createTimelineClip } from '../../timeline/types';
import { createTrack } from '../../tracks/types';
import { PlaybackEngine } from './PlaybackEngine';

/** Recorded arguments from mocked `AudioBufferSourceNode.start(when, offset, duration)` calls. */
interface StartedCall {
  when: number;
  offset: number;
  duration: number;
}

describe('PlaybackEngine', () => {
  let startedCalls: StartedCall[];
  let stoppedCount: number;

  beforeEach(async () => {
    startedCalls = [];
    stoppedCount = 0;

    // Minimal deterministic AudioContext double anchored at currentTime = 10 s.
    class PlaybackMockAudioContext {
      state: AudioContextState = 'running';
      currentTime = 10;
      sampleRate = 44100;
      destination = { connect: () => undefined, disconnect: () => undefined };

      createGain() {
        return {
          gain: {
            value: 1,
            setTargetAtTime: function (v: number) {
              this.value = v;
            },
          },
          connect: () => undefined,
          disconnect: () => undefined,
        };
      }

      createBufferSource() {
        return {
          buffer: null as AudioBuffer | null,
          connect: () => undefined,
          disconnect: () => undefined,
          start: (when = 0, offset = 0, duration = 0) => {
            startedCalls.push({ when, offset, duration });
          },
          stop: () => {
            stoppedCount += 1;
          },
        };
      }

      async resume() {}
      async suspend() {}
      async close() {}
    }

    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: PlaybackMockAudioContext,
    });

    AudioEngine.resetInstance();
    PlaybackEngine.resetInstance();
    await AudioEngine.initialize();
  });

  afterEach(() => {
    PlaybackEngine.resetInstance();
    AudioEngine.resetInstance();
  });

  /** Registers a stub decoded `AudioBuffer` of the given duration (seconds) in `AudioEngine`. */
  function registerFakeBuffer(assetId: string, duration = 10) {
    const fakeBuffer = {
      duration,
      sampleRate: 44100,
      length: duration * 44100,
      numberOfChannels: 1,
      getChannelData: () => new Float32Array(16),
    } as unknown as AudioBuffer;

    AudioEngine.getInstance().cacheDecodedBuffer(assetId, assetId, fakeBuffer);
  }

  it('transitions cleanly through stopped → playing → paused → stopped', async () => {
    const playback = PlaybackEngine.getInstance();
    const states: string[] = [];
    playback.onStateChange((s) => states.push(s));

    registerFakeBuffer('asset-1', 8);
    const track = createTrack('Guitar', 0);
    const clip = createTimelineClip({
      assetId: 'asset-1',
      trackId: track.id,
      name: 'Clip 1',
      startTime: 2,
      sourceOffset: 0.5,
      duration: 4,
      color: track.color,
    });

    await playback.play(
      { tracks: [track], clips: [clip], loopRegion: null, playbackRange: null },
      0,
    );

    expect(playback.getState()).toBe('playing');
    expect(startedCalls).toHaveLength(1);
    expect(startedCalls[0]?.when).toBeCloseTo(12); // currentTime(10) + startTime(2)
    expect(startedCalls[0]?.offset).toBeCloseTo(0.5);
    expect(startedCalls[0]?.duration).toBeCloseTo(4);

    playback.pause();
    expect(playback.getState()).toBe('paused');
    expect(stoppedCount).toBe(1);

    playback.stop();
    expect(playback.getState()).toBe('stopped');
    expect(playback.getCurrentTime()).toBe(0);
    expect(states).toEqual(['playing', 'paused', 'stopped']);
  });

  it('schedules mid-clip seek with correct sourceOffset and respects mute/solo', async () => {
    const playback = PlaybackEngine.getInstance();
    registerFakeBuffer('a1', 10);
    registerFakeBuffer('a2', 10);

    const t1 = { ...createTrack('Solo Track', 0), solo: true };
    const t2 = createTrack('Muted By Solo', 1);

    const c1 = createTimelineClip({
      assetId: 'a1',
      trackId: t1.id,
      name: 'Solo Clip',
      startTime: 1,
      sourceOffset: 0,
      duration: 6,
      color: t1.color,
    });
    const c2 = createTimelineClip({
      assetId: 'a2',
      trackId: t2.id,
      name: 'Other Clip',
      startTime: 1,
      sourceOffset: 0,
      duration: 6,
      color: t2.color,
    });

    await playback.play(
      {
        tracks: [t1, t2],
        clips: [c1, c2],
        loopRegion: null,
        playbackRange: { startTime: 2, endTime: 5 },
      },
      3,
    );

    // Only solo track's clip should schedule; clipped to [3, 5] => duration 2, offset 2
    expect(startedCalls).toHaveLength(1);
    expect(startedCalls[0]?.when).toBeCloseTo(10);
    expect(startedCalls[0]?.offset).toBeCloseTo(2);
    expect(startedCalls[0]?.duration).toBeCloseTo(2);
  });

  it('schedules 10 tracks simultaneously in sync', async () => {
    const playback = PlaybackEngine.getInstance();
    const tracks = Array.from({ length: 10 }, (_, idx) => createTrack(`Track ${idx + 1}`, idx));
    const clips = tracks.map((t, idx) => {
      registerFakeBuffer(`asset-${idx}`, 5);
      return createTimelineClip({
        assetId: `asset-${idx}`,
        trackId: t.id,
        name: `Clip ${idx}`,
        startTime: 0,
        duration: 5,
        color: t.color,
      });
    });

    const timeCb = vi.fn();
    playback.onTimeUpdate(timeCb);

    await playback.play(
      { tracks, clips, loopRegion: null, playbackRange: null },
      0,
    );

    expect(startedCalls).toHaveLength(10);
    for (const call of startedCalls) {
      expect(call.when).toBeCloseTo(10);
    }
    expect(timeCb).toHaveBeenCalledWith(0);
  });
});
