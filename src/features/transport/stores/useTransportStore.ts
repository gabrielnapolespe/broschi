/**
 * Zustand store holding UI-facing transport state and master output controls,
 * synchronized with the singleton AudioEngine master gain node.
 */
import { create } from 'zustand';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import type { TransportState } from '../types';

/** State shape and actions exposed by `useTransportStore`. */
export interface TransportStoreState {
  state: TransportState;
  /** Last synced playhead position in seconds (throttled during playback). */
  currentTime: number;
  /** Linear master output volume in the range 0..1. */
  masterVolume: number;
  isMasterMuted: boolean;

  setState: (state: TransportState) => void;
  /** Updates the stored playhead position in seconds, clamping non-finite or negative inputs to 0. */
  setCurrentTime: (time: number) => void;
  /** Sets linear master volume (0..1), updates AudioEngine, and auto-mutes when set to 0. */
  setMasterVolume: (volume: number) => void;
  toggleMasterMute: () => void;
  setMasterMuted: (muted: boolean) => void;
  /** Resets transport state to `'stopped'` and rewinds stored time to 0 without altering master volume. */
  resetTransport: () => void;
}

/** Global Zustand store for transport playback status and master output volume/mute state. */
export const useTransportStore = create<TransportStoreState>((set, get) => ({
  state: 'stopped',
  currentTime: 0,
  masterVolume: 1,
  isMasterMuted: false,

  setState: (state) => {
    set({ state });
  },

  setCurrentTime: (time) => {
    set({ currentTime: Math.max(0, Number.isFinite(time) ? time : 0) });
  },

  setMasterVolume: (volume) => {
    // Clamp to valid linear gain bounds (0..1) and fall back to unity gain on non-finite input.
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    AudioEngine.getInstance().setMasterVolume(clamped);
    set({
      masterVolume: clamped,
      isMasterMuted: clamped === 0 ? true : false,
    });
  },

  toggleMasterMute: () => {
    const nextMuted = !get().isMasterMuted;
    AudioEngine.getInstance().setMasterMuted(nextMuted);
    set({ isMasterMuted: nextMuted });
  },

  setMasterMuted: (muted) => {
    AudioEngine.getInstance().setMasterMuted(muted);
    set({ isMasterMuted: muted });
  },

  resetTransport: () => {
    set({
      state: 'stopped',
      currentTime: 0,
    });
  },
}));
