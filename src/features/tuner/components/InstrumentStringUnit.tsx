/**
 * Stateless SVG radio-group item representing a single vertical instrument
 * string with its top note indicator, bottom anchor, optional in-tune badge,
 * keyboard focus ring, and expanded touch hit area.
 */

import {
  INDICATOR_CENTER_Y,
  INDICATOR_CORNER_RADIUS,
  INDICATOR_HEIGHT,
  INDICATOR_TOP_Y,
  STRING_TOP_Y,
  VIEW_BOX_HEIGHT,
  focusRingRect,
  hitRect,
  indicatorWidth,
  labelFontSize,
  resolveNoteLabel,
  stringBottomY,
} from '../services/instrumentViewLayout';
import type { TuningString } from '../types';

const SELECTED_STROKE_COLOR = 'var(--accent)';
const DEFAULT_STROKE_COLOR = 'var(--instrument-string)';
const HOVER_STROKE_COLOR = 'var(--text-primary)';

const SELECTED_STROKE_WIDTH = 3;
const HOVER_STROKE_WIDTH = 2;
const DEFAULT_STROKE_WIDTH = 1.5;

const ANCHOR_DOT_SELECTED_RADIUS = 2.5;
const ANCHOR_DOT_DEFAULT_RADIUS = 1.75;

const INDICATOR_IDLE_FILL = 'var(--bg-elevated)';
const INDICATOR_SELECTED_FILL = 'var(--accent)';
const INDICATOR_IDLE_BORDER = 'var(--border)';
const INDICATOR_HOVER_BORDER = 'var(--text-primary)';
const INDICATOR_SELECTED_BORDER = 'var(--accent)';

const LABEL_IDLE_COLOR = 'var(--text-primary)';
const LABEL_SELECTED_COLOR = 'var(--accent-contrast)';

const IN_TUNE_COLOR = 'var(--in-tune)';
const IN_TUNE_ICON_COLOR = 'var(--bg-primary)';
const IN_TUNE_BADGE_MAX_RADIUS = 4.5;
const IN_TUNE_BADGE_MIN_RADIUS = 1.5;
/** Upright check mark drawn around the origin, scaled to the badge radius. */
const IN_TUNE_CHECK_PATH = 'M -2 0.1 L -0.6 1.5 L 2.1 -1.4';

const FOCUS_RING_COLOR = 'var(--focus-ring)';
const FOCUS_RING_STROKE_WIDTH = 2;

/** Horizontal placement of a vertical string in viewBox units. */
export interface InstrumentStringUnitPosition {
  /** Horizontal X coordinate of the vertical string and its top indicator. */
  x: number;
}

export interface InstrumentStringUnitProps {
  /** The string to render. Identity comes from `id`, never from the label. */
  tuningString: TuningString;
  /** Placement of the vertical string across the instrument view. */
  position: InstrumentStringUnitPosition;
  /** Horizontal distance between neighbouring strings; sizes targets and indicator. */
  spacing: number;
  /** ViewBox height in SVG units; extends the vertical string and hit area cleanly. */
  viewBoxHeight?: number;
  /** Whether this string is the selected one. */
  isSelected: boolean;
  /** Whether the detected pitch is in tune with this string. */
  isInTune: boolean;
  /** Whether the keyboard focus ring is drawn. */
  isFocused: boolean;
  /** Whether the pointer currently hovers this string. */
  isHovered: boolean;
  /** Roving tabindex: `0` marks the tab stop of the radio group, `-1` the rest. */
  tabIndex: number;
  /** Accessible name of the radio, for example "E2, string 1 of 6, 82.41 Hz". */
  accessibleName: string;
  /** Called when the string is clicked or tapped. */
  onSelect: (stringId: string) => void;
  /** Called when the string receives keyboard focus. */
  onFocus: (stringId: string) => void;
  /** Called when the string loses keyboard focus. */
  onBlur: (stringId: string) => void;
  /** Called when the pointer enters or leaves the string. */
  onHoverChange: (stringId: string, hovered: boolean) => void;
  /** Called when a key is pressed on this string (for radio group navigation). */
  onKeyDown?: (event: React.KeyboardEvent<SVGGElement>, stringId: string) => void;
}

/**
 * Radius of the in-tune badge. Stays compact in dense tunings so adjacent
 * strings never visually collide.
 */
function inTuneBadgeRadius(spacing: number): number {
  if (!Number.isFinite(spacing) || spacing <= 0) {
    return IN_TUNE_BADGE_MAX_RADIUS;
  }

  return Math.min(
    IN_TUNE_BADGE_MAX_RADIUS,
    Math.max(IN_TUNE_BADGE_MIN_RADIUS, spacing / 2 - 0.5),
  );
}

/**
 * Radio group item for a single minimalist vertical string: an upright note
 * indicator placed directly on top of the string, the vertical string line
 * with its bottom anchor, the optional in-tune badge, the invisible touch
 * target and the keyboard focus ring.
 *
 * The component holds no state and registers no listeners of its own. It
 * forwards the pointer, focus and hover events of the instrument view that
 * owns the selection.
 */
