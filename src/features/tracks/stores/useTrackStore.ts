/**
 * Zustand store managing multitrack metadata, selection, mixer controls,
 * localStorage persistence, and gain synchronization with `AudioEngine`.
 */
import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import type { AudioTrack, TrackColor, TrackControls } from '../types';
import {
  clampVolume,
  createTrack,
  generateNextTrackName,
  resolveTrackGain,
  TRACK_COLORS,
  validateTrackName,
} from '../types';

/** Optional parameters accepted when creating a new track. */
export interface AddTrackInput {
  name?: string;
  colorIndex?: number;
  tuningConfigId?: string | null;
}

/** Partial set of editable fields for an existing track. */
export interface UpdateTrackInput {
  name?: string;
  color?: TrackColor;
  /** Linear gain in the 0–1 range (clamped on write). */
  volume?: number;
  mute?: boolean;
  solo?: boolean;
  recordArm?: boolean;
  selected?: boolean;
  tuningConfigId?: string | null;
}

/** Public state and actions exposed by {@link useTrackStore}. */
export interface TrackStoreState {
  tracks: AudioTrack[];
  selectedTrackId: string | null;
  /** Monotonic counter incremented on explicit track selection to trigger workspace tuner sync. */
  selectionVersion: number;
  colorIndexCounter: number;

  // Actions
  addTrack: (input?: AddTrackInput) => string;
  removeTrack: (id: string) => void;
  updateTrack: (id: string, updates: UpdateTrackInput) => void;
  reorderTracks: (fromIndex: number, toIndex: number) => void;
  selectTrack: (id: string | null) => void;
  getSelectedTrack: () => AudioTrack | null;
  getTrackCount: () => number;
  updateTrackControls: (trackId: string, controls: Partial<TrackControls>) => void;
  armTrackForRecording: (trackId: string) => void;
  disarmAllTracks: () => void;
  syncTrackGains: () => void;
  setTracks: (tracks: AudioTrack[], selectedTrackId?: string | null) => void;
}

interface PersistedTrackRecord {
  id: string;
  name: string;
  color: TrackColor;
  volume: number;
  tuningConfigId?: string | null;
}

interface PersistedTrackState {
  tracks: PersistedTrackRecord[];
  selectedTrackId?: string | null;
  colorIndexCounter: number;
}

// Pushes resolved mute/solo gains to Web Audio once the AudioContext is active.
function applyGainsToEngine(tracks: AudioTrack[]): void {
  const engine = AudioEngine.getInstance();
  if (!engine.getContextSync()) {
    return;
  }
  const anySoloed = tracks.some((t) => t.solo);
  for (const track of tracks) {
    engine.setTrackGain(track.id, resolveTrackGain(track, anySoloed));
  }
}

// Validates persisted JSON envelope shape and silently tolerates storage quota or access failures.
function createPersistedStorage(): PersistStorage<PersistedTrackState> {
  return {
    getItem: async (name) => {
      try {
        const rawValue = window.localStorage.getItem(name);
        if (rawValue === null) {
          return null;
        }
        const parsedValue: unknown = JSON.parse(rawValue);
        if (typeof parsedValue !== 'object' || parsedValue === null) {
          return null;
        }
        const candidate = parsedValue as Record<string, unknown>;
        if (
          typeof candidate.version !== 'number' ||
          typeof candidate.state !== 'object' ||
          candidate.state === null
        ) {
          return null;
        }
        return { state: candidate.state as PersistedTrackState, version: candidate.version };
      } catch {
        return null;
      }
    },
    setItem: async (name, newValue) => {
      try {
        window.localStorage.setItem(name, JSON.stringify(newValue));
      } catch {
        // Ignore storage errors
      }
    },
    removeItem: async (name) => {
      try {
        window.localStorage.removeItem(name);
      } catch {
        // Ignore storage errors
      }
    },
  };
}

/**
 * Persisted Zustand store for project tracks and mixer state.
 * Ephemeral session flags (mute, solo, recordArm, selected) are excluded from storage.
 */
