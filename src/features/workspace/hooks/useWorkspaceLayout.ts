/**
 * Layout hook managing the resizable split between the tuning panel and audio editor,
 * persisting the divider percentage in localStorage and syncing CSS custom properties.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useLocalStorage } from '../../../hooks/useLocalStorage';

const STORAGE_KEY = 'workspace:divider-position';
const DEFAULT_DIVIDER_POSITION = 25; // percentage
const MIN_POSITION = 15;
const MAX_POSITION = 60;

/**
 * Manages split-pane divider state clamped to `[15%, 60%]` via pointer dragging
 * and keyboard navigation (`ArrowLeft`/`ArrowRight` by 2% or 5% with Shift, `Home` to reset).
 *
 * @returns Divider percentage, drag state, container ref, and pointer/keyboard handlers.
 */
export function useWorkspaceLayout() {
  const [dividerPosition, setDividerPosition] = useLocalStorage<number>(
    STORAGE_KEY,
    DEFAULT_DIVIDER_POSITION,
  );
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  // Synchronous drag flag read by document-level `mousemove` listeners without stale closures.
  const isDraggingRef = useRef(false);
  const startXRef = useRef<number>(0);
  const startPositionRef = useRef<number>(DEFAULT_DIVIDER_POSITION);

  const clampedPosition = Math.max(MIN_POSITION, Math.min(MAX_POSITION, dividerPosition));

  const handleMouseMove = useCallback(
    (event: MouseEvent) => {
      if (!isDraggingRef.current || !containerRef.current) {
        return;
      }

      const containerRect = containerRef.current.getBoundingClientRect();
      if (containerRect.width <= 0) {
        return;
      }

      const deltaX = event.clientX - startXRef.current;
      const deltaPercent = (deltaX / containerRect.width) * 100;
      const newPosition = Math.max(
        MIN_POSITION,
        Math.min(MAX_POSITION, startPositionRef.current + deltaPercent),
      );
      setDividerPosition(Math.round(newPosition * 10) / 10);
    },
    [setDividerPosition],
  );

  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false;
    setIsDragging(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  }, [handleMouseMove]);

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      isDraggingRef.current = true;
      setIsDragging(true);
      startXRef.current = event.clientX;
      startPositionRef.current = clampedPosition;
      // Attach document-level listeners so dragging stays responsive outside the divider handle.
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [clampedPosition, handleMouseMove, handleMouseUp],
  );

  // Ensure document drag listeners are detached if the workspace unmounts mid-drag.
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? 5 : 2;
      let newPosition = clampedPosition;

      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          newPosition = Math.max(MIN_POSITION, clampedPosition - step);
          break;
        case 'ArrowRight':
          event.preventDefault();
          newPosition = Math.min(MAX_POSITION, clampedPosition + step);
          break;
        case 'Home':
          event.preventDefault();
          newPosition = DEFAULT_DIVIDER_POSITION;
          break;
        default:
          return;
      }

      setDividerPosition(newPosition);
    },
    [clampedPosition, setDividerPosition],
  );

  // Mirror the clamped percentage to CSS custom properties consumed by the split-pane grid.
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.style.setProperty(
        '--tuning-panel-width',
        `${clampedPosition}%`,
      );
      containerRef.current.style.setProperty(
        '--audio-editor-width',
        `${100 - clampedPosition}%`,
      );
    }
  }, [clampedPosition]);

  return {
    dividerPosition: clampedPosition,
    isDragging,
    containerRef,
    handleMouseDown,
    handleKeyDown,
  };
}
