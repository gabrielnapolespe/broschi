/**
 * Component tests for `TrackList`: empty-state rendering, add-track callback,
 * track header list rendering, trailing drop zone, and drag-and-drop reordering.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TrackList } from './TrackList';
import { useTrackStore } from '../stores/useTrackStore';
import { createMockTrack } from '../test/fixtures';

vi.mock('../stores/useTrackStore', () => ({
  useTrackStore: vi.fn(),
}));

const mockUseTrackStore = vi.mocked(useTrackStore);

describe('TrackList', () => {
  const mockReorderTracks = vi.fn();
  const mockSelectTrack = vi.fn();
  const mockGetTrackCount = vi.fn(() => 2);

  // Configures the mocked Zustand selector hook with the supplied tracks list.
  const mockStoreWithTracks = (tracks: ReturnType<typeof createMockTrack>[]) => {
    mockUseTrackStore.mockImplementation((selector) =>
      selector({
        tracks,
        selectedTrackId: tracks[0]?.id ?? null,
        selectionVersion: 0,
        colorIndexCounter: 0,
        addTrack: vi.fn(),
        removeTrack: vi.fn(),
        updateTrack: vi.fn(),
        reorderTracks: mockReorderTracks,
        selectTrack: mockSelectTrack,
        getTrackCount: mockGetTrackCount,
        getSelectedTrack: vi.fn(),
        updateTrackControls: vi.fn(),
        armTrackForRecording: vi.fn(),
        disarmAllTracks: vi.fn(),
        syncTrackGains: vi.fn(),
        setTracks: vi.fn(),
      }),
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTrackCount.mockReturnValue(2);
    mockStoreWithTracks([
      createMockTrack({ id: 'track-1', name: 'Track 1' }),
      createMockTrack({ id: 'track-2', name: 'Track 2' }),
    ]);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('renders empty state when no tracks', () => {
    mockStoreWithTracks([]);
    render(<TrackList />);

    expect(screen.getByTestId('track-list-empty')).toBeInTheDocument();
    expect(screen.getByText('No tracks yet')).toBeInTheDocument();
    expect(screen.getByTestId('add-first-track-btn')).toBeInTheDocument();
  });

  it('renders track headers', () => {
    render(<TrackList />);
    expect(screen.getByTestId('track-header-track-1')).toBeInTheDocument();
    expect(screen.getByTestId('track-header-track-2')).toBeInTheDocument();
  });

  it('shows drop zone at the end', () => {
    render(<TrackList />);
    expect(screen.getByLabelText(/drop to move track to end/i)).toBeInTheDocument();
  });

  it('calls onAddTrack when add button clicked', async () => {
    const onAddTrack = vi.fn();
    mockStoreWithTracks([]);
    render(<TrackList onAddTrack={onAddTrack} />);

    await userEvent.click(screen.getByTestId('add-first-track-btn'));
    expect(onAddTrack).toHaveBeenCalled();
  });

  it('reorders tracks on drag and drop', () => {
    render(<TrackList />);
    const track1 = screen.getByTestId('track-header-track-1');
    const track2 = screen.getByTestId('track-header-track-2');

    fireEvent.dragStart(track1, {
      dataTransfer: { setData: vi.fn(), effectAllowed: 'move' },
    });
    fireEvent.dragOver(track2, {
      preventDefault: vi.fn(),
      dataTransfer: { dropEffect: 'move' },
    });
    fireEvent.drop(track2, {
      preventDefault: vi.fn(),
      dataTransfer: { getData: vi.fn().mockReturnValue('track-1') },
    });

    expect(mockReorderTracks).toHaveBeenCalledWith(0, 1);
  });

  it('does not reorder when dropping a track onto itself', () => {
    render(<TrackList />);
    const track1 = screen.getByTestId('track-header-track-1');

    fireEvent.dragStart(track1, {
      dataTransfer: { setData: vi.fn(), effectAllowed: 'move' },
    });
    fireEvent.drop(track1, {
      preventDefault: vi.fn(),
      dataTransfer: { getData: vi.fn().mockReturnValue('track-1') },
    });

    expect(mockReorderTracks).not.toHaveBeenCalled();
  });
});
