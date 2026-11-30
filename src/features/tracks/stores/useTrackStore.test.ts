/**
 * Unit tests for `useTrackStore`: CRUD operations, name validation,
 * mute/solo mutual exclusivity and Web Audio gain sync, reordering,
 * exclusive record-arming, selection versioning, and localStorage persistence.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { useTrackStore } from './useTrackStore';
import type { TrackStoreState } from './useTrackStore';
import { resolveTrackGain, type AudioTrack } from '../types';

// In-memory localStorage mock so persistence assertions stay isolated per test.
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

// Type-narrowing helper that asserts a track exists at the given index.
function trackAt(state: TrackStoreState, index: number): AudioTrack {
  const track = state.tracks[index];
  if (!track) {
    throw new Error(`Expected a track at index ${index}, found ${state.tracks.length}`);
  }
  return track;
}

describe('useTrackStore', () => {
  beforeEach(async () => {
    localStorageMock.clear();
    AudioEngine.resetInstance();
    await AudioEngine.initialize();
    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      selectionVersion: 0,
      colorIndexCounter: 0,
    });
  });

  describe('addTrack', () => {
    it('adds a track with auto-generated name', () => {
      const id = useTrackStore.getState().addTrack();
      const state = useTrackStore.getState();

      expect(state.tracks).toHaveLength(1);
      expect(trackAt(state, 0).id).toBe(id);
      expect(trackAt(state, 0).name).toBe('Track 1');
      expect(trackAt(state, 0).selected).toBe(true);
      expect(state.selectedTrackId).toBe(id);
    });

    it('adds a track with custom name, tuningConfigId, and increments color index', () => {
      useTrackStore.getState().addTrack({ name: 'Vocals', tuningConfigId: 'guitar-standard' });
      useTrackStore.getState().addTrack();
      const state = useTrackStore.getState();

      expect(trackAt(state, 0).name).toBe('Vocals');
      expect(trackAt(state, 0).tuningConfigId).toBe('guitar-standard');
      expect(trackAt(state, 0).color).toBe('#FF6B6B');
      expect(trackAt(state, 1).tuningConfigId).toBeNull();
      expect(trackAt(state, 1).color).toBe('#4ECDC4');
      expect(state.colorIndexCounter).toBe(2);
    });

    it('throws on duplicate, empty, or over-long name', () => {
      useTrackStore.getState().addTrack({ name: 'Track 1' });
      expect(() => useTrackStore.getState().addTrack({ name: 'Track 1' })).toThrow(
        'A track with this name already exists',
      );
      expect(() => useTrackStore.getState().addTrack({ name: '' })).toThrow(
        'Track name cannot be empty',
      );
      expect(() => useTrackStore.getState().addTrack({ name: 'A'.repeat(51) })).toThrow(
        'Track name cannot exceed 50 characters',
      );
    });
  });

  describe('removeTrack', () => {
    it('removes a track by ID and releases its gain node', () => {
      const id = useTrackStore.getState().addTrack({ name: 'Track 1' });
      useTrackStore.getState().addTrack({ name: 'Track 2' });

      expect(AudioEngine.getInstance().getTrackGain(id)).not.toBeNull();
      useTrackStore.getState().removeTrack(id);
      const state = useTrackStore.getState();

      expect(state.tracks).toHaveLength(1);
      expect(trackAt(state, 0).name).toBe('Track 2');
      expect(AudioEngine.getInstance().getTrackGain(id)).toBeNull();
    });

    it('does not remove the last track', () => {
      const id = useTrackStore.getState().addTrack({ name: 'Track 1' });
      useTrackStore.getState().removeTrack(id);
      expect(useTrackStore.getState().tracks).toHaveLength(1);
    });

    it('updates selectedTrackId when removing the selected track', () => {
      const id1 = useTrackStore.getState().addTrack({ name: 'Track 1' });
      const id2 = useTrackStore.getState().addTrack({ name: 'Track 2' });
      useTrackStore.getState().selectTrack(id1);

      useTrackStore.getState().removeTrack(id1);
      expect(useTrackStore.getState().selectedTrackId).toBe(id2);
    });
  });

  describe('updateTrack and updateTrackControls', () => {
    it('updates name, color, and controls', () => {
      const id = useTrackStore.getState().addTrack({ name: 'Track 1', colorIndex: 0 });
      useTrackStore.getState().updateTrack(id, { name: 'Guitar', color: '#4ECDC4' });
      useTrackStore.getState().updateTrackControls(id, { volume: 0.5, mute: true });

      const track = trackAt(useTrackStore.getState(), 0);
      expect(track.name).toBe('Guitar');
      expect(track.color).toBe('#4ECDC4');
      expect(track.volume).toBe(0.5);
      expect(track.mute).toBe(true);
      expect(track.solo).toBe(false);
    });

    it('keeps mute and solo mutually exclusive on the same track and syncs engine gains', () => {
      const id1 = useTrackStore.getState().addTrack({ name: 'Track 1' });
      const id2 = useTrackStore.getState().addTrack({ name: 'Track 2' });

      useTrackStore.getState().updateTrackControls(id1, { mute: true });
      useTrackStore.getState().updateTrackControls(id1, { solo: true });

      const state = useTrackStore.getState();
      expect(trackAt(state, 0).solo).toBe(true);
      expect(trackAt(state, 0).mute).toBe(false);

      const anySoloed = state.tracks.some((t) => t.solo);
      expect(resolveTrackGain(trackAt(state, 0), anySoloed)).toBe(1);
      expect(resolveTrackGain(trackAt(state, 1), anySoloed)).toBe(0);
      expect(AudioEngine.getInstance().getTrackGain(id2)?.gain.value).toBe(0);
    });
  });

  describe('reorderTracks', () => {
    it('reorders tracks and ignores invalid indices', () => {
      const id1 = useTrackStore.getState().addTrack({ name: 'Track 1' });
      const id2 = useTrackStore.getState().addTrack({ name: 'Track 2' });
      const id3 = useTrackStore.getState().addTrack({ name: 'Track 3' });

      useTrackStore.getState().reorderTracks(0, 2);
      const state = useTrackStore.getState();

      expect(trackAt(state, 0).id).toBe(id2);
      expect(trackAt(state, 1).id).toBe(id3);
      expect(trackAt(state, 2).id).toBe(id1);

      useTrackStore.getState().reorderTracks(-1, 1);
      useTrackStore.getState().reorderTracks(0, 5);
      expect(useTrackStore.getState().tracks).toHaveLength(3);
    });
  });

  describe('recording arm and selection', () => {
    it('arms a single track at a time and can disarm all', () => {
      const id1 = useTrackStore.getState().addTrack({ name: 'Track 1' });
      const id2 = useTrackStore.getState().addTrack({ name: 'Track 2' });

      useTrackStore.getState().armTrackForRecording(id1);
      expect(trackAt(useTrackStore.getState(), 0).recordArm).toBe(true);
      expect(trackAt(useTrackStore.getState(), 1).recordArm).toBe(false);

      useTrackStore.getState().armTrackForRecording(id2);
      expect(trackAt(useTrackStore.getState(), 0).recordArm).toBe(false);
      expect(trackAt(useTrackStore.getState(), 1).recordArm).toBe(true);

      useTrackStore.getState().disarmAllTracks();
      expect(trackAt(useTrackStore.getState(), 1).recordArm).toBe(false);
    });

    it('updates selection flags on tracks', () => {
      const id1 = useTrackStore.getState().addTrack({ name: 'Track 1' });
      const id2 = useTrackStore.getState().addTrack({ name: 'Track 2' });

      useTrackStore.getState().selectTrack(id1);
      expect(useTrackStore.getState().selectedTrackId).toBe(id1);
      expect(trackAt(useTrackStore.getState(), 0).selected).toBe(true);
      expect(trackAt(useTrackStore.getState(), 1).selected).toBe(false);

      useTrackStore.getState().selectTrack(null);
      expect(useTrackStore.getState().selectedTrackId).toBeNull();
      expect(useTrackStore.getState().getSelectedTrack()).toBeNull();
      expect(id2).toBeDefined();
    });
  });

  describe('persistence', () => {
    it('persists track list with tuningConfigId and without ephemeral mute/solo/recordArm fields', () => {
      const id = useTrackStore
        .getState()
        .addTrack({ name: 'Track 1', tuningConfigId: 'guitar-drop-d' });
      useTrackStore.getState().updateTrackControls(id, { mute: true, solo: false, recordArm: true });

      expect(localStorageMock.setItem).toHaveBeenCalled();
      const calls = localStorageMock.setItem.mock.calls;
      const lastCall = calls[calls.length - 1];
      const saved = JSON.parse(String(lastCall?.[1] ?? '{}')) as {
        state?: {
          tracks?: Record<string, unknown>[];
          selectedTrackId?: unknown;
          selectionVersion?: unknown;
        };
      };
      const savedTrack = saved.state?.tracks?.[0];
      expect(savedTrack).toBeDefined();
      expect(savedTrack?.tuningConfigId).toBe('guitar-drop-d');
      expect(savedTrack?.mute).toBeUndefined();
      expect(savedTrack?.solo).toBeUndefined();
      expect(savedTrack?.recordArm).toBeUndefined();
      expect(saved.state?.selectedTrackId).toBeUndefined();
      expect(saved.state?.selectionVersion).toBeUndefined();
    });

    it('increments selectionVersion when selecting a track', () => {
      const id1 = useTrackStore.getState().addTrack({ name: 'Track 1' });
      const versionAfterAdd = useTrackStore.getState().selectionVersion;
      expect(versionAfterAdd).toBeGreaterThan(0);

      useTrackStore.getState().selectTrack(id1);
      expect(useTrackStore.getState().selectionVersion).toBe(versionAfterAdd + 1);

      useTrackStore.getState().selectTrack(null);
      expect(useTrackStore.getState().selectionVersion).toBe(versionAfterAdd + 1);
    });
  });
});
