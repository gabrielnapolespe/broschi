/**
 * Zustand store holding UI-facing recording session status, elapsed timer,
 * input monitoring preferences, latency offset calibration, and take numbering.
 */
import { create } from 'zustand';

import type { RecordingStatus, RecordingTakeMode } from '../types';

/** State and actions managed by `useRecordingStore`. */
export interface RecordingStoreState {
  status: RecordingStatus;
  activeTrackId: string | null;
  /** Timeline start time of the active or most recent recording, in seconds. */
  startTime: number;
  /** Live elapsed duration of the active capture, in seconds. */
  elapsedSeconds: number;
  monitoringEnabled: boolean;
  /** Linear input monitoring volume in the range `0..1`. */
  monitoringVolume: number;
  /** Manual latency compensation offset in milliseconds. */
  latencyOffsetMs: number;
  takeMode: RecordingTakeMode;
  takeCounter: number;
  error: string | null;

  /** Transitions the store into active recording for `trackId` starting at `startTime` (seconds). */
  setRecordingActive: (trackId: string, startTime: number) => void;
  /** Updates the elapsed recording timer in seconds (clamped to `>= 0`). */
  setElapsedSeconds: (seconds: number) => void;
  /** Transitions status to `'processing'` while the captured blob is being decoded and saved. */
  setProcessing: () => void;
  /** Resets transient session state back to `'idle'`. */
  setIdle: () => void;
  /** Records a recording error message, or clears the error back to `'idle'` when `null`. */
  setError: (error: string | null) => void;
  setMonitoringEnabled: (enabled: boolean) => void;
  /** Sets monitoring gain, clamped to `0..1`. */
  setMonitoringVolume: (volume: number) => void;
  /** Sets the manual latency calibration offset in milliseconds (non-finite inputs fall back to `0`). */
  setLatencyOffsetMs: (ms: number) => void;
  setTakeMode: (mode: RecordingTakeMode) => void;
  /** Monotonically increments and returns the next 1-based take number for clip naming. */
  incrementTakeCounter: () => number;
}

/** Shared Zustand store synchronizing recording settings and status across UI controls and hooks. */
export const useRecordingStore = create<RecordingStoreState>((set, get) => ({
  status: 'idle',
  activeTrackId: null,
  startTime: 0,
  elapsedSeconds: 0,
  monitoringEnabled: false,
  monitoringVolume: 0.5,
  latencyOffsetMs: 0,
  takeMode: 'layer',
  takeCounter: 0,
  error: null,

  setRecordingActive: (trackId, startTime) => {
    set({
      status: 'recording',
      activeTrackId: trackId,
      startTime,
      elapsedSeconds: 0,
      error: null,
    });
  },

  setElapsedSeconds: (elapsedSeconds) => {
    set({ elapsedSeconds: Math.max(0, elapsedSeconds) });
  },

  setProcessing: () => {
    set({ status: 'processing' });
  },

  setIdle: () => {
    set({
      status: 'idle',
      activeTrackId: null,
      elapsedSeconds: 0,
    });
  },

  setError: (error) => {
    set({
      status: error ? 'error' : 'idle',
      activeTrackId: null,
      elapsedSeconds: 0,
      error,
    });
  },

  setMonitoringEnabled: (monitoringEnabled) => {
    set({ monitoringEnabled });
  },

  setMonitoringVolume: (monitoringVolume) => {
    set({ monitoringVolume: Math.max(0, Math.min(1, monitoringVolume)) });
  },

  setLatencyOffsetMs: (latencyOffsetMs) => {
    set({ latencyOffsetMs: Number.isFinite(latencyOffsetMs) ? latencyOffsetMs : 0 });
  },

  setTakeMode: (takeMode) => {
    set({ takeMode });
  },

  incrementTakeCounter: () => {
    const next = get().takeCounter + 1;
    set({ takeCounter: next });
    return next;
  },
}));