export function InstrumentStringUnit({
  tuningString,
  position,
  spacing,
  viewBoxHeight = VIEW_BOX_HEIGHT,
  isSelected,
  isInTune,
  isFocused,
  isHovered,
  tabIndex,
  accessibleName,
  onSelect,
  onFocus,
  onBlur,
  onHoverChange,
  onKeyDown,
}: InstrumentStringUnitProps) {
  const { x } = position;
  const label = resolveNoteLabel(tuningString);
  const pillWidth = indicatorWidth(spacing);
  const fontSize = labelFontSize(spacing, label);

  const bottomY = stringBottomY(viewBoxHeight);
  const target = hitRect(x, spacing, viewBoxHeight);
  const ring = focusRingRect(x, spacing, viewBoxHeight);
  const badgeRadius = inTuneBadgeRadius(spacing);

  const strokeColor = isSelected
    ? SELECTED_STROKE_COLOR
    : isHovered
      ? HOVER_STROKE_COLOR
      : DEFAULT_STROKE_COLOR;
  const strokeWidth = isSelected
    ? SELECTED_STROKE_WIDTH
    : isHovered
      ? HOVER_STROKE_WIDTH
      : DEFAULT_STROKE_WIDTH;

  const indicatorFill = isSelected
    ? INDICATOR_SELECTED_FILL
    : INDICATOR_IDLE_FILL;
  const indicatorStroke = isSelected
    ? INDICATOR_SELECTED_BORDER
    : isHovered
      ? INDICATOR_HOVER_BORDER
      : INDICATOR_IDLE_BORDER;
  const labelColor = isSelected ? LABEL_SELECTED_COLOR : LABEL_IDLE_COLOR;

  const badgeX = x + pillWidth / 2 - 1;
  const badgeY = INDICATOR_TOP_Y + 1;
  const badgeScale = badgeRadius / IN_TUNE_BADGE_MAX_RADIUS;
  const inTuneCheckTransform = `translate(${badgeX} ${badgeY}) scale(${badgeScale})`;

  return (
    <g
      aria-checked={isSelected}
      aria-label={accessibleName}
      className="instrument-string__unit"
      data-string-id={tuningString.id}
      data-string-order={tuningString.order}
      data-testid="instrument-string-unit"
      onBlur={() => onBlur(tuningString.id)}
      onClick={() => onSelect(tuningString.id)}
      onFocus={() => onFocus(tuningString.id)}
      onKeyDown={(event) => onKeyDown?.(event, tuningString.id)}
      onMouseEnter={() => onHoverChange(tuningString.id, true)}
      onMouseLeave={() => onHoverChange(tuningString.id, false)}
      role="radio"
      style={{ cursor: 'pointer' }}
      tabIndex={tabIndex}
    >
      {/* Hide decorative SVG shapes so assistive tech announces only the radio's aria-label */}
      <g aria-hidden="true">
        {isFocused ? (
          <rect
            data-testid="instrument-string-focus-ring"
            fill="none"
            height={ring.height}
            rx={INDICATOR_CORNER_RADIUS}
            stroke={FOCUS_RING_COLOR}
            strokeWidth={FOCUS_RING_STROKE_WIDTH}
            width={ring.width}
            x={ring.x}
            y={ring.y}
          />
        ) : null}

        <line
          className="instrument-string__line"
          data-active={isSelected ? 'true' : 'false'}
          data-string-id={tuningString.id}
          data-string-order={tuningString.order}
          data-testid="instrument-string"
          stroke={strokeColor}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
          x1={x}
          x2={x}
          y1={STRING_TOP_Y}
          y2={bottomY}
        />

        <circle
          className="instrument-string__anchor"
          cx={x}
          cy={bottomY}
          fill={strokeColor}
          r={isSelected ? ANCHOR_DOT_SELECTED_RADIUS : ANCHOR_DOT_DEFAULT_RADIUS}
        />

        <g
          data-active={isSelected ? 'true' : 'false'}
          data-testid="instrument-string-indicator"
        >
          <rect
            className="instrument-string__indicator"
            fill={indicatorFill}
            height={INDICATOR_HEIGHT}
            rx={INDICATOR_CORNER_RADIUS}
            stroke={indicatorStroke}
            strokeWidth={1}
            width={pillWidth}
            x={x - pillWidth / 2}
            y={INDICATOR_TOP_Y}
          />

          <text
            data-testid="instrument-string-note"
            dominantBaseline="central"
            fill={labelColor}
            fontSize={fontSize}
            fontWeight={isSelected ? 700 : 600}
            textAnchor="middle"
            x={x}
            y={INDICATOR_CENTER_Y}
          >
            {label}
          </text>

          {isInTune ? (
            <g data-testid="instrument-string-in-tune">
              <circle
                cx={badgeX}
                cy={badgeY}
                fill={IN_TUNE_COLOR}
                r={badgeRadius}
                stroke={IN_TUNE_ICON_COLOR}
                strokeWidth={1}
              />
              <path
                d={IN_TUNE_CHECK_PATH}
                fill="none"
                stroke={IN_TUNE_ICON_COLOR}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.3}
                transform={inTuneCheckTransform}
              />
            </g>
          ) : null}
        </g>

        {/* Transparent hit overlay sits on top so thin strings remain easy to tap/click */}
        <rect
          data-testid="instrument-string-hit"
          fill="transparent"
          height={target.height}
          width={target.width}
          x={target.x}
          y={target.y}
        />
      </g>
    </g>
  );
}
