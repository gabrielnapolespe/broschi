/**
 * Component tests for `TransportBar`, verifying rendering of all transport subcontrols,
 * loop and time-format toggling, and master output mute state transitions.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { TransportBar } from './TransportBar';

describe('TransportBar', () => {
  beforeEach(() => {
    useTimelineStore.getState().resetTimeline();
    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      colorIndexCounter: 0,
    });
  });

  it('renders playback, recording, time display, loop, and master volume controls', () => {
    render(<TransportBar />);

    expect(screen.getByTestId('transport-bar')).toBeInTheDocument();
    expect(screen.getByTestId('transport-play-btn')).toBeInTheDocument();
    expect(screen.getByTestId('transport-stop-btn')).toBeInTheDocument();
    expect(screen.getByTestId('transport-record-btn')).toBeInTheDocument();
    expect(screen.getByTestId('transport-loop-btn')).toBeInTheDocument();
    expect(screen.getByTestId('time-display')).toBeInTheDocument();
    expect(screen.getByTestId('master-volume')).toBeInTheDocument();
  });

  it('toggles loop region and time display format', async () => {
    render(<TransportBar />);

    const loopBtn = screen.getByTestId('transport-loop-btn');
    expect(loopBtn).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(loopBtn);
    expect(loopBtn).toHaveAttribute('aria-pressed', 'true');

    const timeDisplay = screen.getByTestId('time-display');
    expect(timeDisplay).toHaveTextContent('00:00.000');
    await userEvent.click(timeDisplay);
    expect(timeDisplay).toHaveTextContent('1:1.00');
  });

  it('toggles master mute button', async () => {
    // Suppress expected AudioEngine warnings when toggling mute without an active AudioContext.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<TransportBar />);

    const muteBtn = screen.getByTestId('master-mute-btn');
    expect(muteBtn).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(muteBtn);
    expect(muteBtn).toHaveAttribute('aria-pressed', 'true');
    spy.mockRestore();
  });
});
