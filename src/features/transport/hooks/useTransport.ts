/**
 * React hook bridging the imperative `PlaybackEngine` with the transport, timeline,
 * and track Zustand stores to expose reactive state and transport commands.
 */
import { useCallback, useEffect } from 'react';

import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { PlaybackEngine } from '../engine/PlaybackEngine';
import { useTransportStore } from '../stores/useTransportStore';

/**
 * Subscribes to the singleton `PlaybackEngine` and returns reactive transport state,
 * timeline metadata, and playback/seeking actions.
 *
 * Store time updates are throttled (~60 ms / ~15 Hz) during playback to limit React
 * re-renders; callers needing 60 fps updates can use the returned `subscribeToTime`.
 */
export function useTransport() {
  const state = useTransportStore((s) => s.state);
  const currentTime = useTransportStore((s) => s.currentTime);
  const masterVolume = useTransportStore((s) => s.masterVolume);
  const isMasterMuted = useTransportStore((s) => s.isMasterMuted);
  const setTransportState = useTransportStore((s) => s.setState);
  const setCurrentTime = useTransportStore((s) => s.setCurrentTime);
  const setMasterVolume = useTransportStore((s) => s.setMasterVolume);
  const toggleMasterMute = useTransportStore((s) => s.toggleMasterMute);

  const loopRegion = useTimelineStore((s) => s.loopRegion);
  const playbackRange = useTimelineStore((s) => s.playbackRange);
  const toggleLoop = useTimelineStore((s) => s.toggleLoop);
  const setPlayheadTime = useTimelineStore((s) => s.setPlayheadTime);
  const getProjectDuration = useTimelineStore((s) => s.getProjectDuration);
  const timeFormat = useTimelineStore((s) => s.timeline.timeFormat);
  const setTimeFormat = useTimelineStore((s) => s.setTimeFormat);
  const bpm = useTimelineStore((s) => s.timeline.bpm);
  const beatsPerBar = useTimelineStore((s) => s.timeline.timeSignature[0]);

  const playbackEngine = PlaybackEngine.getInstance();

  useEffect(() => {
    const unsubState = playbackEngine.onStateChange((nextState) => {
      setTransportState(nextState);
    });

    let lastStoreSync = 0;
    const unsubTime = playbackEngine.onTimeUpdate((time) => {
      const now = performance.now();
      // Throttle store updates (~15Hz) while Playhead receives 60fps direct DOM sync
      if (now - lastStoreSync >= 60 || playbackEngine.getState() !== 'playing') {
        lastStoreSync = now;
        setCurrentTime(time);
      }
    });

    const unsubEnded = playbackEngine.onEnded(() => {
      setPlayheadTime(playbackEngine.getCurrentTime());
      setCurrentTime(playbackEngine.getCurrentTime());
    });

    return () => {
      unsubState();
      unsubTime();
      unsubEnded();
    };
  }, [playbackEngine, setCurrentTime, setPlayheadTime, setTransportState]);

  // Read fresh store snapshots imperatively at schedule time to avoid stale closures.
  const buildScheduleInput = useCallback(() => {
    const trackState = useTrackStore.getState();
    const timelineState = useTimelineStore.getState();
    return {
      tracks: trackState.tracks,
      clips: timelineState.clips,
      loopRegion: timelineState.loopRegion,
      playbackRange: timelineState.playbackRange,
    };
  }, []);

  const play = useCallback(
    async (startTime?: number) => {
      const targetTime =
        startTime !== undefined ? startTime : useTimelineStore.getState().playheadTime;
      await playbackEngine.play(buildScheduleInput(), targetTime, 'playing');
    },
    [buildScheduleInput, playbackEngine],
  );

  const pause = useCallback(() => {
    const pausedTime = playbackEngine.pause();
    setPlayheadTime(pausedTime);
    setCurrentTime(pausedTime);
  }, [playbackEngine, setCurrentTime, setPlayheadTime]);

  const togglePlayPause = useCallback(async () => {
    if (playbackEngine.getState() === 'playing') {
      pause();
    } else {
      await play();
    }
  }, [pause, play, playbackEngine]);

  const stop = useCallback(() => {
    playbackEngine.stop();
    setPlayheadTime(0);
    setCurrentTime(0);
  }, [playbackEngine, setCurrentTime, setPlayheadTime]);

  const seek = useCallback(
    async (time: number) => {
      const clamped = Math.max(0, time);
      setPlayheadTime(clamped);
      setCurrentTime(clamped);
      await playbackEngine.seek(clamped, buildScheduleInput());
    },
    [buildScheduleInput, playbackEngine, setCurrentTime, setPlayheadTime],
  );

  const returnToStart = useCallback(async () => {
    await seek(0);
  }, [seek]);

  const rewind = useCallback(
    async (seconds = 5) => {
      await seek(Math.max(0, playbackEngine.getCurrentTime() - seconds));
    },
    [playbackEngine, seek],
  );

  const fastForward = useCallback(
    async (seconds = 5) => {
      await seek(playbackEngine.getCurrentTime() + seconds);
    },
    [playbackEngine, seek],
  );

  const subscribeToTime = useCallback(
    (listener: (time: number) => void) => playbackEngine.onTimeUpdate(listener),
    [playbackEngine],
  );

  const toggleTimeFormat = useCallback(() => {
    setTimeFormat(timeFormat === 'time' ? 'bars' : 'time');
  }, [setTimeFormat, timeFormat]);

  return {
    state,
    currentTime,
    duration: getProjectDuration(),
    loopRegion,
    playbackRange,
    masterVolume,
    isMasterMuted,
    timeFormat,
    bpm,
    beatsPerBar,
    play,
    pause,
    togglePlayPause,
    stop,
    seek,
    returnToStart,
    rewind,
    fastForward,
    toggleLoop,
    setMasterVolume,
    toggleMasterMute,
    toggleTimeFormat,
    subscribeToTime,
  };
}
