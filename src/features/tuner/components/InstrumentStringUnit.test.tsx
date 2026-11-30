/**
 * Unit tests for `InstrumentStringUnit`, verifying SVG geometry, responsive
 * `viewBoxHeight` extension, custom/fallback note labels, visual states
 * (selected, hovered, focused, in-tune), touch hit targets, and theme variables.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  INDICATOR_CENTER_Y,
  INDICATOR_TOP_Y,
  STRING_BOTTOM_Y,
  STRING_TOP_Y,
  VIEW_BOX_HEIGHT,
  VIEW_BOX_WIDTH,
  focusRingRect,
  hitRect,
  stringBottomY,
} from '../services/instrumentViewLayout';
import { expectNoHardcodedColors } from '../../../test/themeContract';
import type { TuningString } from '../types';
import {
  InstrumentStringUnit,
  type InstrumentStringUnitProps,
} from './InstrumentStringUnit';

const STRING_LINE = 'instrument-string';
const STRING_INDICATOR = 'instrument-string-indicator';
const STRING_NOTE = 'instrument-string-note';
const STRING_UNIT = 'instrument-string-unit';
const STRING_HIT = 'instrument-string-hit';
const STRING_FOCUS_RING = 'instrument-string-focus-ring';
const STRING_IN_TUNE = 'instrument-string-in-tune';

const TARGET_FREQUENCY = 82.41;

function createTuningString(
  overrides: Partial<TuningString> = {},
): TuningString {
  return {
    id: 'string-1',
    label: 'String 1',
    targetFrequency: TARGET_FREQUENCY,
    order: 0,
    ...overrides,
  };
}

function renderUnit(overrides: Partial<InstrumentStringUnitProps> = {}) {
  const props: InstrumentStringUnitProps = {
    tuningString: createTuningString(),
    position: { x: 120 },
    spacing: 38,
    isSelected: false,
    isInTune: false,
    isFocused: false,
    isHovered: false,
    tabIndex: -1,
    accessibleName: 'E2, string 1 of 1, 82.41 Hz',
    onSelect: () => undefined,
    onFocus: () => undefined,
    onBlur: () => undefined,
    onHoverChange: () => undefined,
    ...overrides,
  };

  const { container } = render(
    <svg
      data-testid="instrument-view"
      viewBox={`0 0 ${VIEW_BOX_WIDTH} ${VIEW_BOX_HEIGHT}`}
    >
      <InstrumentStringUnit {...props} />
    </svg>,
  );

  return { container, props };
}

/** Every color an element paints with, as it is written in the markup. */
function paintAttributes(root: HTMLElement): string[] {
  const attributes = ['fill', 'stroke'];

  return Array.from(root.querySelectorAll('*')).flatMap((element) =>
    attributes
      .map((attribute) => element.getAttribute(attribute))
      .filter((value): value is string => value !== null),
  );
}

