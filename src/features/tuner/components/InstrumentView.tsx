/**
 * Interactive SVG instrument view rendering all strings of the active tuning
 * configuration as an accessible ARIA radiogroup with roving tabindex and
 * responsive `ResizeObserver` height scaling.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useActiveStringInTune } from '../hooks/useActiveStringInTune';
import { useTunerStore } from '../stores/useTunerStore';
import {
  STRING_TOP_Y,
  VIEW_BOX_HEIGHT,
  VIEW_BOX_WIDTH,
  computeStringGeometry,
  computeViewBoxHeight,
  resolveNoteLabel,
  stringBottomY,
} from '../services/instrumentViewLayout';
import type { TuningString } from '../types';
import { InstrumentStringUnit } from './InstrumentStringUnit';

/**
 * Accessible name of a string radio: the note, the position inside the
 * instrument and the target frequency. The position keeps repeated notes
 * distinguishable for screen reader users.
 */
function describeString(
  tuningString: TuningString,
  index: number,
  total: number,
): string {
  const label = resolveNoteLabel(tuningString);
  const frequency = Number.isFinite(tuningString.targetFrequency)
    ? tuningString.targetFrequency.toFixed(2)
    : '—';

  return `${label}, string ${index + 1} of ${total}, ${frequency} Hz`;
}

/**
 * Renders the active tuning configuration's strings as a vertical SVG layout.
 *
 * Supports direct pointer/touch selection, roving-tabindex keyboard navigation
 * across the string radiogroup, live in-tune badge indication on the active
 * string, and dynamic vertical viewBox scaling via `ResizeObserver`.
 */