export const useTrackStore = create<TrackStoreState>()(
  persist<TrackStoreState, [], [], PersistedTrackState>(
    (set, get) => ({
      tracks: [],
      selectedTrackId: null,
      selectionVersion: 0,
      colorIndexCounter: 0,

      addTrack: (input = {}) => {
        const state = get();
        const name = input.name ?? generateNextTrackName(state.tracks);
        const colorIndex = input.colorIndex ?? state.colorIndexCounter;
        const tuningConfigId = input.tuningConfigId ?? null;

        const validationError = validateTrackName(name, state.tracks);
        if (validationError) {
          throw new Error(validationError);
        }

        const newTrack = { ...createTrack(name, colorIndex, tuningConfigId), selected: true };
        const newTracks = [
          ...state.tracks.map((t) => ({ ...t, selected: false })),
          newTrack,
        ];

        set({
          tracks: newTracks,
          selectedTrackId: newTrack.id,
          selectionVersion: state.selectionVersion + 1,
          colorIndexCounter: (colorIndex + 1) % TRACK_COLORS.length,
        });

        applyGainsToEngine(newTracks);
        return newTrack.id;
      },

      removeTrack: (id) => {
        const state = get();
        const trackToRemove = state.tracks.find((t) => t.id === id);
        if (!trackToRemove) {
          return;
        }

        // Don't allow removing the last track
        if (state.tracks.length <= 1) {
          return;
        }

        const removedIndex = state.tracks.findIndex((t) => t.id === id);
        const filtered = state.tracks.filter((t) => t.id !== id);
        let newSelectedId = state.selectedTrackId;

        if (state.selectedTrackId === id) {
          newSelectedId =
            filtered[Math.max(0, removedIndex - 1)]?.id ?? filtered[0]?.id ?? null;
        }

        const newTracks = filtered.map((t) => ({
          ...t,
          selected: t.id === newSelectedId,
        }));

        AudioEngine.getInstance().removeTrackGain(id);
        set({ tracks: newTracks, selectedTrackId: newSelectedId });
        applyGainsToEngine(newTracks);
      },

      updateTrack: (id, updates) => {
        const state = get();
        const existingTrack = state.tracks.find((t) => t.id === id);
        if (!existingTrack) {
          return;
        }

        if (updates.name !== undefined) {
          const validationError = validateTrackName(updates.name, state.tracks, id);
          if (validationError) {
            throw new Error(validationError);
          }
        }

        const nextVolume =
          updates.volume !== undefined ? clampVolume(updates.volume) : existingTrack.volume;

        const updatedTrack: AudioTrack = {
          ...existingTrack,
          ...updates,
          id: existingTrack.id,
          volume: nextVolume,
        };

        const newTracks = state.tracks.map((t) => (t.id === id ? updatedTrack : t));
        set({ tracks: newTracks });
        applyGainsToEngine(newTracks);
      },

      reorderTracks: (fromIndex, toIndex) => {
        const state = get();
        if (
          fromIndex < 0 ||
          fromIndex >= state.tracks.length ||
          toIndex < 0 ||
          toIndex >= state.tracks.length ||
          fromIndex === toIndex
        ) {
          return;
        }

        const newTracks = [...state.tracks];
        const removed = newTracks.splice(fromIndex, 1)[0];
        if (removed) {
          newTracks.splice(toIndex, 0, removed);
          set({ tracks: newTracks });
        }
      },

      selectTrack: (id) => {
        const state = get();
        if (id !== null && !state.tracks.some((t) => t.id === id)) {
          return;
        }
        const newTracks = state.tracks.map((t) => ({
          ...t,
          selected: t.id === id,
        }));
        set({
          tracks: newTracks,
          selectedTrackId: id,
          selectionVersion: id !== null ? state.selectionVersion + 1 : state.selectionVersion,
        });
      },

      getSelectedTrack: () => {
        const state = get();
        if (!state.selectedTrackId) {
          return null;
        }
        return state.tracks.find((t) => t.id === state.selectedTrackId) ?? null;
      },

      getTrackCount: () => {
        return get().tracks.length;
      },

      updateTrackControls: (trackId, controls) => {
        const state = get();
        const existingTrack = state.tracks.find((t) => t.id === trackId);
        if (!existingTrack) {
          return;
        }

        const nextMute = controls.mute !== undefined ? controls.mute : existingTrack.mute;
        let nextSolo = controls.solo !== undefined ? controls.solo : existingTrack.solo;

        // Solo and mute are mutually exclusive on the same track
        let finalMute = nextMute;
        if (controls.solo === true) {
          finalMute = false;
        } else if (controls.mute === true) {
          nextSolo = false;
        }

        const updatedTrack: AudioTrack = {
          ...existingTrack,
          volume:
            controls.volume !== undefined ? clampVolume(controls.volume) : existingTrack.volume,
          mute: finalMute,
          solo: nextSolo,
          recordArm:
            controls.recordArm !== undefined ? controls.recordArm : existingTrack.recordArm,
          selected:
            controls.selected !== undefined ? controls.selected : existingTrack.selected,
        };

        const newTracks = state.tracks.map((t) => (t.id === trackId ? updatedTrack : t));
        set({ tracks: newTracks });
        applyGainsToEngine(newTracks);
      },

      armTrackForRecording: (trackId) => {
        const state = get();
        const newTracks = state.tracks.map((t) => ({
          ...t,
          recordArm: t.id === trackId,
        }));
        set({ tracks: newTracks });
      },

      disarmAllTracks: () => {
        const state = get();
        const newTracks = state.tracks.map((t) => ({
          ...t,
          recordArm: false,
        }));
        set({ tracks: newTracks });
      },

      syncTrackGains: () => {
        applyGainsToEngine(get().tracks);
      },

      setTracks: (tracks, selectedTrackId) => {
        const nextSelectedId =
          selectedTrackId !== undefined ? selectedTrackId : (tracks[0]?.id ?? null);
        const normalized = tracks.map((t) => ({
          ...t,
          selected: t.id === nextSelectedId,
        }));
        set({ tracks: normalized, selectedTrackId: nextSelectedId });
        applyGainsToEngine(normalized);
      },
    }),
    {
      name: 'audio-editor:tracks',
      version: 2,
      storage: createPersistedStorage(),
      // Only persist durable track metadata; omit ephemeral mixer flags and clips.
      partialize: (state) => ({
        tracks: state.tracks.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color,
          volume: t.volume,
          tuningConfigId: t.tuningConfigId,
        })),
        colorIndexCounter: state.colorIndexCounter,
      }),
      // Rehydrate persisted tracks with safe defaults for ephemeral fields and empty clip lists.
      merge: (persistedState, currentState) => {
        try {
          const persisted = persistedState as unknown as PersistedTrackState | null;
          if (!persisted || !Array.isArray(persisted.tracks)) {
            return currentState;
          }

          return {
            ...currentState,
            tracks: persisted.tracks.map((t) => ({
              id: t.id,
              name: t.name,
              color: t.color,
              volume: clampVolume(t.volume),
              mute: false,
              solo: false,
              recordArm: false,
              selected: false,
              clips: [],
              tuningConfigId: typeof t.tuningConfigId === 'string' ? t.tuningConfigId : null,
            })),
            selectedTrackId: null,
            selectionVersion: 0,
            colorIndexCounter: persisted.colorIndexCounter ?? 0,
          };
        } catch {
          return currentState;
        }
      },
    },
  ),
);