describe('InstrumentStringUnit', () => {
  it('renders a minimalist vertical string and its top indicator', () => {
    renderUnit();

    expect(screen.getByTestId(STRING_UNIT)).toBeInTheDocument();
    expect(screen.getByTestId(STRING_LINE)).toBeInTheDocument();
    expect(screen.getByTestId(STRING_INDICATOR)).toBeInTheDocument();
    expect(screen.getByTestId(STRING_NOTE).textContent).toBe('E2');
  });

  it('keeps the identity of the string on the group and on the line', () => {
    renderUnit({
      tuningString: createTuningString({ id: 'string-42', order: 3 }),
    });

    expect(screen.getByTestId(STRING_UNIT).getAttribute('data-string-id')).toBe(
      'string-42',
    );
    expect(screen.getByTestId(STRING_LINE).getAttribute('data-string-id')).toBe(
      'string-42',
    );
    expect(screen.getByTestId(STRING_LINE).getAttribute('data-string-order')).toBe(
      '3',
    );
  });

  it('draws the string vertically at the given x coordinate', () => {
    renderUnit({ position: { x: 63 } });

    const line = screen.getByTestId(STRING_LINE);

    expect(line.getAttribute('x1')).toBe('63');
    expect(line.getAttribute('x2')).toBe('63');
    expect(line.getAttribute('y1')).toBe(String(STRING_TOP_Y));
    expect(line.getAttribute('y2')).toBe(String(STRING_BOTTOM_Y));
    expect(Number(line.getAttribute('y2'))).toBeGreaterThan(
      Number(line.getAttribute('y1')),
    );
  });

  it('extends the string line, hit target and focus ring when given a taller viewBoxHeight', () => {
    const tallHeight = 400;
    renderUnit({
      position: { x: 63 },
      spacing: 38,
      viewBoxHeight: tallHeight,
      isFocused: true,
    });

    const line = screen.getByTestId(STRING_LINE);
    const note = screen.getByTestId(STRING_NOTE);
    const hit = screen.getByTestId(STRING_HIT);
    const ring = screen.getByTestId(STRING_FOCUS_RING);
    const expectedHit = hitRect(63, 38, tallHeight);
    const expectedRing = focusRingRect(63, 38, tallHeight);

    expect(line.getAttribute('y1')).toBe(String(STRING_TOP_Y));
    expect(line.getAttribute('y2')).toBe(String(stringBottomY(tallHeight)));
    expect(note.getAttribute('y')).toBe(String(INDICATOR_CENTER_Y));
    expect(hit.getAttribute('height')).toBe(String(expectedHit.height));
    expect(ring.getAttribute('height')).toBe(String(expectedRing.height));
  });

  it('places the upright string indicator directly on top of the vertical string', () => {
    renderUnit({ position: { x: 63 } });

    const line = screen.getByTestId(STRING_LINE);
    const note = screen.getByTestId(STRING_NOTE);
    const indicatorRect = screen
      .getByTestId(STRING_INDICATOR)
      .querySelector('rect');

    expect(note.getAttribute('x')).toBe('63');
    expect(note.getAttribute('y')).toBe(String(INDICATOR_CENTER_Y));
    expect(note.getAttribute('transform')).toBeNull();
    expect(Number(note.getAttribute('y'))).toBeLessThan(
      Number(line.getAttribute('y1')),
    );
    expect(Number(indicatorRect?.getAttribute('y'))).toBe(INDICATOR_TOP_Y);
    expect(
      Number(indicatorRect?.getAttribute('y')) +
        Number(indicatorRect?.getAttribute('height')),
    ).toBeLessThan(Number(line.getAttribute('y1')));
  });

  it('prefers a custom note name over the computed note name', () => {
    renderUnit({
      tuningString: createTuningString({ customNoteName: 'Mi grave' }),
    });

    expect(screen.getByTestId(STRING_NOTE).textContent).toBe('Mi grave');
  });

  it('shows a placeholder when the target frequency cannot produce a note name', () => {
    renderUnit({
      tuningString: createTuningString({ targetFrequency: 0 }),
    });

    expect(screen.getByTestId(STRING_NOTE).textContent).toBe('—');
  });

  it('highlights the selected string and top indicator with the accent color', () => {
    renderUnit({ isSelected: true });

    const line = screen.getByTestId(STRING_LINE);
    const indicator = screen.getByTestId(STRING_INDICATOR);
    const indicatorRect = indicator.querySelector('rect');
    const note = screen.getByTestId(STRING_NOTE);

    expect(line.getAttribute('data-active')).toBe('true');
    expect(line.getAttribute('stroke')).toBe('var(--accent)');
    expect(Number(line.getAttribute('stroke-width'))).toBeGreaterThan(1.5);
    expect(indicator.getAttribute('data-active')).toBe('true');
    expect(indicatorRect?.getAttribute('fill')).toBe('var(--accent)');
    expect(note.getAttribute('fill')).toBe('var(--accent-contrast)');
  });

  it('keeps an unselected string muted and brightens it on hover', () => {
    const { container: idleContainer } = renderUnit();
    const idle = idleContainer.querySelector(`[data-testid="${STRING_LINE}"]`);

    expect(idle?.getAttribute('data-active')).toBe('false');
    expect(idle?.getAttribute('stroke')).toBe('var(--instrument-string)');

    const { container: hoveredContainer } = renderUnit({ isHovered: true });
    const hovered = hoveredContainer.querySelector(
      `[data-testid="${STRING_LINE}"]`,
    );

    expect(hovered?.getAttribute('stroke')).toBe('var(--text-primary)');
  });

  it('draws an invisible touch target covering the top indicator and full vertical string', () => {
    renderUnit({ position: { x: 63 }, spacing: 38 });

    const hit = screen.getByTestId(STRING_HIT);
    const expected = hitRect(63, 38);

    expect(hit.getAttribute('x')).toBe(String(expected.x));
    expect(hit.getAttribute('y')).toBe(String(expected.y));
    expect(hit.getAttribute('width')).toBe(String(expected.width));
    expect(hit.getAttribute('height')).toBe(String(expected.height));
    expect(hit.getAttribute('fill')).toBe('transparent');
  });

  it('draws no focus ring while the string is not focused', () => {
    renderUnit();

    expect(screen.queryByTestId(STRING_FOCUS_RING)).toBeNull();
  });

  it('draws the focus ring around the touch target when focused', () => {
    renderUnit({ position: { x: 63 }, spacing: 38, isFocused: true });

    const ring = screen.getByTestId(STRING_FOCUS_RING);
    const expected = focusRingRect(63, 38);

    expect(ring.getAttribute('x')).toBe(String(expected.x));
    expect(ring.getAttribute('y')).toBe(String(expected.y));
    expect(ring.getAttribute('width')).toBe(String(expected.width));
    expect(ring.getAttribute('height')).toBe(String(expected.height));
    expect(ring.getAttribute('stroke')).toBe('var(--focus-ring)');
  });

  it('shows no in-tune badge while the string is out of tune', () => {
    renderUnit();

    expect(screen.queryByTestId(STRING_IN_TUNE)).toBeNull();
  });

  it('shows a check badge on the top indicator while the string is in tune', () => {
    renderUnit({ isInTune: true });

    const indicator = screen.getByTestId(STRING_INDICATOR);
    const badge = screen.getByTestId(STRING_IN_TUNE);

    expect(indicator).toContainElement(badge);
    expect(badge.querySelector('circle')?.getAttribute('fill')).toBe(
      'var(--in-tune)',
    );
    expect(badge.querySelector('path')?.getAttribute('d')).toBeTruthy();
  });

  it('keeps the in-tune badge compact when strings are tightly spaced', () => {
    renderUnit({ spacing: 4, isInTune: true });

    const radius = Number(
      screen
        .getByTestId(STRING_IN_TUNE)
        .querySelector('circle')
        ?.getAttribute('r'),
    );

    expect(radius).toBeLessThanOrEqual(4 / 2);
    expect(radius).toBeGreaterThan(0);
  });

  it('paints every color through a theme variable', () => {
    const { container } = renderUnit({
      isSelected: true,
      isInTune: true,
      isFocused: true,
    });

    paintAttributes(container).forEach((value) => {
      if (value === 'none' || value === 'transparent') {
        return;
      }

      expect(value).toMatch(/^var\(--[a-z0-9-]+\)$/);
    });
  });

  it('does not hardcode colors in inline styles', () => {
    const { container } = renderUnit();

    expectNoHardcodedColors(container);
  });
});
