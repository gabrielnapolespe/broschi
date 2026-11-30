/**
 * Component tests for `TrackHeader`: rendering controls, selection/armed states,
 * mute/solo/record-arm actions, inline rename and Escape cancel, color cycling,
 * deletion confirmation/last-track guard, volume changes, and tuning badge display.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TrackHeader } from './TrackHeader';
import { useTrackStore } from '../stores/useTrackStore';
import { createMockTrack } from '../test/fixtures';

vi.mock('../stores/useTrackStore', () => ({
  useTrackStore: vi.fn(),
}));

const mockUseTrackStore = vi.mocked(useTrackStore);

describe('TrackHeader', () => {
  const mockUpdateTrack = vi.fn();
  const mockUpdateTrackControls = vi.fn();
  const mockArmTrackForRecording = vi.fn();
  const mockSelectTrack = vi.fn();
  const mockRemoveTrack = vi.fn();
  const mockGetTrackCount = vi.fn(() => 2);

  // Configures the mocked Zustand selector hook to return a store slice containing the given track.
  const mockStoreWithTrack = (track = createMockTrack()) => {
    mockUseTrackStore.mockImplementation((selector) =>
      selector({
        tracks: [track],
        selectedTrackId: track.selected ? track.id : null,
        selectionVersion: 0,
        colorIndexCounter: 0,
        addTrack: vi.fn(),
        removeTrack: mockRemoveTrack,
        updateTrack: mockUpdateTrack,
        reorderTracks: vi.fn(),
        selectTrack: mockSelectTrack,
        getTrackCount: mockGetTrackCount,
        getSelectedTrack: vi.fn(),
        updateTrackControls: mockUpdateTrackControls,
        armTrackForRecording: mockArmTrackForRecording,
        disarmAllTracks: vi.fn(),
        syncTrackGains: vi.fn(),
        setTracks: vi.fn(),
      }),
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTrackCount.mockReturnValue(2);
    mockStoreWithTrack();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('renders track header with all controls', () => {
    render(<TrackHeader trackId="track-1" />);

    expect(screen.getByTestId('track-header-track-1')).toBeInTheDocument();
    expect(screen.getByText('Test Track')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /volume/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mute track/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /solo track/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /arm track for recording/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete track/i })).toBeInTheDocument();
  });

  it('shows selected and armed states', () => {
    mockStoreWithTrack(createMockTrack({ selected: true, recordArm: true }));

    render(<TrackHeader trackId="track-1" />);
    const header = screen.getByTestId('track-header-track-1');
    expect(header).toHaveClass('selected');
    expect(header).toHaveClass('armed');
  });

  it('toggles mute on button click', async () => {
    render(<TrackHeader trackId="track-1" />);

    await userEvent.click(screen.getByRole('button', { name: /mute track/i }));
    expect(mockUpdateTrackControls).toHaveBeenCalledWith('track-1', { mute: true });
  });

  it('toggles solo on button click', async () => {
    render(<TrackHeader trackId="track-1" />);

    await userEvent.click(screen.getByRole('button', { name: /solo track/i }));
    expect(mockUpdateTrackControls).toHaveBeenCalledWith('track-1', { solo: true });
  });

  it('arms and disarms track for recording', async () => {
    render(<TrackHeader trackId="track-1" />);
    await userEvent.click(screen.getByRole('button', { name: /arm track for recording/i }));
    expect(mockArmTrackForRecording).toHaveBeenCalledWith('track-1');

    mockStoreWithTrack(createMockTrack({ recordArm: true }));
    render(<TrackHeader trackId="track-1" />);
    await userEvent.click(screen.getByRole('button', { name: /disarm track for recording/i }));
    expect(mockUpdateTrackControls).toHaveBeenCalledWith('track-1', { recordArm: false });
  });

  it('selects track on click', async () => {
    render(<TrackHeader trackId="track-1" />);
    await userEvent.click(screen.getByTestId('track-header-track-1'));
    expect(mockSelectTrack).toHaveBeenCalledWith('track-1');
  });

  it('edits name inline and supports cancel on escape', async () => {
    render(<TrackHeader trackId="track-1" />);

    await userEvent.click(screen.getByText('Test Track'));
    const input = screen.getByDisplayValue('Test Track');
    await userEvent.clear(input);
    await userEvent.type(input, 'New Name');
    await userEvent.tab();
    expect(mockUpdateTrack).toHaveBeenCalledWith('track-1', { name: 'New Name' });

    mockUpdateTrack.mockClear();
    await userEvent.click(screen.getByText('Test Track'));
    const input2 = screen.getByDisplayValue('Test Track');
    await userEvent.type(input2, 'X{Escape}');
    expect(mockUpdateTrack).not.toHaveBeenCalled();
  });

  it('cycles color on color button click', async () => {
    render(<TrackHeader trackId="track-1" />);
    await userEvent.click(screen.getByRole('button', { name: /track color/i }));
    expect(mockUpdateTrack).toHaveBeenCalledWith('track-1', { color: '#4ECDC4' });
  });

  it('confirms and executes track deletion', async () => {
    render(<TrackHeader trackId="track-1" />);
    await userEvent.click(screen.getByRole('button', { name: /delete track/i }));
    expect(screen.getByText('Delete "Test Track"?')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(mockRemoveTrack).toHaveBeenCalledWith('track-1');
  });

  it('disables delete button when only one track', () => {
    mockGetTrackCount.mockReturnValue(1);
    render(<TrackHeader trackId="track-1" />);
    expect(screen.getByRole('button', { name: /delete track/i })).toBeDisabled();
  });

  it('updates volume on slider change', () => {
    render(<TrackHeader trackId="track-1" />);
    fireEvent.change(screen.getByRole('slider', { name: /volume/i }), {
      target: { value: '0.5' },
    });
    expect(mockUpdateTrackControls).toHaveBeenCalledWith('track-1', { volume: 0.5 });
  });

  it('displays the assigned tuning configuration name when present', () => {
    mockStoreWithTrack(createMockTrack({ tuningConfigId: 'guitar-standard' }));
    render(<TrackHeader trackId="track-1" />);

    expect(screen.getByTestId('track-tuning-track-1')).toHaveTextContent(
      'Standard (Guitarra)',
    );
  });
});
