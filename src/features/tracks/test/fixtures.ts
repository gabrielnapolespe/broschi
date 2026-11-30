/**
 * Shared test fixtures and default control values for track unit tests.
 */
import type { AudioTrack, TrackControls } from '../types';

/** Default unmuted, unsoloed, disarmed, full-gain track control state. */
export const DEFAULT_TRACK_CONTROLS: TrackControls = {
  volume: 1,
  mute: false,
  solo: false,
  recordArm: false,
  selected: false,
};

/**
 * Builds a fully typed track fixture. Only the fields a test cares about need
 * to be provided; everything else falls back to a valid default.
 */
export function createMockTrack(overrides: Partial<AudioTrack> = {}): AudioTrack {
  return {
    id: 'track-1',
    name: 'Test Track',
    color: '#FF6B6B',
    volume: 1,
    mute: false,
    solo: false,
    recordArm: false,
    selected: false,
    clips: [],
    tuningConfigId: null,
    ...overrides,
  };
}
