/**
 * Interactivity and accessibility tests for `InstrumentView`, covering ARIA
 * radiogroup semantics, roving tabindex, pointer/touch selection, identity-based
 * disambiguation of repeated notes, arrow/Home/End keyboard navigation, hover
 * and focus visuals, and live in-tune badge display.
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_TUNINGS } from '../constants/defaultTunings';
import { useTunerStore } from '../stores/useTunerStore';
import { expectNoHardcodedColors } from '../../../test/themeContract';
import type { TuningConfig } from '../types';
import { InstrumentView } from './InstrumentView';

const STRING_LINE = 'instrument-string';
const STRING_FOCUS_RING = 'instrument-string-focus-ring';
const STRING_IN_TUNE = 'instrument-string-in-tune';

const E2_FREQUENCY = 82.41;

function cloneConfig(config: TuningConfig): TuningConfig {
  return {
    ...config,
    strings: config.strings.map((tuningString) => ({ ...tuningString })),
  };
}

function findSeedConfig(id: string): TuningConfig {
  const config = DEFAULT_TUNINGS.find((candidate) => candidate.id === id);

  if (!config) {
    throw new Error(`Missing seed tuning configuration: ${id}`);
  }

  return config;
}

function activate(config: TuningConfig, activeStringIndex = 0): void {
  useTunerStore.setState({
    tuningConfigs: [cloneConfig(config)],
    activeTuningConfigId: config.id,
    activeStringId: config.strings[activeStringIndex]?.id ?? null,
    detectedPitch: null,
  });
}

function radios(): HTMLElement[] {
  return screen.getAllByRole('radio');
}

function radioNames(): (string | null)[] {
  return radios().map((radio) => radio.getAttribute('aria-label'));
}

function tabStops(): string[] {
  return radios()
    .filter((radio) => radio.getAttribute('tabindex') === '0')
    .map((radio) => radio.getAttribute('data-string-id') ?? '');
}

describe('InstrumentView interactivity', () => {
  beforeEach(() => {
    useTunerStore.setState({
      tuningConfigs: DEFAULT_TUNINGS.map(cloneConfig),
      activeTuningConfigId: null,
      activeStringId: null,
      detectedPitch: null,
    });
  });

  it('exposes the strings as a radio group', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    expect(radios()).toHaveLength(6);
  });

  it('checks only the selected string', () => {
    activate(findSeedConfig('guitar-standard'), 2);

    render(<InstrumentView />);

    const checked = radios().filter(
      (radio) => radio.getAttribute('aria-checked') === 'true',
    );

    expect(checked).toHaveLength(1);
    expect(checked[0]?.getAttribute('data-string-id')).toBe(
      'guitar-standard-string-3',
    );
    radios()
      .filter((radio) => radio !== checked[0])
      .forEach((radio) => {
        expect(radio.getAttribute('aria-checked')).toBe('false');
      });
  });

  it('keeps a single tab stop on the selected string', () => {
    activate(findSeedConfig('guitar-standard'), 2);

    render(<InstrumentView />);

    expect(tabStops()).toEqual(['guitar-standard-string-3']);
    radios().forEach((radio) => {
      expect(['0', '-1']).toContain(radio.getAttribute('tabindex'));
    });
  });

  it('falls back to the first string as tab stop when nothing is selected', () => {
    const config = cloneConfig(findSeedConfig('guitar-standard'));
    activate(config);
    useTunerStore.setState({ activeStringId: null });

    render(<InstrumentView />);

    expect(tabStops()).toEqual(['guitar-standard-string-1']);
    radios().forEach((radio) => {
      expect(radio.getAttribute('aria-checked')).toBe('false');
    });
  });

  it('names every radio with its note, position and target frequency', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    expect(radioNames()[0]).toBe('E2, string 1 of 6, 82.41 Hz');
    expect(radioNames()[5]).toBe('E4, string 6 of 6, 329.63 Hz');
    expect(
      screen.getByRole('radio', { name: /A2, string 2 of 6, 110\.00 Hz/ }),
    ).toBeInTheDocument();
  });

  it('selects a string when it is clicked', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    fireEvent.click(radios()[3]!);

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-4',
    );
    expect(radios()[3]?.getAttribute('aria-checked')).toBe('true');
    expect(tabStops()).toEqual(['guitar-standard-string-4']);
  });

  it('selects a string when its touch target is clicked', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const hit = radios()[2]!.querySelector(
      '[data-testid="instrument-string-hit"]',
    );

    expect(hit).not.toBeNull();

    fireEvent.click(hit!);

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-3',
    );
  });

  it('selects repeated notes by identity instead of by label', () => {
    const config = cloneConfig(findSeedConfig('guitar-standard'));
    config.strings[0] = { ...config.strings[0]!, customNoteName: 'A' };
    config.strings[1] = { ...config.strings[1]!, customNoteName: 'A' };
    activate(config);

    render(<InstrumentView />);

    const repeated = screen.getAllByRole('radio', { name: /^A,/ });

    expect(repeated).toHaveLength(2);

    fireEvent.click(repeated[1]!);

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-2',
    );
    expect(repeated[1]?.getAttribute('aria-checked')).toBe('true');
    expect(repeated[0]?.getAttribute('aria-checked')).toBe('false');
  });

  it('moves the selection and focus with ArrowRight and ArrowDown', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const first = radios()[0]!;
    first.focus();

    fireEvent.keyDown(first, { key: 'ArrowRight' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-2',
    );
    expect(radios()[1]?.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(radios()[1]);

    fireEvent.keyDown(radios()[1]!, { key: 'ArrowDown' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-3',
    );
    expect(document.activeElement).toBe(radios()[2]);
  });

  it('moves the selection and focus with ArrowLeft and ArrowUp', () => {
    activate(findSeedConfig('guitar-standard'), 2);

    render(<InstrumentView />);

    const third = radios()[2]!;
    third.focus();

    fireEvent.keyDown(third, { key: 'ArrowLeft' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-2',
    );
    expect(document.activeElement).toBe(radios()[1]);

    fireEvent.keyDown(radios()[1]!, { key: 'ArrowUp' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-1',
    );
    expect(document.activeElement).toBe(radios()[0]);
  });

  it('wraps around when moving past the first and the last string', () => {
    activate(findSeedConfig('guitar-standard'));

    const { unmount } = render(<InstrumentView />);

    radios()[0]!.focus();
    fireEvent.keyDown(radios()[0]!, { key: 'ArrowLeft' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-6',
    );
    unmount();

    activate(findSeedConfig('guitar-standard'), 5);
    render(<InstrumentView />);

    radios()[5]!.focus();
    fireEvent.keyDown(radios()[5]!, { key: 'ArrowRight' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-1',
    );
  });

  it('selects the first string with Home and the last one with End', () => {
    activate(findSeedConfig('guitar-standard'), 2);

    render(<InstrumentView />);

    radios()[2]!.focus();

    fireEvent.keyDown(radios()[2]!, { key: 'End' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-6',
    );
    expect(document.activeElement).toBe(radios()[5]);

    fireEvent.keyDown(radios()[5]!, { key: 'Home' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-1',
    );
    expect(document.activeElement).toBe(radios()[0]);
  });

  it('ignores keys that do not move the selection', () => {
    activate(findSeedConfig('guitar-standard'), 2);

    render(<InstrumentView />);

    radios()[2]!.focus();

    fireEvent.keyDown(radios()[2]!, { key: 'a' });

    expect(useTunerStore.getState().activeStringId).toBe(
      'guitar-standard-string-3',
    );
  });

  it('draws the focus ring on the focused string only', async () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    await act(async () => {
      radios()[1]!.focus();
    });

    const rings = screen.getAllByTestId(STRING_FOCUS_RING);

    expect(rings).toHaveLength(1);
    expect(rings[0]?.closest('[data-testid="instrument-string-unit"]')).toBe(
      radios()[1],
    );
  });

  it('brightens a string while the pointer hovers it', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const unit = radios()[1]!;
    const line = unit.querySelector(`[data-testid="${STRING_LINE}"]`);

    expect(line?.getAttribute('stroke')).toBe('var(--instrument-string)');

    fireEvent.mouseEnter(unit);

    expect(
      unit.querySelector(`[data-testid="${STRING_LINE}"]`)?.getAttribute(
        'stroke',
      ),
    ).toBe('var(--text-primary)');
  });

  it('shows the in-tune badge on the active string when the pitch matches', async () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    expect(screen.queryByTestId(STRING_IN_TUNE)).toBeNull();

    await act(async () => {
      useTunerStore.setState({
        detectedPitch: {
          frequency: E2_FREQUENCY,
          clarity: 0.95,
          timestamp: 0,
        },
      });
    });

    const badges = screen.getAllByTestId(STRING_IN_TUNE);

    expect(badges).toHaveLength(1);
    expect(badges[0]?.closest('[data-testid="instrument-string-unit"]')).toBe(
      radios()[0],
    );
  });

  it('does not hardcode colors in inline styles', () => {
    activate(findSeedConfig('guitar-standard'));

    const { container } = render(<InstrumentView />);

    expectNoHardcodedColors(container);
  });
});
