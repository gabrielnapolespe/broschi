/**
 * Unit tests for `instrumentViewLayout` SVG geometry helpers, covering string spacing,
 * indicator/font scaling, hit targets, focus rings, and dynamic portrait viewBox sizing.
 */
import { describe, expect, it } from 'vitest';

import {
  CENTER_X,
  FOCUS_RING_PADDING,
  HIT_RECT_HEIGHT,
  HIT_RECT_Y,
  MAX_HIT_RECT_WIDTH,
  MAX_INDICATOR_WIDTH,
  MAX_LABEL_FONT_SIZE,
  MIN_HIT_RECT_WIDTH,
  MIN_INDICATOR_WIDTH,
  MIN_LABEL_FONT_SIZE,
  STRING_BOTTOM_Y,
  VIEW_BOX_HEIGHT,
  VIEW_BOX_WIDTH,
  computeStringGeometry,
  computeViewBoxHeight,
  focusRingRect,
  hitRect,
  hitRectHeight,
  hitRectWidth,
  indicatorWidth,
  labelFontSize,
  stringBottomY,
} from './instrumentViewLayout';
import type { TuningString } from '../types';

function buildStrings(count: number): TuningString[] {
  return Array.from({ length: count }, (_unused, index) => ({
    id: `string-${index}`,
    label: `String ${index + 1}`,
    targetFrequency: 82.41 * 2 ** (index / 12),
    order: index,
  }));
}

describe('computeStringGeometry', () => {
  it('centers a single string horizontally', () => {
    const geometry = computeStringGeometry(buildStrings(1));

    expect(geometry.positions).toHaveLength(1);
    expect(geometry.positions[0]?.x).toBe(CENTER_X);
    expect(geometry.spacing).toBe(0);
  });

  it('orders strings left-to-right and keeps dense tunings inside the viewBox', () => {
    const geometry = computeStringGeometry(buildStrings(24));
    const xs = geometry.positions.map((p) => p.x);

    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(Math.min(...xs)).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(VIEW_BOX_WIDTH);
    expect(geometry.railStartX).toBeGreaterThan(0);
    expect(geometry.railEndX).toBeLessThan(VIEW_BOX_WIDTH);
  });
});

describe('indicatorWidth & labelFontSize', () => {
  it('uses the full indicator width for single or widely spaced strings', () => {
    expect(indicatorWidth(0)).toBe(MAX_INDICATOR_WIDTH);
    expect(indicatorWidth(38)).toBe(MAX_INDICATOR_WIDTH);
  });

  it('shrinks indicator width without going below the minimum for dense tunings', () => {
    expect(indicatorWidth(20)).toBe(16);
    expect(indicatorWidth(6)).toBe(MIN_INDICATOR_WIDTH);
  });

  it('scales font size down for long custom note names', () => {
    const shortSize = labelFontSize(38, 'E2');
    const longSize = labelFontSize(38, 'Mi grave');

    expect(shortSize).toBe(MAX_LABEL_FONT_SIZE);
    expect(longSize).toBeLessThan(shortSize);
    expect(longSize).toBeGreaterThanOrEqual(MIN_LABEL_FONT_SIZE);
  });
});

describe('hitRectWidth', () => {
  it('uses the maximum width when spacing is zero or non-finite', () => {
    expect(hitRectWidth(0)).toBe(MAX_HIT_RECT_WIDTH);
    expect(hitRectWidth(Number.NaN)).toBe(MAX_HIT_RECT_WIDTH);
    expect(hitRectWidth(Number.POSITIVE_INFINITY)).toBe(MAX_HIT_RECT_WIDTH);
  });

  it('fits within the column without falling below the minimum width', () => {
    expect(hitRectWidth(38)).toBe(MAX_HIT_RECT_WIDTH);
    expect(hitRectWidth(20)).toBe(18);
    expect(hitRectWidth(4)).toBe(MIN_HIT_RECT_WIDTH);
  });
});

describe('hitRect', () => {
  it('spans from above the top indicator down to the bottom of the vertical string', () => {
    const rect = hitRect(120, 38);

    expect(rect.y).toBe(HIT_RECT_Y);
    expect(rect.height).toBe(HIT_RECT_HEIGHT);
  });

  it('centers the target horizontally on the vertical string', () => {
    const rect = hitRect(120, 38);

    expect(rect.width).toBe(hitRectWidth(38));
    expect(rect.x + rect.width / 2).toBe(120);
  });
});

describe('focusRingRect', () => {
  it('expands the hit target by the focus ring padding on every side', () => {
    const target = hitRect(120, 38);
    const ring = focusRingRect(120, 38);

    expect(ring.x).toBe(target.x - FOCUS_RING_PADDING);
    expect(ring.y).toBe(target.y - FOCUS_RING_PADDING);
    expect(ring.width).toBe(target.width + FOCUS_RING_PADDING * 2);
    expect(ring.height).toBe(target.height + FOCUS_RING_PADDING * 2);
  });

  it('stays inside the viewBox for standard 6-string and dense 24-string instruments', () => {
    for (const count of [1, 4, 6, 24]) {
      const geometry = computeStringGeometry(buildStrings(count));

      for (const position of geometry.positions) {
        const ring = focusRingRect(position.x, geometry.spacing);

        expect(ring.x).toBeGreaterThanOrEqual(0);
        expect(ring.y).toBeGreaterThanOrEqual(0);
        expect(ring.x + ring.width).toBeLessThanOrEqual(VIEW_BOX_WIDTH);
        expect(ring.y + ring.height).toBeLessThanOrEqual(VIEW_BOX_HEIGHT);
      }
    }
  });
});

describe('vertical viewBox scaling', () => {
  it('computes a taller viewBox height for portrait containers and clamps wide or invalid containers', () => {
    expect(computeViewBoxHeight(300, 480)).toBe(384);
    expect(computeViewBoxHeight(400, 200)).toBe(VIEW_BOX_HEIGHT);
    expect(computeViewBoxHeight(0, 500)).toBe(VIEW_BOX_HEIGHT);
    expect(computeViewBoxHeight(300, Number.NaN)).toBe(VIEW_BOX_HEIGHT);
  });

  it('extends string bottom, hit target and focus ring inside a taller viewBox', () => {
    const tallHeight = 384;

    expect(stringBottomY()).toBe(STRING_BOTTOM_Y);
    expect(stringBottomY(tallHeight)).toBe(tallHeight - (VIEW_BOX_HEIGHT - STRING_BOTTOM_Y));
    expect(hitRectHeight(tallHeight)).toBeGreaterThan(HIT_RECT_HEIGHT);

    const target = hitRect(120, 38, tallHeight);
    const ring = focusRingRect(120, 38, tallHeight);

    expect(target.y).toBe(HIT_RECT_Y);
    expect(target.height).toBe(hitRectHeight(tallHeight));
    expect(ring.y).toBeGreaterThanOrEqual(0);
    expect(ring.y + ring.height).toBeLessThanOrEqual(tallHeight);
  });
});
