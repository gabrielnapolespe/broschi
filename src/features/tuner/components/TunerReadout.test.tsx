/**
 * Unit tests for `TunerReadout`, covering signed cents and Hz formatting,
 * target pitch display, listening/idle/no-target empty states, and theme-token
 * styling.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TunerReadout } from './TunerReadout';
import type { StringConfig } from '../types';
import {
  expectNoHardcodedColors,
  expectUsesThemeVariables,
} from '../../../test/themeContract';

describe('TunerReadout', () => {
  const targetString: StringConfig = {
    id: 'string-1',
    label: 'String 1',
    targetFrequency: 440,
    customNoteName: 'A4',
    order: 0,
  };

  it('shows detected note, frequency, and cents when a reading exists', () => {
    render(
      <TunerReadout
        detectedNote={{
          noteName: 'A',
          octave: 4,
          frequency: 442,
          centsDeviation: 7.8,
        }}
        targetString={targetString}
        cents={7.8}
        isListening={true}
      />,
    );

    expect(screen.getByLabelText('Detected note').textContent).toBe('A4');
    expect(screen.getByLabelText('Detected frequency').textContent).toBe(
      '442.00 Hz',
    );
    expect(screen.getByLabelText('Cents deviation').textContent).toBe('+7.8 cents');
  });

  it('shows negative cents with minus sign', () => {
    render(
      <TunerReadout
        detectedNote={{
          noteName: 'A',
          octave: 4,
          frequency: 438,
          centsDeviation: -7.8,
        }}
        targetString={targetString}
        cents={-7.8}
        isListening={true}
      />,
    );

    expect(screen.getByLabelText('Cents deviation').textContent).toBe('-7.8 cents');
  });

  it('shows zero cents without sign', () => {
    render(
      <TunerReadout
        detectedNote={{
          noteName: 'A',
          octave: 4,
          frequency: 440,
          centsDeviation: 0,
        }}
        targetString={targetString}
        cents={0}
        isListening={true}
      />,
    );

    expect(screen.getByLabelText('Cents deviation').textContent).toBe('0.0 cents');
  });

  it('shows target note name and frequency', () => {
    render(
      <TunerReadout
        detectedNote={{
          noteName: 'A',
          octave: 4,
          frequency: 442,
          centsDeviation: 7.8,
        }}
        targetString={targetString}
        cents={7.8}
        isListening={true}
      />,
    );

    // Target section shows the target note name (customNoteName) and frequency
    const targetSection = screen.getByLabelText('Selected target');
    expect(targetSection).toHaveTextContent('A4');
    expect(targetSection).toHaveTextContent('440.00 Hz');
  });

  it('shows "Waiting for signal…" when listening but no reading', () => {
    render(
      <TunerReadout
        detectedNote={null}
        targetString={targetString}
        cents={Number.NaN}
        isListening={true}
      />,
    );

    expect(screen.getByText('Waiting for signal…')).toBeInTheDocument();
  });

  it('shows "Microphone is off" when not listening', () => {
    render(
      <TunerReadout
        detectedNote={null}
        targetString={targetString}
        cents={Number.NaN}
        isListening={false}
      />,
    );

    expect(screen.getByText('Microphone is off')).toBeInTheDocument();
  });

  it('shows "No target selected" when targetString is null', () => {
    render(
      <TunerReadout
        detectedNote={{
          noteName: 'A',
          octave: 4,
          frequency: 442,
          centsDeviation: 7.8,
        }}
        targetString={null}
        cents={7.8}
        isListening={true}
      />,
    );

    expect(screen.getByText('No target selected')).toBeInTheDocument();
  });

  it('uses theme variables and no hardcoded colors', () => {
    const { container } = render(
      <TunerReadout
        detectedNote={{
          noteName: 'A',
          octave: 4,
          frequency: 441, // ~4 cents from 440 - within threshold
          centsDeviation: 3.9,
        }}
        targetString={targetString}
        cents={3.9}
        isListening={true}
      />,
    );

    // When in tune, note uses --in-tune, not --text-primary
    expectUsesThemeVariables(container, [
      '--in-tune',
      '--text-muted',
      '--border-subtle',
    ]);
    expectNoHardcodedColors(container);
  });
});