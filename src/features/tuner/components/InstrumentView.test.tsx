/**
 * Rendering and layout tests for `InstrumentView`, covering SVG scaling,
 * `ResizeObserver` viewBox adaptation, multi-instrument string counts, ordering,
 * dense/single-string edge cases, empty states, and theme-token compliance.
 */

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_TUNINGS } from '../constants/defaultTunings';
import {
  CENTER_X,
  VIEW_BOX_HEIGHT,
  VIEW_BOX_WIDTH,
  computeViewBoxHeight,
  stringBottomY,
} from '../services/instrumentViewLayout';
import { useTunerStore } from '../stores/useTunerStore';
import { expectNoHardcodedColors } from '../../../test/themeContract';
import type { TuningConfig } from '../types';
import { InstrumentView } from './InstrumentView';

const INSTRUMENT_VIEW = 'instrument-view';
const STRING_LINE = 'instrument-string';
const STRING_INDICATOR = 'instrument-string-indicator';
const STRING_NOTE = 'instrument-string-note';
const STRING_UNIT = 'instrument-string-unit';
const STRING_HIT = 'instrument-string-hit';
const NUT_RAIL = 'instrument-nut-rail';
const BRIDGE_RAIL = 'instrument-bridge-rail';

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

/** Rebuilds a tuning configuration with an arbitrary string count. */
function configWithStringCount(
  seedId: string,
  stringCount: number,
  overrides: Partial<TuningConfig> = {},
): TuningConfig {
  const seed = findSeedConfig(seedId);

  return {
    ...cloneConfig(seed),
    ...overrides,
    strings: Array.from({ length: stringCount }, (_unused, index) => ({
      id: `${seed.id}-generated-${index}`,
      label: `String ${index + 1}`,
      targetFrequency: 82.41 * 2 ** (index / 12),
      order: index,
    })),
  };
}

function activate(config: TuningConfig, activeStringIndex = 0) {
  useTunerStore.setState({
    tuningConfigs: [cloneConfig(config)],
    activeTuningConfigId: config.id,
    activeStringId: config.strings[activeStringIndex]?.id ?? null,
  });
}

function lines() {
  return screen.getAllByTestId(STRING_LINE);
}

function notes() {
  return screen.getAllByTestId(STRING_NOTE).map((element) => element.textContent);
}

function stringXPositions(): number[] {
  return lines().map((line) => Number(line.getAttribute('x1')));
}

