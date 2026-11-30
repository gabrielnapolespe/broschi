/**
 * Pure SVG geometry calculations for the interactive vertical-string instrument view.
 * Computes responsive viewBox height, evenly distributed string columns, indicator pills,
 * hit targets, keyboard focus rings, and note labels across arbitrary string counts.
 */
import { frequencyToNoteName } from './noteIdentification';
import type { TuningString } from '../types';

/** ViewBox width for the minimalist vertical string layout. */
export const VIEW_BOX_WIDTH = 240;
/** ViewBox height for the minimalist vertical string layout. */
export const VIEW_BOX_HEIGHT = 168;
/** Horizontal center of the viewBox. */
export const CENTER_X = VIEW_BOX_WIDTH / 2;

/** Horizontal padding kept between outer strings and viewBox edges. */
export const STRING_PADDING_X = 24;
/** Maximum horizontal spacing between adjacent vertical strings. */
export const MAX_STRING_SPACING = 38;

/** Top Y coordinate of the string indicator pill placed above each string. */
export const INDICATOR_TOP_Y = 12;
/** Height of the string indicator pill. */
export const INDICATOR_HEIGHT = 22;
/** Vertical center of the string indicator pill. */
export const INDICATOR_CENTER_Y = INDICATOR_TOP_Y + INDICATOR_HEIGHT / 2;
/** Corner radius of the string indicator pill. */
export const INDICATOR_CORNER_RADIUS = 6;
/** Maximum width of the string indicator pill. */
export const MAX_INDICATOR_WIDTH = 30;
/** Minimum width of the string indicator pill in dense tunings. */
export const MIN_INDICATOR_WIDTH = 8;

/** Top Y coordinate where each vertical string anchors (minimal nut rail). */
export const STRING_TOP_Y = 40;
/** Bottom Y coordinate where each vertical string terminates (anchor rail). */
export const STRING_BOTTOM_Y = 152;
/** Horizontal overhang of the subtle top and bottom anchor rails beyond outer strings. */
export const RAIL_OVERHANG = 10;

/** Maximum font size for string note labels inside the top indicator. */
export const MAX_LABEL_FONT_SIZE = 10;
/** Minimum font size for string note labels when compressed. */
export const MIN_LABEL_FONT_SIZE = 4;

/** Top Y coordinate of a string's invisible interactive hit target. */
export const HIT_RECT_Y = 8;
/** Height of a string's invisible interactive hit target (covers indicator and string). */
export const HIT_RECT_HEIGHT = 152;
/** Maximum width of a string's hit target when strings are generously spaced. */
export const MAX_HIT_RECT_WIDTH = 36;
/** Minimum width of a string's hit target in dense tunings. */
export const MIN_HIT_RECT_WIDTH = 8;
/** Padding added around the hit target to draw the keyboard focus ring. */
export const FOCUS_RING_PADDING = 2;

const STRING_BOTTOM_MARGIN = VIEW_BOX_HEIGHT - STRING_BOTTOM_Y;
const HIT_RECT_BOTTOM_MARGIN =
  VIEW_BOX_HEIGHT - (HIT_RECT_Y + HIT_RECT_HEIGHT);

function normalizeViewBoxHeight(viewBoxHeight: number): number {
  if (!Number.isFinite(viewBoxHeight)) {
    return VIEW_BOX_HEIGHT;
  }

  return Math.max(VIEW_BOX_HEIGHT, viewBoxHeight);
}

/**
 * Computes a viewBox height matching a container's aspect ratio so vertical
 * strings fill the available height without distorting top note indicators.
 */
export function computeViewBoxHeight(
  containerWidth: number,
  containerHeight: number,
): number {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0
  ) {
    return VIEW_BOX_HEIGHT;
  }

  return Math.max(
    VIEW_BOX_HEIGHT,
    Math.round(VIEW_BOX_WIDTH * (containerHeight / containerWidth)),
  );
}

/** Bottom Y coordinate where vertical strings terminate for a given viewBox height. */
export function stringBottomY(viewBoxHeight = VIEW_BOX_HEIGHT): number {
  return normalizeViewBoxHeight(viewBoxHeight) - STRING_BOTTOM_MARGIN;
}

/** Height of a string's invisible hit target for a given viewBox height. */
export function hitRectHeight(viewBoxHeight = VIEW_BOX_HEIGHT): number {
  return (
    normalizeViewBoxHeight(viewBoxHeight) -
    HIT_RECT_Y -
    HIT_RECT_BOTTOM_MARGIN
  );
}

/** Position of a single vertical string along the horizontal axis. */
export interface StringPosition {
  /** The tuning string this position belongs to. */
  tuningString: TuningString;
  /** Zero-based index of the string in the ordered tuning configuration. */
  index: number;
  /** Horizontal X coordinate of the vertical string and its top indicator. */
  x: number;
}

