/**
 * Unit tests for track domain factories, name validation rules,
 * linear/dB volume conversions, and mute/solo gain resolution.
 */
import { describe, expect, it } from 'vitest';

import {
  clampVolume,
  createClip,
  createTrack,
  dbToVolume,
  resolveTrackGain,
  TRACK_COLORS,
  validateTrackName,
  volumeToDb,
} from './types';

describe('Track Types', () => {
  describe('createTrack', () => {
    it('creates a track with all required fields', () => {
      const track = createTrack('Test Track', 0);

      expect(track.id).toBeDefined();
      expect(track.name).toBe('Test Track');
      expect(track.color).toBe(TRACK_COLORS[0]);
      expect(track.volume).toBe(1);
      expect(track.mute).toBe(false);
      expect(track.solo).toBe(false);
      expect(track.recordArm).toBe(false);
      expect(track.selected).toBe(false);
      expect(track.clips).toEqual([]);
    });

    it('cycles through colors', () => {
      const track1 = createTrack('Track 1', 0);
      const track2 = createTrack('Track 2', 1);
      const track13 = createTrack('Track 13', 12);

      expect(track1.color).toBe(TRACK_COLORS[0]);
      expect(track2.color).toBe(TRACK_COLORS[1]);
      expect(track13.color).toBe(TRACK_COLORS[0]);
    });

    it('generates unique IDs', () => {
      const track1 = createTrack('Track', 0);
      const track2 = createTrack('Track', 0);

      expect(track1.id).not.toBe(track2.id);
    });
  });

  describe('createClip', () => {
    it('creates a clip with all required fields', () => {
      const clip = createClip('asset-1', 5, 0, 10, TRACK_COLORS[0]);

      expect(clip.id).toBeDefined();
      expect(clip.assetId).toBe('asset-1');
      expect(clip.startTime).toBe(5);
      expect(clip.sourceOffset).toBe(0);
      expect(clip.duration).toBe(10);
      expect(clip.gain).toBe(1);
      expect(clip.color).toBe(TRACK_COLORS[0]);
    });
  });

  describe('validateTrackName', () => {
    it('returns null for valid unique name', () => {
      const tracks = [createTrack('Track 1', 0)];
      expect(validateTrackName('Track 2', tracks)).toBeNull();
    });

    it('returns error for empty name', () => {
      const tracks = [createTrack('Track 1', 0)];
      expect(validateTrackName('', tracks)).toBe('Track name cannot be empty');
    });

    it('returns error for whitespace-only name', () => {
      const tracks = [createTrack('Track 1', 0)];
      expect(validateTrackName('   ', tracks)).toBe('Track name cannot be empty');
    });

    it('returns error for name exceeding 50 characters', () => {
      const tracks = [createTrack('Track 1', 0)];
      expect(validateTrackName('A'.repeat(51), tracks)).toBe(
        'Track name cannot exceed 50 characters',
      );
    });

    it('returns error for duplicate name (case insensitive)', () => {
      const tracks = [createTrack('Track 1', 0)];
      expect(validateTrackName('track 1', tracks)).toBe(
        'A track with this name already exists',
      );
    });

    it('allows same name when excluding track ID', () => {
      const track = createTrack('Track 1', 0);
      expect(validateTrackName('Track 1', [track], track.id)).toBeNull();
    });
  });

  describe('volume helpers', () => {
    it('clamps volume to [0, 1]', () => {
      expect(clampVolume(-0.5)).toBe(0);
      expect(clampVolume(1.5)).toBe(1);
      expect(clampVolume(0.5)).toBe(0.5);
      expect(clampVolume(Number.NaN)).toBe(1);
    });

    it('converts volume to dB and back', () => {
      expect(volumeToDb(1)).toBe(0);
      expect(volumeToDb(0.5)).toBeCloseTo(-6.02, 1);
      expect(volumeToDb(0)).toBe(-Infinity);
      expect(dbToVolume(0)).toBe(1);
      expect(dbToVolume(-6.02)).toBeCloseTo(0.5, 1);
      expect(dbToVolume(-Infinity)).toBe(0);
    });

    it('resolves effective gain respecting mute and solo', () => {
      const track = { ...createTrack('T1', 0), volume: 0.8 };
      expect(resolveTrackGain(track, false)).toBe(0.8);
      expect(resolveTrackGain({ ...track, mute: true }, false)).toBe(0);
      expect(resolveTrackGain(track, true)).toBe(0);
      expect(resolveTrackGain({ ...track, solo: true }, true)).toBe(0.8);
      expect(resolveTrackGain({ ...track, solo: true, mute: true }, true)).toBe(0);
    });
  });
});
