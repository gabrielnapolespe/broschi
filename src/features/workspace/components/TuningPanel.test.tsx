/**
 * Component tests for `TuningPanel`: vertical section ordering, string selection
 * updates in `StringContextBar`, active configuration header and close callback,
 * and no-signal meter behavior while listening without input.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { ThemeProvider } from '../../../context/ThemeContext';
import { AudioEngineProvider } from '../../audio-engine';
import { DEFAULT_TUNINGS } from '../../tuner/constants/defaultTunings';
import { TuningConfigProvider } from '../../tuner/hooks/TuningConfigContext';
import { useTunerStore } from '../../tuner/stores/useTunerStore';
import { TuningPanel } from './TuningPanel';

// Renders `TuningPanel` wrapped in the theme, audio engine, and tuning config providers.
function renderTuningPanel() {
  return render(
    <ThemeProvider>
      <AudioEngineProvider>
        <TuningConfigProvider>
          <TuningPanel />
        </TuningConfigProvider>
      </AudioEngineProvider>
    </ThemeProvider>,
  );
}

describe('TuningPanel', () => {
  beforeEach(() => {
    const standard = DEFAULT_TUNINGS[0];
    if (!standard) {
      throw new Error('Expected default tuning config');
    }

    useTunerStore.setState({
      tuningConfigs: DEFAULT_TUNINGS.map((config) => ({
        ...config,
        strings: config.strings.map((s) => ({ ...s })),
      })),
      activeTuningConfigId: standard.id,
      activeStringId: standard.strings[0]?.id ?? null,
      isListening: false,
      microphoneError: null,
      detectedPitch: null,
      persistenceError: null,
    });
  });

  it('omits the tuning configuration section and stacks instrument, string context, and indicator top-to-bottom', () => {
    renderTuningPanel();

    expect(screen.getByTestId('tuning-panel')).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: /tuning configuration/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /\+ new configuration/i }),
    ).not.toBeInTheDocument();

    const instrument = screen.getByTestId('tuning-panel-instrument');
    const stringContext = screen.getByTestId('tuning-panel-string-context');
    const indicator = screen.getByTestId('tuning-panel-indicator');

    expect(
      instrument.compareDocumentPosition(stringContext) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      stringContext.compareDocumentPosition(indicator) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(screen.getByTestId('instrument-view')).toHaveAttribute(
      'viewBox',
      '0 0 240 168',
    );
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit tuning' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('tuner-detected-readout')).toBeInTheDocument();
    expect(screen.getByTestId('pitch-meter')).toBeInTheDocument();
    expect(screen.getByTestId('tuner-listen-btn')).toHaveTextContent(
      'Start tuning',
    );
  });

  it('updates the string context section immediately when selecting a string in the SVG', async () => {
    const user = userEvent.setup();
    renderTuningPanel();

    const secondStringRadio = screen.getAllByRole('radio')[1];
    if (!secondStringRadio) {
      throw new Error('Expected at least two strings');
    }

    await user.click(secondStringRadio);

    const stringContext = screen.getByTestId('tuning-panel-string-context');
    expect(stringContext).toHaveTextContent('A2');
    expect(stringContext).toHaveTextContent('110.00 Hz');
  });

  it('displays the active tuning configuration name and triggers onClose when provided', async () => {
    const user = userEvent.setup();
    let closed = false;

    render(
      <ThemeProvider>
        <AudioEngineProvider>
          <TuningConfigProvider>
            <TuningPanel onClose={() => { closed = true; }} />
          </TuningConfigProvider>
        </AudioEngineProvider>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('tuning-panel-config-name')).toHaveTextContent('Standard');
    await user.click(screen.getByTestId('close-tuner-btn'));
    expect(closed).toBe(true);
  });

  it('does not show fabricated cents or in-tune meter while listening with no signal', () => {
    useTunerStore.setState({
      isListening: true,
      detectedPitch: null,
    });

    renderTuningPanel();

    const readout = screen.getByTestId('tuner-detected-readout');
    expect(readout).toHaveTextContent('Listening…');
    expect(readout).not.toHaveTextContent('¢');
    expect(screen.getByTestId('pitch-meter')).toHaveAttribute(
      'data-state',
      'no-signal',
    );
  });
});