/** Computed geometry for all vertical strings in a tuning configuration. */
export interface StringGeometry {
  /** Horizontal spacing between adjacent strings (0 for a single string). */
  spacing: number;
  /** Left X bound of the horizontal anchor rails. */
  railStartX: number;
  /** Right X bound of the horizontal anchor rails. */
  railEndX: number;
  /** Per-string horizontal positions ordered left-to-right. */
  positions: StringPosition[];
}

/** Axis-aligned rectangle in SVG viewBox coordinates. */
export interface RectGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes evenly distributed horizontal positions for vertical strings.
 * Centers sparse tunings with comfortable spacing and compresses dense tunings
 * so every string stays inside the viewBox.
 */
export function computeStringGeometry(strings: TuningString[]): StringGeometry {
  const count = strings.length;
  const maxSpan = VIEW_BOX_WIDTH - STRING_PADDING_X * 2;
  const naturalSpan = MAX_STRING_SPACING * Math.max(count - 1, 0);
  const span = Math.min(naturalSpan, maxSpan);
  const spacing = count > 1 ? span / (count - 1) : 0;
  const firstX = count > 1 ? CENTER_X - span / 2 : CENTER_X;

  const positions: StringPosition[] = strings.map((tuningString, index) => ({
    tuningString,
    index,
    x: count > 1 ? firstX + index * spacing : CENTER_X,
  }));

  const railHalf = count > 1 ? span / 2 + RAIL_OVERHANG : MAX_INDICATOR_WIDTH / 2;

  return {
    spacing,
    railStartX: Math.max(STRING_PADDING_X / 2, CENTER_X - railHalf),
    railEndX: Math.min(VIEW_BOX_WIDTH - STRING_PADDING_X / 2, CENTER_X + railHalf),
    positions,
  };
}

/**
 * Computes the width of the top string indicator pill so adjacent indicators
 * never overlap even in dense tunings.
 */
export function indicatorWidth(spacing: number): number {
  if (!Number.isFinite(spacing) || spacing <= 0) {
    return MAX_INDICATOR_WIDTH;
  }

  return Math.min(
    MAX_INDICATOR_WIDTH,
    Math.max(MIN_INDICATOR_WIDTH, spacing - 4),
  );
}

/**
 * Computes a legible font size for the upright note label inside the top
 * indicator, adapting to both tight string spacing and longer custom labels.
 */
export function labelFontSize(spacing: number, label = ''): number {
  const pillWidth = indicatorWidth(spacing);
  const spacingBound = Math.min(
    MAX_LABEL_FONT_SIZE,
    Math.max(MIN_LABEL_FONT_SIZE, pillWidth * 0.36),
  );

  if (label.length <= 3) {
    return spacingBound;
  }

  const innerWidth = Math.max(pillWidth - 4, MIN_INDICATOR_WIDTH);
  const lengthBound = innerWidth / (label.length * 0.62);

  return Math.min(spacingBound, Math.max(MIN_LABEL_FONT_SIZE, lengthBound));
}

/**
 * Computes the width of a vertical string's invisible hit target.
 * Uses a wide target when spaced normally while staying strictly inside the
 * string column so neighboring strings do not steal pointer events.
 */
export function hitRectWidth(spacing: number): number {
  if (!Number.isFinite(spacing) || spacing <= 0) {
    return MAX_HIT_RECT_WIDTH;
  }

  return Math.min(
    MAX_HIT_RECT_WIDTH,
    Math.max(MIN_HIT_RECT_WIDTH, spacing - 2),
  );
}

/**
 * Computes the invisible interactive hit rectangle spanning both the top
 * indicator and the full vertical string.
 */
export function hitRect(
  centerX: number,
  spacing: number,
  viewBoxHeight = VIEW_BOX_HEIGHT,
): RectGeometry {
  const width = hitRectWidth(spacing);

  return {
    x: centerX - width / 2,
    y: HIT_RECT_Y,
    width,
    height: hitRectHeight(viewBoxHeight),
  };
}

/**
 * Computes the keyboard focus ring rectangle around a string unit.
 */
export function focusRingRect(
  centerX: number,
  spacing: number,
  viewBoxHeight = VIEW_BOX_HEIGHT,
): RectGeometry {
  const target = hitRect(centerX, spacing, viewBoxHeight);

  return {
    x: target.x - FOCUS_RING_PADDING,
    y: target.y - FOCUS_RING_PADDING,
    width: target.width + FOCUS_RING_PADDING * 2,
    height: target.height + FOCUS_RING_PADDING * 2,
  };
}

/**
 * Resolves the display label for a tuning string.
 * Prefers an explicit custom note name; falls back to deriving the note name
 * from the target frequency or "—" if invalid.
 */
export function resolveNoteLabel(tuningString: TuningString): string {
  const customNoteName = tuningString.customNoteName?.trim();

  if (customNoteName) {
    return customNoteName;
  }

  try {
    return frequencyToNoteName(tuningString.targetFrequency);
  } catch {
    return '—';
  }
}
