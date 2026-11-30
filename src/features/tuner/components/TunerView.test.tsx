/**
 * Integration tests for `TunerView`, covering microphone start/stop lifecycle,
 * detected note/frequency/cents display, capture and persistence error alerts,
 * and `PitchMeter` threshold and beyond-scale clamping behavior.
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReactNode } from 'react';

import type {
  MicrophoneStartResult,
} from '../hooks/useMicrophone';
import type {
  PitchDetectionStartResult,
} from '../hooks/usePitchDetection';
import { TuningConfigProvider } from '../hooks/TuningConfigContext';
import { useTunerStore } from '../stores/useTunerStore';
import type { PitchResult, TuningConfig } from '../types';
import { TunerView } from './TunerView';


// Wrapper to provide TuningConfigContext for tests
function wrapper({ children }: { children: ReactNode }) {
  return <TuningConfigProvider>{children}</TuningConfigProvider>;
}

// Mutable ref-like holders read through mock getters so individual tests can
// swap pitch and error values between renders without re-registering vi.mock.
const microphoneStart = vi.fn<[], Promise<MicrophoneStartResult>>();
const microphoneStop = vi.fn();
const microphoneError = { current: null as string | null };
const pitchStart = vi.fn<
  [AudioContext, MediaStream],
  Promise<PitchDetectionStartResult>
>();
const pitchStop = vi.fn();
const pitch = { current: null as PitchResult | null };
const pitchError = { current: null as string | null };
const captureStream = {
  getTracks: () => [],
} as unknown as MediaStream;
const captureAudioContext = {
  close: vi.fn().mockResolvedValue(undefined),
} as unknown as AudioContext;

vi.mock('../hooks/useMicrophone', () => ({
  useMicrophone: () => ({
    stream: null,
    audioContext: null,
    isRequesting: false,
    get error() {
      return microphoneError.current;
    },
    start: microphoneStart,
    stop: microphoneStop,
  }),
}));

vi.mock('../hooks/usePitchDetection', () => ({
  usePitchDetection: () => ({
    get pitch() {
      return pitch.current;
    },
    isStarting: false,
    get error() {
      return pitchError.current;
    },
    start: pitchStart,
    stop: pitchStop,
  }),
}));

function createTuningConfig(): TuningConfig {
  return {
    id: 'custom-config-1',
    instrumentId: 'guitar',
    name: 'Custom tuning',
    type: 'custom',
    isProtected: false,
    strings: [
      {
        id: 'string-1',
        label: 'Custom A',
        targetFrequency: 430,
        customNoteName: 'A custom',
        order: 0,
      },
    ],
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('TunerView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    microphoneError.current = null;
    pitch.current = null;
    pitchError.current = null;
    microphoneStart.mockResolvedValue({
      capture: {
        stream: captureStream,
        audioContext: captureAudioContext,
      },
      error: null,
    });
    pitchStart.mockResolvedValue({ started: true, error: null });
    useTunerStore.setState({
      tuningConfigs: [],
      activeTuningConfigId: null,
      activeStringId: null,
      isListening: false,
      microphoneError: null,
      detectedPitch: null,
      persistenceError: null,
    });
  });

  it('shows an empty state and starts listening after user action', async () => {
    const user = userEvent.setup();
    render(<TunerView />, { wrapper });

    expect(screen.getByRole('status').textContent).toBe('Microphone is off');
    expect(screen.getByText('No target selected')).toBeTruthy();
    // When not listening, show "Microphone is off" in readout (and header status)
    expect(screen.getAllByText('Microphone is off')).toHaveLength(2);
    // PitchMeter shows "Tuner inactive" when disabled
    expect(screen.getByText('Tuner inactive')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Start tuning' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(
        'Listening for a note',
      );
    });
    expect(microphoneStart).toHaveBeenCalledOnce();
    expect(pitchStart).toHaveBeenCalledWith(
      captureAudioContext,
      captureStream,
    );
    expect(screen.getByRole('button', { name: 'Stop tuning' })).toBeTruthy();
    // After starting, readout shows "Waiting for signal…"
    await waitFor(() => {
      expect(screen.getByText('Waiting for signal…')).toBeTruthy();
    });
    // PitchMeter gets meter role when active
    await waitFor(() => {
      expect(screen.getByRole('meter', { name: 'Cents deviation' })).toBeTruthy();
    });
  });

  it('stops listening after the user stops the tuner', async () => {
    const user = userEvent.setup();
    render(<TunerView />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Start tuning' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Stop tuning' })).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Stop tuning' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Microphone is off');
    });
    expect(pitchStop).toHaveBeenCalledOnce();
    expect(microphoneStop).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Start tuning' })).toBeTruthy();
  });

  it('renders the detected note, frequency, target, and cents deviation', async () => {
    const config = createTuningConfig();
    useTunerStore.setState({
      tuningConfigs: [config],
      activeTuningConfigId: config.id,
      activeStringId: config.strings[0]?.id ?? null,
    });
    pitch.current = {
      frequency: 440,
      clarity: 0.95,
      timestamp: 1,
    };

    render(<TunerView />, { wrapper });

    // Detected note (has aria-label)
    await waitFor(() => {
      expect(screen.getByLabelText('Detected note').textContent).toBe('A4');
    });
    // Detected frequency (has aria-label)
    expect(screen.getByLabelText('Detected frequency').textContent).toBe('440.00 Hz');
    // Target customNoteName (A custom) - shown in target section
    expect(screen.getByText('A custom')).toBeTruthy();
    // Target frequency
    expect(screen.getByText('430.00 Hz')).toBeTruthy();
    // Cents deviation shown in readout
    expect(screen.getByLabelText('Cents deviation')).toBeInTheDocument();
  });

  it('shows a capture error without starting pitch detection', async () => {
    const user = userEvent.setup();
    microphoneStart.mockResolvedValue({
      capture: null,
      error: 'Microphone permission was denied.',
    });
    render(<TunerView />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Start tuning' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Microphone permission was denied.',
      );
    });
    expect(pitchStart).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('Microphone is off');
    expect(screen.getByRole('button', { name: 'Start tuning' })).toBeTruthy();
  });

  it('shows persistence errors when storage fails', () => {
    useTunerStore.setState({
      persistenceError:
        'Unable to save tuner settings. Browser storage may be full or unavailable.',
    });
    render(<TunerView />, { wrapper });

    expect(screen.getByRole('alert').textContent).toBe(
      'Unable to save tuner settings. Browser storage may be full or unavailable.',
    );
  });

  describe('PitchMeter integration', () => {
    const config: TuningConfig = {
      id: 'custom-config-1',
      instrumentId: 'guitar',
      name: 'Custom tuning',
      type: 'custom',
      isProtected: false,
      strings: [
        {
          id: 'string-1',
          label: 'String 1',
          targetFrequency: 82.41, // E2
          customNoteName: 'E2',
          order: 0,
        },
        {
          id: 'string-2',
          label: 'String 2',
          targetFrequency: 110.0, // A2
          customNoteName: 'A2',
          order: 1,
        },
      ],
      createdAt: 1,
      updatedAt: 1,
    };

    beforeEach(() => {
      vi.clearAllMocks();
      microphoneError.current = null;
      pitch.current = null;
      pitchError.current = null;
      microphoneStart.mockResolvedValue({
        capture: {
          stream: captureStream,
          audioContext: captureAudioContext,
        },
        error: null,
      });
      pitchStart.mockResolvedValue({ started: true, error: null });
      useTunerStore.setState({
        tuningConfigs: [config],
        activeTuningConfigId: config.id,
        activeStringId: config.strings[0]?.id ?? null,
        isListening: false,
        microphoneError: null,
        detectedPitch: null,
        persistenceError: null,
      });
    });

    it('shows detected note and cents when within threshold', async () => {
      const targetFreq = 82.41;
      const freqAt40Cents = targetFreq * 2 ** (40 / 1200);
      pitch.current = {
        frequency: freqAt40Cents,
        clarity: 0.95,
        timestamp: 1,
      };
      useTunerStore.setState({ isListening: true });

      render(<TunerView />, { wrapper });

      await waitFor(() => {
        expect(screen.getByLabelText('Detected note').textContent).toBe('E2');
      });
      expect(screen.getByLabelText('Detected frequency').textContent).toMatch(
        /^\d+\.\d{2} Hz$/,
      );
      // PitchMeter should be present with meter role (it's enabled when isListening=true)
      await waitFor(() => {
        expect(screen.getByRole('meter', { name: 'Cents deviation' })).toBeTruthy();
      });
    });

    it('shows clamped meter and beyond-scale text when |cents| > 50', async () => {
      // 100 Hz is well above 50 cents from E2 (82.41 Hz)
      pitch.current = {
        frequency: 100,
        clarity: 0.95,
        timestamp: 1,
      };
      useTunerStore.setState({ isListening: true });

      render(<TunerView />, { wrapper });

      // PitchMeter shows clamped needle at 50 cents and "(beyond scale)" in value text
      await waitFor(() => {
        const meter = screen.getByRole('meter', { name: 'Cents deviation' });
        expect(meter.getAttribute('aria-valuenow')).toBe('50');
        expect(meter.getAttribute('aria-valuetext')).toMatch(/beyond scale/);
      });
      // Detected note and frequency are still shown in readout
      expect(screen.getByLabelText('Detected note')).toBeInTheDocument();
      expect(screen.getByLabelText('Detected frequency')).toBeInTheDocument();
    });

    it('shows target note name from frequencyToNoteName(targetString.targetFrequency)', async () => {
      pitch.current = {
        frequency: 82.41,
        clarity: 0.95,
        timestamp: 1,
      };

      render(<TunerView />, { wrapper });

      // Target note name is in the "Selected target" section
      await waitFor(() => {
        expect(screen.getByText('E2')).toBeInTheDocument();
      });
    });

    it('shows target frequency alongside note name', async () => {
      pitch.current = {
        frequency: 82.41,
        clarity: 0.95,
        timestamp: 1,
      };

      render(<TunerView />, { wrapper });

      await waitFor(() => {
        expect(screen.getByText('82.41 Hz')).toBeInTheDocument();
      });
    });
  });
});