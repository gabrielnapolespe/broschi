/**
 * Visual overlay highlighting the configured timeline loop region on the ruler row.
 */
import type { LoopRegion as LoopRegionData } from '../types';

interface LoopRegionProps {
  loop: LoopRegionData | null;
  zoomLevel: number;
}

/** Renders the positioned loop indicator bar when a valid loop span is defined. */
export function LoopRegion({ loop, zoomLevel }: LoopRegionProps) {
  if (!loop || loop.endTime <= loop.startTime) {
    return null;
  }

  const left = loop.startTime * zoomLevel;
  const width = Math.max(4, (loop.endTime - loop.startTime) * zoomLevel);

  return (
    <div
      className={`loop-region ${loop.enabled ? 'loop-region--enabled' : 'loop-region--disabled'}`}
      style={{ left: `${left}px`, width: `${width}px` }}
      role="region"
      data-testid="loop-region"
      aria-label={`Loop region ${loop.enabled ? 'enabled' : 'disabled'} from ${loop.startTime.toFixed(1)}s to ${loop.endTime.toFixed(1)}s`}
    >
      <div className="loop-region__bar" />
    </div>
  );
}
