/**
 * React hook orchestrating end-to-end multitrack overdub recording across `RecordingEngine`,
 * `PlaybackEngine`, `AudioEngine`, and the recording/track/timeline Zustand stores.
 */
import { useCallback, useEffect, useRef } from 'react';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import { computePeakEnvelope, createTimelineClip } from '../../timeline/types';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { PlaybackEngine } from '../../transport/engine/PlaybackEngine';
import { RecordingEngine } from '../engine/RecordingEngine';
import { useRecordingStore } from '../stores/useRecordingStore';

/**
 * Exposes recording session state, monitoring/latency controls, and start/stop/cancel/toggle
 * actions that coordinate armed-track selection, overdub playback, waveform peak generation,
 * and take placement (`layer`, `overwrite`, or `new-track`) on the timeline.
 */
export function useRecording() {
  const status = useRecordingStore((s) => s.status);
  const activeTrackId = useRecordingStore((s) => s.activeTrackId);
  const startTime = useRecordingStore((s) => s.startTime);
  const elapsedSeconds = useRecordingStore((s) => s.elapsedSeconds);
  const monitoringEnabled = useRecordingStore((s) => s.monitoringEnabled);
  const monitoringVolume = useRecordingStore((s) => s.monitoringVolume);
  const latencyOffsetMs = useRecordingStore((s) => s.latencyOffsetMs);
  const takeMode = useRecordingStore((s) => s.takeMode);
  const error = useRecordingStore((s) => s.error);

  const setRecordingActive = useRecordingStore((s) => s.setRecordingActive);
  const setElapsedSeconds = useRecordingStore((s) => s.setElapsedSeconds);
  const setProcessing = useRecordingStore((s) => s.setProcessing);
  const setIdle = useRecordingStore((s) => s.setIdle);
  const setError = useRecordingStore((s) => s.setError);
  const setMonitoringEnabledStore = useRecordingStore((s) => s.setMonitoringEnabled);
  const setMonitoringVolumeStore = useRecordingStore((s) => s.setMonitoringVolume);
  const setLatencyOffsetMsStore = useRecordingStore((s) => s.setLatencyOffsetMs);
  const setTakeMode = useRecordingStore((s) => s.setTakeMode);
  const incrementTakeCounter = useRecordingStore((s) => s.incrementTakeCounter);

  const timerRef = useRef<number | null>(null);
  const startedAtMsRef = useRef<number>(0);

  const recordingEngine = RecordingEngine.getInstance();
  const playbackEngine = PlaybackEngine.getInstance();

  const stopElapsedTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Ensure the elapsed-time polling interval is cleared if the hook owner unmounts mid-recording.
  useEffect(() => {
    return () => {
      stopElapsedTimer();
    };
  }, [stopElapsedTimer]);

  const setMonitoringEnabled = useCallback(
    (enabled: boolean) => {
      setMonitoringEnabledStore(enabled);
      recordingEngine.setMonitoringEnabled(enabled);
    },
    [recordingEngine, setMonitoringEnabledStore],
  );

  const setMonitoringVolume = useCallback(
    (volume: number) => {
      setMonitoringVolumeStore(volume);
      recordingEngine.setMonitoringVolume(volume);
    },
    [recordingEngine, setMonitoringVolumeStore],
  );

  const setLatencyOffsetMs = useCallback(
    (ms: number) => {
      setLatencyOffsetMsStore(ms);
      recordingEngine.setLatencyOffsetMs(ms);
    },
    [recordingEngine, setLatencyOffsetMsStore],
  );

  const startRecording = useCallback(async () => {
    if (recordingEngine.getIsRecording()) {
      return;
    }

    // Read fresh store snapshots imperatively so callbacks do not depend on high-frequency timeline state.
    const trackStore = useTrackStore.getState();
    const timelineStore = useTimelineStore.getState();

    // Use armed track, or fall back to selected/first track, or create one
    let armedTrack = trackStore.tracks.find((t) => t.recordArm);
    if (!armedTrack) {
      const fallbackId =
        trackStore.selectedTrackId ?? trackStore.tracks[0]?.id ?? trackStore.addTrack();
      trackStore.armTrackForRecording(fallbackId);
      armedTrack = useTrackStore.getState().tracks.find((t) => t.id === fallbackId);
    }

    if (!armedTrack) {
      setError('No track available for recording.');
      return;
    }

    const recordStartTime = timelineStore.playheadTime;

    try {
      await recordingEngine.startRecording({
        trackId: armedTrack.id,
        startTime: recordStartTime,
        monitoringEnabled,
        monitoringVolume,
        latencyOffsetMs,
      });

      // Overdub: play existing clips in sync while recording
      await playbackEngine.play(
        {
          tracks: useTrackStore.getState().tracks,
          clips: timelineStore.clips,
          loopRegion: timelineStore.loopRegion,
          playbackRange: timelineStore.playbackRange,
        },
        recordStartTime,
        'recording',
      );

      setRecordingActive(armedTrack.id, recordStartTime);
      startedAtMsRef.current = Date.now();
      stopElapsedTimer();
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((Date.now() - startedAtMsRef.current) / 1000);
      }, 100);
    } catch (recError) {
      // Roll back the MediaRecorder/microphone lease if overdub playback or capture setup fails.
      recordingEngine.cancelRecording();
      setError(
        recError instanceof Error ? recError.message : 'Unable to start recording.',
      );
    }
  }, [
    latencyOffsetMs,
    monitoringEnabled,
    monitoringVolume,
    playbackEngine,
    recordingEngine,
    setElapsedSeconds,
    setError,
    setRecordingActive,
    stopElapsedTimer,
  ]);

  const stopRecording = useCallback(async () => {
    if (!recordingEngine.getIsRecording()) {
      return null;
    }

    stopElapsedTimer();
    setProcessing();
    playbackEngine.pause();

    try {
      const result = await recordingEngine.stopRecording();
      if (!result) {
        setIdle();
        return null;
      }

      const takeNumber = incrementTakeCounter();
      const trackStore = useTrackStore.getState();
      const timelineStore = useTimelineStore.getState();

      // Apply the configured take mode before inserting the newly recorded clip.
      let targetTrackId = result.trackId;
      if (takeMode === 'new-track') {
        const sourceTrack = trackStore.tracks.find((t) => t.id === result.trackId);
        targetTrackId = trackStore.addTrack({
          name: `Take ${takeNumber}`,
          tuningConfigId: sourceTrack?.tuningConfigId ?? null,
        });
      } else if (takeMode === 'overwrite') {
        const recEnd = result.startTime + result.duration;
        const overlappingIds = timelineStore.clips
          .filter(
            (c) =>
              c.trackId === targetTrackId &&
              c.startTime < recEnd &&
              c.startTime + c.duration > result.startTime,
          )
          .map((c) => c.id);
        if (overlappingIds.length > 0) {
          timelineStore.removeClips(overlappingIds);
        }
      }

      const targetTrack = useTrackStore
        .getState()
        .tracks.find((t) => t.id === targetTrackId);
      const assetId = `rec-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const clipName = `${targetTrack?.name ?? 'Recording'} #${takeNumber}`;

      // Cache the decoded buffer in AudioEngine for immediate playback and precompute waveform peaks for rendering.
      AudioEngine.getInstance().cacheDecodedBuffer(assetId, clipName, result.buffer);
      const peaks = computePeakEnvelope(result.buffer);

      timelineStore.registerAsset({
        id: assetId,
        name: clipName,
        duration: result.duration,
        sampleRate: result.buffer.sampleRate,
        channels: result.buffer.numberOfChannels,
        peaks,
        blob: result.blob,
      });

      const clip = createTimelineClip({
        assetId,
        trackId: targetTrackId,
        name: clipName,
        startTime: result.startTime,
        sourceOffset: 0,
        duration: result.duration,
        color: targetTrack?.color ?? '#FF6B6B',
      });

      timelineStore.addClip(clip);
      timelineStore.selectClips([clip.id]);
      timelineStore.setPlayheadTime(result.startTime + result.duration);

      setIdle();
      return clip;
    } catch (stopError) {
      setError(
        stopError instanceof Error ? stopError.message : 'Failed to finalize recording.',
      );
      return null;
    }
  }, [
    incrementTakeCounter,
    playbackEngine,
    recordingEngine,
    setError,
    setIdle,
    setProcessing,
    stopElapsedTimer,
    takeMode,
  ]);

  const cancelRecording = useCallback(() => {
    stopElapsedTimer();
    recordingEngine.cancelRecording();
    playbackEngine.pause();
    setIdle();
  }, [playbackEngine, recordingEngine, setIdle, stopElapsedTimer]);

  const toggleRecording = useCallback(async () => {
    // Ignore toggles while `'processing'` so a take cannot be interrupted mid-decode.
    if (status === 'recording') {
      await stopRecording();
    } else if (status === 'idle' || status === 'error') {
      await startRecording();
    }
  }, [startRecording, status, stopRecording]);

  return {
    status,
    isRecording: status === 'recording',
    isProcessing: status === 'processing',
    activeTrackId,
    startTime,
    elapsedSeconds,
    monitoringEnabled,
    monitoringVolume,
    latencyOffsetMs,
    takeMode,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
    toggleRecording,
    setMonitoringEnabled,
    setMonitoringVolume,
    setLatencyOffsetMs,
    setTakeMode,
  };
}
