/**
 * Integration tests for {@link App}, covering initial workspace state, track-driven
 * tuner panel synchronization, removal of legacy UI sections, and root theme application.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import { useTrackStore } from './features/tracks/stores/useTrackStore';
import { createTrack } from './features/tracks/types';
import { useTunerStore } from './features/tuner/stores/useTunerStore';
import type { TuningConfig } from './features/tuner/types';

// Mounts App inside a ThemeProvider wrapper for isolated integration assertions.
function renderApp() {
  return render(
    <ThemeProvider>
      <App />
    </ThemeProvider>,
  );
}

// Single-string custom tuning fixtures used to verify track-to-tuner synchronization.
const firstConfig: TuningConfig = {
  id: 'custom-config-1',
  instrumentId: 'guitar',
  name: 'Custom tuning',
  type: 'custom',
  isProtected: false,
  strings: [
    {
      id: 'string-1',
      label: 'Low string',
      targetFrequency: 123.45,
      customNoteName: 'Custom low',
      order: 0,
    },
  ],
  createdAt: 1,
  updatedAt: 1,
};

const secondConfig: TuningConfig = {
  id: 'custom-config-2',
  instrumentId: 'guitar',
  name: 'Second custom tuning',
  type: 'custom',
  isProtected: false,
  strings: [
    {
      id: 'string-2',
      label: 'High string',
      targetFrequency: 678.9,
      customNoteName: 'Custom high',
      order: 0,
    },
  ],
  createdAt: 2,
  updatedAt: 2,
};

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      selectionVersion: 0,
      colorIndexCounter: 0,
    });
    useTunerStore.setState({
      tuningConfigs: [firstConfig, secondConfig],
      activeTuningConfigId: firstConfig.id,
      activeStringId: firstConfig.strings[0]?.id ?? null,
      isListening: false,
      microphoneError: null,
      detectedPitch: null,
      persistenceError: null,
    });
  });

  it('keeps the tuner closed at startup even when tracks already exist', () => {
    const existingTrack = createTrack('Lead Guitar', 0, secondConfig.id);
    useTrackStore.setState({
      tracks: [existingTrack],
      selectedTrackId: null,
      selectionVersion: 0,
      colorIndexCounter: 1,
    });

    renderApp();

    expect(screen.getByRole('application', { name: 'Music workspace' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Audio Editor' })).toBeDefined();
    expect(screen.queryByTestId('tuning-panel')).toBeNull();
    expect(screen.queryByTestId('panel-divider')).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('opens the tuner with the selected track tuning configuration and updates when switching tracks', async () => {
    const user = userEvent.setup();
    const trackA = createTrack('Rhythm', 0, firstConfig.id);
    const trackB = createTrack('Lead', 1, secondConfig.id);
    useTrackStore.setState({
      tracks: [trackA, trackB],
      selectedTrackId: null,
      selectionVersion: 0,
      colorIndexCounter: 2,
    });

    renderApp();
    expect(screen.queryByTestId('tuning-panel')).toBeNull();

    await user.click(screen.getByTestId(`track-header-${trackB.id}`));

    expect(screen.getByTestId('tuning-panel')).toBeInTheDocument();
    expect(screen.getByTestId('panel-divider')).toBeInTheDocument();
    expect(screen.getByRole('radiogroup')).toBeDefined();
    expect(
      screen.getByRole('radio', {
        name: 'Custom high, string 1 of 1, 678.90 Hz',
      }),
    ).toBeDefined();
    expect(useTunerStore.getState().activeTuningConfigId).toBe(secondConfig.id);

    await user.click(screen.getByTestId(`track-header-${trackA.id}`));

    expect(
      screen.getByRole('radio', {
        name: 'Custom low, string 1 of 1, 123.45 Hz',
      }),
    ).toBeDefined();
    expect(useTunerStore.getState().activeTuningConfigId).toBe(firstConfig.id);

    await user.click(screen.getByTestId('close-tuner-btn'));
    expect(screen.queryByTestId('tuning-panel')).toBeNull();

    await user.click(screen.getByTestId(`track-header-${trackA.id}`));
    expect(screen.getByTestId('tuning-panel')).toBeInTheDocument();
  });

  it('does not render the removed standalone target string row', () => {
    renderApp();

    expect(screen.queryByRole('group', { name: 'Target strings' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Edit string/i })).toBeNull();
  });

  it('does not render the removed configuration view', () => {
    renderApp();

    expect(screen.queryByRole('navigation', { name: 'Views' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Config' })).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Configuration' }),
    ).toBeNull();
  });

  it('applies the active theme to the root element', () => {
    localStorage.setItem('tuner:theme', 'dark');

    renderApp();

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});