describe('InstrumentView', () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    useTunerStore.setState({
      tuningConfigs: DEFAULT_TUNINGS.map(cloneConfig),
      activeTuningConfigId: null,
      activeStringId: null,
    });
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
  });

  it('renders a minimalist vertical SVG that scales to fill its container', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const svg = screen.getByTestId(INSTRUMENT_VIEW);
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('viewBox')).toBe(
      `0 0 ${VIEW_BOX_WIDTH} ${VIEW_BOX_HEIGHT}`,
    );
    expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(svg.style.width).toBe('100%');
    expect(svg.style.height).toBe('100%');
    expect(screen.getByTestId(NUT_RAIL)).toBeInTheDocument();
    expect(screen.getByTestId(BRIDGE_RAIL)).toBeInTheDocument();
  });

  it('adapts the SVG viewBox height and string length when observed in a tall container', () => {
    let observerCallback: ResizeObserverCallback | null = null;

    class MockResizeObserver implements ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        observerCallback = callback;
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    }

    globalThis.ResizeObserver = MockResizeObserver;
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const svg = screen.getByTestId(INSTRUMENT_VIEW);
    const expectedHeight = computeViewBoxHeight(320, 480);

    act(() => {
      observerCallback?.(
        [
          {
            contentRect: { width: 320, height: 480 },
          } as ResizeObserverEntry,
        ],
        {} as ResizeObserver,
      );
    });

    expect(svg.getAttribute('viewBox')).toBe(
      `0 0 ${VIEW_BOX_WIDTH} ${expectedHeight}`,
    );
    expect(screen.getByTestId(BRIDGE_RAIL).getAttribute('y1')).toBe(
      String(stringBottomY(expectedHeight)),
    );
    lines().forEach((line) => {
      expect(line.getAttribute('y2')).toBe(String(stringBottomY(expectedHeight)));
    });
  });

  it('exposes the instrument as a labelled group', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    expect(
      screen.getByRole('group', {
        name: 'Instrument view: Standard with 6 strings',
      }),
    ).toBeInTheDocument();
  });

  it('renders vertical strings for standard guitar, 4/5-string bass, and ukulele tunings', () => {
    const cases = [
      { id: 'guitar-standard', count: 6 },
      { id: 'bass-standard-4-string', count: 4 },
      { id: 'bass-standard-5-string', count: 5 },
      { id: 'ukulele-standard-high-g', count: 4 },
    ];

    for (const { id, count } of cases) {
      activate(findSeedConfig(id));
      const { unmount } = render(<InstrumentView />);

      const renderedLines = lines();
      expect(renderedLines).toHaveLength(count);
      renderedLines.forEach((line) => {
        expect(line.getAttribute('x1')).toBe(line.getAttribute('x2'));
        expect(Number(line.getAttribute('y2'))).toBeGreaterThan(
          Number(line.getAttribute('y1')),
        );
      });
      unmount();
    }
  });

  it('highlights only the active string with the accent color', () => {
    activate(findSeedConfig('guitar-standard'), 2);

    render(<InstrumentView />);

    const active = lines().filter(
      (line) => line.getAttribute('data-active') === 'true',
    );

    expect(active).toHaveLength(1);
    expect(active[0]?.getAttribute('data-string-id')).toBe(
      'guitar-standard-string-3',
    );
    expect(active[0]?.getAttribute('stroke')).toBe('var(--accent)');
    expect(Number(active[0]?.getAttribute('stroke-width'))).toBeGreaterThan(
      Number(
        lines().find((line) => line.getAttribute('data-active') === 'false')
          ?.getAttribute('stroke-width'),
      ),
    );

    const inactive = lines().filter(
      (line) => line.getAttribute('data-active') === 'false',
    );

    expect(inactive).toHaveLength(5);
    inactive.forEach((line) => {
      expect(line.getAttribute('stroke')).toBe('var(--instrument-string)');
    });
  });

  it('marks no string as active when no string is selected', () => {
    useTunerStore.setState({
      tuningConfigs: [cloneConfig(findSeedConfig('guitar-standard'))],
      activeTuningConfigId: 'guitar-standard',
      activeStringId: null,
    });

    render(<InstrumentView />);

    expect(
      lines().filter((line) => line.getAttribute('data-active') === 'true'),
    ).toHaveLength(0);
  });

  it('shows the note name of every string in its top indicator', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    expect(notes()).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  });

  it('prefers a custom note name over the computed note name', () => {
    const config = cloneConfig(findSeedConfig('guitar-standard'));
    config.strings[0] = {
      ...config.strings[0]!,
      customNoteName: 'Mi grave',
    };

    activate(config);

    render(<InstrumentView />);

    expect(notes()[0]).toBe('Mi grave');
    expect(notes()[1]).toBe('A2');
  });

  it('shows a placeholder when a target frequency cannot produce a note name', () => {
    const config = cloneConfig(findSeedConfig('guitar-standard'));
    config.strings[0] = { ...config.strings[0]!, targetFrequency: 0 };

    activate(config);

    render(<InstrumentView />);

    expect(notes()[0]).toBe('—');
    expect(lines()).toHaveLength(6);
  });

  it('orders strings left-to-right from the lowest string order to the highest', () => {
    const config = cloneConfig(findSeedConfig('guitar-standard'));
    config.strings = [...config.strings].reverse();

    activate(config);

    render(<InstrumentView />);

    expect(
      lines().map((line) => Number(line.getAttribute('data-string-order'))),
    ).toEqual([0, 1, 2, 3, 4, 5]);

    const xs = stringXPositions();
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  it('keeps all strings inside the viewBox for a very high string count', () => {
    activate(configWithStringCount('guitar-standard', 24));

    render(<InstrumentView />);

    expect(lines()).toHaveLength(24);
    const xs = stringXPositions();
    expect(Math.min(...xs)).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(VIEW_BOX_WIDTH);
  });

  it('renders a single centered vertical string for a one-string configuration', () => {
    activate(configWithStringCount('guitar-standard', 1));

    render(<InstrumentView />);

    expect(lines()).toHaveLength(1);
    expect(stringXPositions()[0]).toBe(CENTER_X);
    expect(notes()).toEqual(['E2']);
  });

  it('shows an empty state when there is no active tuning configuration', () => {
    render(<InstrumentView />);

    expect(screen.getByRole('status').textContent).toBe(
      'No active tuning configuration.',
    );
    expect(screen.queryByTestId(INSTRUMENT_VIEW)).toBeNull();
  });

  it('shows an empty state when the active tuning configuration has no strings', () => {
    useTunerStore.setState({
      tuningConfigs: [cloneConfig(findSeedConfig('guitar-standard'))],
      activeTuningConfigId: 'guitar-standard',
      activeStringId: null,
    });
    useTunerStore.setState((state) => ({
      tuningConfigs: state.tuningConfigs.map((config) => ({
        ...config,
        strings: [],
      })),
    }));

    render(<InstrumentView />);

    expect(screen.getByRole('status').textContent).toBe(
      'No active tuning configuration.',
    );
  });

  it('composes one string unit per string with its vertical line and top indicator', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const units = screen.getAllByTestId(STRING_UNIT);

    expect(units).toHaveLength(6);
    expect(units.map((unit) => unit.getAttribute('data-string-id'))).toEqual([
      'guitar-standard-string-1',
      'guitar-standard-string-2',
      'guitar-standard-string-3',
      'guitar-standard-string-4',
      'guitar-standard-string-5',
      'guitar-standard-string-6',
    ]);

    units.forEach((unit) => {
      expect(unit.querySelectorAll(`[data-testid="${STRING_LINE}"]`)).toHaveLength(1);
      expect(unit.querySelectorAll(`[data-testid="${STRING_INDICATOR}"]`)).toHaveLength(1);
      expect(unit.querySelectorAll(`[data-testid="${STRING_NOTE}"]`)).toHaveLength(1);
    });
  });

  it('gives every string an invisible touch target', () => {
    activate(findSeedConfig('guitar-standard'));

    render(<InstrumentView />);

    const hits = screen.getAllByTestId(STRING_HIT);

    expect(hits).toHaveLength(6);
    hits.forEach((hit) => {
      expect(hit.getAttribute('fill')).toBe('transparent');
    });
  });

  it('paints every color of the instrument through a theme variable', () => {
    activate(findSeedConfig('guitar-standard'));

    const { container } = render(<InstrumentView />);

    const painted = Array.from(container.querySelectorAll('*')).flatMap(
      (element) =>
        ['fill', 'stroke']
          .map((attribute) => element.getAttribute(attribute))
          .filter(
            (value): value is string =>
              value !== null && value !== 'none' && value !== 'transparent',
          ),
    );

    expect(painted.length).toBeGreaterThan(0);
    painted.forEach((value) => {
      expect(value).toMatch(/^var\(--[a-z0-9-]+\)$/);
    });
  });

  it('does not hardcode colors in inline styles', () => {
    activate(findSeedConfig('guitar-standard'));

    const { container } = render(<InstrumentView />);

    expectNoHardcodedColors(container);
  });
});
