/**
 * Interactive timeline ruler displaying zoom-adaptive major/minor ticks in clock
 * or bars:beats notation, with click-to-seek and drag-to-select playback ranges.
 */
import { useCallback, useRef } from 'react';

import {
  formatBarsBeats,
  formatTime,
  getTickInterval,
  type TimeFormat,
} from '../types';

interface TimeRulerProps {
  duration: number;
  zoomLevel: number;
  timeFormat: TimeFormat;
  bpm: number;
  beatsPerBar: number;
  onSeek: (time: number) => void;
  onSelectRange: (startTime: number, endTime: number) => void;
}

/**
 * Renders the top timeline ruler and translates pointer clicks and drags into
 * playhead seek or playback range selection callbacks.
 */
export function TimeRuler({
  duration,
  zoomLevel,
  timeFormat,
  bpm,
  beatsPerBar,
  onSeek,
  onSelectRange,
}: TimeRulerProps) {
  const rulerRef = useRef<HTMLDivElement>(null);
  const dragStartTimeRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const totalWidth = Math.max(600, Math.ceil(duration * zoomLevel));
  const majorStep = getTickInterval(zoomLevel);

  const clientXToTime = useCallback(
    (clientX: number): number => {
      const rect = rulerRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      const offsetX = Math.max(0, clientX - rect.left);
      return offsetX / zoomLevel;
    },
    [zoomLevel],
  );

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      const startTime = clientXToTime(event.clientX);
      dragStartTimeRef.current = startTime;
      didDragRef.current = false;

      const handleMove = (moveEvent: MouseEvent) => {
        if (dragStartTimeRef.current === null) return;
        const currentTime = clientXToTime(moveEvent.clientX);
        // Require >4px pointer travel before treating the gesture as a range drag instead of a click seek.
        if (Math.abs(currentTime - dragStartTimeRef.current) * zoomLevel > 4) {
          didDragRef.current = true;
          onSelectRange(dragStartTimeRef.current, currentTime);
        }
      };

      const handleUp = (upEvent: MouseEvent) => {
        document.removeEventListener('mousemove', handleMove);
        document.removeEventListener('mouseup', handleUp);
        if (!didDragRef.current && dragStartTimeRef.current !== null) {
          onSeek(clientXToTime(upEvent.clientX));
        }
        dragStartTimeRef.current = null;
        didDragRef.current = false;
      };

      document.addEventListener('mousemove', handleMove);
      document.addEventListener('mouseup', handleUp);
    },
    [clientXToTime, onSeek, onSelectRange, zoomLevel],
  );

  const ticks: { time: number; left: number; label: string; isMajor: boolean }[] = [];
  const minorStep = majorStep / 2;
  // Cap total rendered ticks to keep DOM node count bounded on long, highly zoomed timelines.
  const maxSteps = Math.min(2000, Math.ceil(duration / minorStep));

  for (let i = 0; i <= maxSteps; i++) {
    const time = Number((i * minorStep).toFixed(4));
    const isMajor = i % 2 === 0;
    ticks.push({
      time,
      left: time * zoomLevel,
      label: isMajor
        ? timeFormat === 'bars'
          ? formatBarsBeats(time, bpm, beatsPerBar)
          : formatTime(time).slice(0, 8)
        : '',
      isMajor,
    });
  }

  return (
    <div
      ref={rulerRef}
      className="time-ruler"
      style={{ width: `${totalWidth}px` }}
      onMouseDown={handleMouseDown}
      role="slider"
      aria-label="Timeline ruler. Click to seek or drag to select playback range."
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={0}
      tabIndex={0}
      data-testid="time-ruler"
    >
      {ticks.map((tick) => (
        <div
          key={tick.time}
          className={`time-ruler__tick ${tick.isMajor ? 'time-ruler__tick--major' : 'time-ruler__tick--minor'}`}
          style={{ left: `${tick.left}px` }}
        >
          {tick.isMajor && (
            <span className="time-ruler__label">{tick.label}</span>
          )}
        </div>
      ))}
    </div>
  );
}
