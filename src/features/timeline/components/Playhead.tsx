/**
 * Draggable vertical playhead indicator with optional 60fps direct-DOM time sync
 * to avoid React re-renders on every animation frame during playback.
 */
import { useCallback, useEffect, useRef } from 'react';

import { formatTime } from '../types';

interface PlayheadProps {
  currentTime: number;
  zoomLevel: number;
  onSeek: (time: number) => void;
  /** Optional external subscription for 60fps direct DOM sync without React re-renders. */
  subscribeToTime?: (listener: (time: number) => void) => () => void;
}

/**
 * Renders the timeline playhead handle and vertical cursor line, supporting
 * pointer scrubbing and high-frequency external clock subscriptions.
 */
export function Playhead({
  currentTime,
  zoomLevel,
  onSeek,
  subscribeToTime,
}: PlayheadProps) {
  const playheadRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  // Mirror zoomLevel in a ref so live subscription and drag callbacks stay fresh without resubscribing.
  const zoomRef = useRef(zoomLevel);
  zoomRef.current = zoomLevel;

  const updateDomPosition = useCallback((time: number) => {
    // Mutate transform and textContent directly for GPU-composited 60fps tracking without re-rendering.
    if (playheadRef.current) {
      playheadRef.current.style.transform = `translate3d(${time * zoomRef.current}px, 0, 0)`;
    }
    if (labelRef.current) {
      labelRef.current.textContent = formatTime(time).slice(0, 8);
    }
  }, []);

  useEffect(() => {
    updateDomPosition(currentTime);
  }, [currentTime, zoomLevel, updateDomPosition]);

  useEffect(() => {
    if (!subscribeToTime) {
      return;
    }
    return subscribeToTime((liveTime) => {
      updateDomPosition(liveTime);
    });
  }, [subscribeToTime, updateDomPosition]);

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      const parent = playheadRef.current?.parentElement;
      if (!parent) return;

      const handleMove = (moveEvent: MouseEvent) => {
        const rect = parent.getBoundingClientRect();
        const x = Math.max(0, moveEvent.clientX - rect.left);
        const newTime = x / zoomRef.current;
        updateDomPosition(newTime);
        onSeek(newTime);
      };

      const handleUp = () => {
        document.removeEventListener('mousemove', handleMove);
        document.removeEventListener('mouseup', handleUp);
      };

      document.addEventListener('mousemove', handleMove);
      document.addEventListener('mouseup', handleUp);
    },
    [onSeek, updateDomPosition],
  );

  return (
    <div
      ref={playheadRef}
      className="playhead"
      style={{ transform: `translate3d(${currentTime * zoomLevel}px, 0, 0)` }}
      data-testid="playhead"
    >
      <div
        className="playhead__head"
        onMouseDown={handleMouseDown}
        role="presentation"
        title="Drag to seek"
      >
        <span ref={labelRef} className="playhead__label">
          {formatTime(currentTime).slice(0, 8)}
        </span>
      </div>
      <div className="playhead__line" aria-hidden="true" />
    </div>
  );
}
