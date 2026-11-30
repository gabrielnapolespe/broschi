/**
 * Integration tests for `AddTrackModal`, covering required tuning selection,
 * string preview rendering, duplicate name validation, empty config handling,
 * and cancel dismissal.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { BASE_INSTRUMENTS } from '../../tuner/constants/instruments';
import { DEFAULT_TUNINGS } from '../../tuner/constants/defaultTunings';
import { useTunerStore } from '../../tuner/stores/useTunerStore';
import type { TuningConfig } from '../../tuner/types';
import { useTrackStore } from '../stores/useTrackStore';
import { AddTrackModal } from './AddTrackModal';

const customConfig: TuningConfig = {
  id: 'custom-dadgad',
  instrumentId: 'guitar',
  name: 'DADGAD Custom',
  type: 'custom',
  isProtected: false,
  strings: [
    { id: 's1', label: 'D2', targetFrequency: 73.42, order: 0 },
    { id: 's2', label: 'A2', targetFrequency: 110, order: 1 },
    { id: 's3', label: 'D3', targetFrequency: 146.83, order: 2 },
  ],
  createdAt: 1,
  updatedAt: 1,
};

describe('AddTrackModal', () => {
  beforeEach(async () => {
    AudioEngine.resetInstance();
    await AudioEngine.initialize();

    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      colorIndexCounter: 0,
    });

    useTunerStore.setState({
      instruments: BASE_INSTRUMENTS.map((instrument) => ({ ...instrument })),
      tuningConfigs: [
        ...DEFAULT_TUNINGS.slice(0, 2).map((config) => ({
          ...config,
          strings: config.strings.map((s) => ({ ...s })),
        })),
        customConfig,
      ],
      activeTuningConfigId: DEFAULT_TUNINGS[0]?.id ?? null,
      activeStringId: DEFAULT_TUNINGS[0]?.strings[0]?.id ?? null,
    });
  });

  it('requires choosing a tuning configuration before adding a track', async () => {
    const onClose = vi.fn();
    const onTrackAdded = vi.fn();
    render(<AddTrackModal isOpen onClose={onClose} onTrackAdded={onTrackAdded} />);

    expect(screen.getByTestId('add-track-name-input')).toHaveValue('Track 1');
    expect(screen.getByTestId('add-track-tuning-select')).toHaveValue('');

    await userEvent.click(screen.getByTestId('add-track-confirm-btn'));

    expect(screen.getByTestId('add-track-tuning-error')).toHaveTextContent(
      'Please select a tuning configuration',
    );
    expect(screen.getByTestId('add-track-tuning-select')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(useTrackStore.getState().tracks).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
    expect(onTrackAdded).not.toHaveBeenCalled();
  });

  it('adds a track with the selected tuning configuration and closes', async () => {
    const onClose = vi.fn();
    const onTrackAdded = vi.fn();
    render(<AddTrackModal isOpen onClose={onClose} onTrackAdded={onTrackAdded} />);

    const nameInput = screen.getByTestId('add-track-name-input');
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Rhythm Guitar');

    await userEvent.selectOptions(
      screen.getByTestId('add-track-tuning-select'),
      customConfig.id,
    );

    expect(screen.getByTestId('add-track-tuning-preview')).toHaveTextContent(
      'D2 · A2 · D3',
    );

    await userEvent.click(screen.getByTestId('add-track-confirm-btn'));

    const tracks = useTrackStore.getState().tracks;
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.name).toBe('Rhythm Guitar');
    expect(tracks[0]?.tuningConfigId).toBe(customConfig.id);
    expect(onTrackAdded).toHaveBeenCalledWith(tracks[0]?.id);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('validates duplicate track names', async () => {
    useTrackStore.getState().addTrack({ name: 'Lead', tuningConfigId: customConfig.id });
    const onClose = vi.fn();
    render(<AddTrackModal isOpen onClose={onClose} />);

    const nameInput = screen.getByTestId('add-track-name-input');
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Lead');
    await userEvent.selectOptions(
      screen.getByTestId('add-track-tuning-select'),
      customConfig.id,
    );
    await userEvent.click(screen.getByTestId('add-track-confirm-btn'));

    expect(screen.getByText('A track with this name already exists')).toBeInTheDocument();
    expect(useTrackStore.getState().tracks).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('disables confirmation when no tuning configurations exist', () => {
    useTunerStore.setState({ tuningConfigs: [] });
    render(<AddTrackModal isOpen onClose={vi.fn()} />);

    expect(screen.getByTestId('add-track-tuning-select')).toBeDisabled();
    expect(screen.getByTestId('add-track-confirm-btn')).toBeDisabled();
    expect(screen.getByTestId('add-track-tuning-error')).toHaveTextContent(
      'No tuning configurations available',
    );
  });

  it('closes without adding a track on cancel', async () => {
    const onClose = vi.fn();
    render(<AddTrackModal isOpen onClose={onClose} />);

    await userEvent.click(screen.getByTestId('add-track-cancel-btn'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(useTrackStore.getState().tracks).toHaveLength(0);
  });
});