export function InstrumentView() {
  const tuningConfigs = useTunerStore((state) => state.tuningConfigs);
  const activeTuningConfigId = useTunerStore(
    (state) => state.activeTuningConfigId,
  );
  const activeStringId = useTunerStore((state) => state.activeStringId);
  const setActiveString = useTunerStore((state) => state.setActiveString);
  const isActiveStringInTune = useActiveStringInTune();

  const svgRef = useRef<SVGSVGElement>(null);
  const [focusedStringId, setFocusedStringId] = useState<string | null>(null);
  const [hoveredStringId, setHoveredStringId] = useState<string | null>(null);
  const [viewBoxHeight, setViewBoxHeight] = useState<number>(VIEW_BOX_HEIGHT);

  const activeConfig = tuningConfigs.find(
    (config) => config.id === activeTuningConfigId,
  );

  const strings = useMemo(
    () =>
      activeConfig
        ? [...activeConfig.strings].sort(
            (left, right) => left.order - right.order,
          )
        : [],
    [activeConfig],
  );

  const hasStrings = Boolean(activeConfig && strings.length > 0);

  // Keep SVG viewBox height aligned with the rendered container aspect ratio so
  // vertical strings stretch cleanly without distorting horizontal spacing.
  useEffect(() => {
    if (!hasStrings) {
      return;
    }

    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === 'undefined') {
      return;
    }

    const syncViewBoxHeight = (width: number, height: number) => {
      const nextHeight = computeViewBoxHeight(width, height);
      setViewBoxHeight((current) => (current === nextHeight ? current : nextHeight));
    };

    const rect = svg.getBoundingClientRect();
    syncViewBoxHeight(rect.width, rect.height);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      syncViewBoxHeight(entry.contentRect.width, entry.contentRect.height);
    });

    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasStrings]);

  const geometry = computeStringGeometry(strings);
  const bottomY = stringBottomY(viewBoxHeight);

  /**
   * The single tab stop of the radio group. It follows the selection and falls
   * back to the first string so the group stays reachable when nothing is
   * selected yet.
   */
  const tabStopId = strings.some(
    (tuningString) => tuningString.id === activeStringId,
  )
    ? activeStringId
    : (strings[0]?.id ?? null);

  /** Moves the DOM focus to the radio of a string. */
  const focusStringElement = useCallback((stringId: string) => {
    const svg = svgRef.current;

    if (!svg) {
      return;
    }

    const units = svg.querySelectorAll<SVGGElement>('[role="radio"]');

    for (const unit of units) {
      const unitId = unit.getAttribute('data-string-id');
      if (unitId === stringId) {
        // Update tabIndex imperatively before .focus() so SVG focus succeeds synchronously
        unit.setAttribute('tabIndex', '0');
        unit.focus();
      } else {
        unit.setAttribute('tabIndex', '-1');
      }
    }
  }, []);

  const handleSelect = useCallback(
    (stringId: string) => {
      setActiveString(stringId);
      setFocusedStringId(stringId);
    },
    [setActiveString],
  );

  const handleFocus = useCallback((stringId: string) => {
    setFocusedStringId(stringId);
  }, []);

  const handleBlur = useCallback((stringId: string) => {
    setFocusedStringId((current) => (current === stringId ? null : current));
  }, []);

  const handleHoverChange = useCallback((stringId: string, hovered: boolean) => {
    setHoveredStringId((current) => {
      if (hovered) {
        return stringId;
      }

      return current === stringId ? null : current;
    });
  }, []);

  /**
   * Radio group keyboard model: arrow keys and Home/End move the selection
   * across vertical strings, and focus follows it.
   */
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<SVGGElement>) => {
      if (strings.length === 0) {
        return;
      }

      const currentId = focusedStringId ?? tabStopId;
      const currentIndex = strings.findIndex(
        (tuningString) => tuningString.id === currentId,
      );
      const baseIndex = currentIndex === -1 ? 0 : currentIndex;

      let nextIndex = baseIndex;

      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowUp':
          nextIndex = (baseIndex - 1 + strings.length) % strings.length;
          break;
        case 'ArrowRight':
        case 'ArrowDown':
          nextIndex = (baseIndex + 1) % strings.length;
          break;
        case 'Home':
          nextIndex = 0;
          break;
        case 'End':
          nextIndex = strings.length - 1;
          break;
        default:
          return;
      }

      const nextString = strings[nextIndex];

      if (!nextString) {
        return;
      }

      event.preventDefault();
      setActiveString(nextString.id);
      setFocusedStringId(nextString.id);
      focusStringElement(nextString.id);
    },
    [focusedStringId, focusStringElement, setActiveString, strings, tabStopId],
  );

  if (!activeConfig || activeConfig.strings.length === 0) {
    return <p role="status">No active tuning configuration.</p>;
  }

  return (
    <svg
      ref={svgRef}
      aria-label={`Instrument view: ${activeConfig.name} with ${strings.length} strings`}
      data-testid="instrument-view"
      preserveAspectRatio="xMidYMid meet"
      role="group"
      style={{ width: '100%', height: '100%', display: 'block' }}
      viewBox={`0 0 ${VIEW_BOX_WIDTH} ${viewBoxHeight}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g aria-hidden="true">
        <line
          data-testid="instrument-nut-rail"
          stroke="var(--border)"
          strokeLinecap="round"
          strokeWidth={1.5}
          x1={geometry.railStartX}
          x2={geometry.railEndX}
          y1={STRING_TOP_Y}
          y2={STRING_TOP_Y}
        />

        <line
          data-testid="instrument-bridge-rail"
          stroke="var(--border-subtle)"
          strokeLinecap="round"
          strokeWidth={1}
          x1={geometry.railStartX}
          x2={geometry.railEndX}
          y1={bottomY}
          y2={bottomY}
        />
      </g>

      <g aria-label="Strings" role="radiogroup">
        {geometry.positions.map((position, index) => (
          <InstrumentStringUnit
            key={position.tuningString.id}
            accessibleName={describeString(
              position.tuningString,
              index,
              strings.length,
            )}
            isFocused={position.tuningString.id === focusedStringId}
            isHovered={position.tuningString.id === hoveredStringId}
            isInTune={
              position.tuningString.id === activeStringId && isActiveStringInTune
            }
            isSelected={position.tuningString.id === activeStringId}
            onBlur={handleBlur}
            onFocus={handleFocus}
            onHoverChange={handleHoverChange}
            onKeyDown={handleKeyDown}
            onSelect={handleSelect}
            position={{ x: position.x }}
            spacing={geometry.spacing}
            tabIndex={position.tuningString.id === tabStopId ? 0 : -1}
            tuningString={position.tuningString}
            viewBoxHeight={viewBoxHeight}
          />
        ))}
      </g>
    </svg>
  );
}
