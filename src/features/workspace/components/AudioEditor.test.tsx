/**
 * Integration tests for `AudioEditor` covering the "Add Track" modal workflow
 * from both the toolbar button and the empty track list onboarding state.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { DEFAULT_TUNINGS } from '../../tuner/constants/defaultTunings';
import { BASE_INSTRUMENTS } from '../../tuner/constants/instruments';
import { useTunerStore } from '../../tuner/stores/useTunerStore';
import { AudioEditor } from './AudioEditor';

describe('AudioEditor add track flow', () => {
  beforeEach(async () => {
    AudioEngine.resetInstance();
    await AudioEngine.initialize();

    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      colorIndexCounter: 0,
    });
    useTimelineStore.getState().resetTimeline();

    useTunerStore.setState({
      instruments: BASE_INSTRUMENTS.map((instrument) => ({ ...instrument })),
      tuningConfigs: DEFAULT_TUNINGS.slice(0, 2).map((config) => ({
        ...config,
        strings: config.strings.map((s) => ({ ...s })),
      })),
      activeTuningConfigId: DEFAULT_TUNINGS[0]?.id ?? null,
      activeStringId: DEFAULT_TUNINGS[0]?.strings[0]?.id ?? null,
    });
  });

  it('opens the add track modal from toolbar and requires tuning selection', async () => {
    render(<AudioEditor />);

    await userEvent.click(screen.getByTestId('add-track-btn'));
    expect(screen.getByRole('dialog', { name: 'Add Track' })).toBeInTheDocument();

    // Attempting to submit without picking a tuning configuration does not add a track
    await userEvent.click(screen.getByTestId('add-track-confirm-btn'));
    expect(useTrackStore.getState().tracks).toHaveLength(0);
    expect(screen.getByTestId('add-track-tuning-error')).toBeInTheDocument();

    const firstTuning = DEFAULT_TUNINGS[0];
    if (!firstTuning) {
      throw new Error('Expected at least one default tuning');
    }

    await userEvent.selectOptions(
      screen.getByTestId('add-track-tuning-select'),
      firstTuning.id,
    );
    await userEvent.click(screen.getByTestId('add-track-confirm-btn'));

    expect(screen.queryByRole('dialog', { name: 'Add Track' })).not.toBeInTheDocument();
    const tracks = useTrackStore.getState().tracks;
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.tuningConfigId).toBe(firstTuning.id);
    expect(screen.getByTestId(`track-tuning-${tracks[0]?.id}`)).toHaveTextContent(
      firstTuning.name,
    );
  });

  it('opens the add track modal from empty track list state', async () => {
    render(<AudioEditor />);

    await userEvent.click(screen.getByTestId('add-first-track-btn'));
    expect(screen.getByRole('dialog', { name: 'Add Track' })).toBeInTheDocument();
    expect(useTrackStore.getState().tracks).toHaveLength(0);
  });
});
