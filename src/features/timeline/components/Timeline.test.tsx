/**
 * Component integration tests for `Timeline`, verifying empty-state rendering
 * and full arrangement composition with tracks, clips, waveforms, loop, and range overlays.
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { useTimelineStore } from '../stores/useTimelineStore';
import { createTimelineClip } from '../types';
import { Timeline } from './Timeline';

describe('Timeline', () => {
  beforeEach(() => {
    useTimelineStore.getState().resetTimeline();
    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      colorIndexCounter: 0,
    });
  });

  it('renders empty state when there are no tracks', () => {
    render(<Timeline />);

    expect(screen.getByTestId('timeline')).toBeInTheDocument();
    expect(screen.getByTestId('time-ruler')).toBeInTheDocument();
    expect(screen.getByTestId('playhead')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-empty')).toBeInTheDocument();
  });

  it('renders track lanes, clips, waveforms, loop region, and playback range', () => {
    const trackId = useTrackStore.getState().addTrack({ name: 'Lead Guitar' });
    useTimelineStore.getState().registerAsset({
      id: 'asset-1',
      name: 'lead.wav',
      duration: 5,
      sampleRate: 44100,
      channels: 1,
      peaks: new Float32Array([0, 0.5, -0.5, 0.8]),
    });
    useTimelineStore.getState().addClip(
      createTimelineClip({
        id: 'clip-1',
        assetId: 'asset-1',
        trackId,
        name: 'Lead Take 1',
        startTime: 1,
        duration: 4,
        color: '#FF6B6B',
      }),
    );
    useTimelineStore.getState().setPlaybackRange({ startTime: 0.5, endTime: 3 });
    useTimelineStore.getState().setLoopRegion({ startTime: 1, endTime: 4, enabled: true });

    render(<Timeline />);

    expect(screen.getByTestId(`track-lane-${trackId}`)).toBeInTheDocument();
    expect(screen.getByTestId('audio-clip-clip-1')).toBeInTheDocument();
    expect(screen.getByTestId('waveform-clip-1')).toBeInTheDocument();
    expect(screen.getByTestId('playback-range')).toBeInTheDocument();
    expect(screen.getByTestId('loop-region')).toBeInTheDocument();
  });
});
