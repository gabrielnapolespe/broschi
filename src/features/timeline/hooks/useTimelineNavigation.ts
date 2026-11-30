/**
 * Hook connecting timeline viewport wheel/scroll interactions and toolbar
 * zoom/grid/snap/time-format controls to `useTimelineStore`.
 */
import { useCallback, type RefObject } from 'react';

import { useTimelineStore } from '../stores/useTimelineStore';

/**
 * Provides timeline navigation state, toolbar actions, and DOM event handlers
 * bound to the scrollable timeline viewport.
 *
 * @param scrollContainerRef Ref to the scrollable timeline viewport element.
 */
export function useTimelineNavigation(scrollContainerRef: RefObject<HTMLDivElement>) {
  const zoomLevel = useTimelineStore((state) => state.timeline.zoomLevel);
  const setZoom = useTimelineStore((state) => state.setZoom);
  const zoomIn = useTimelineStore((state) => state.zoomIn);
  const zoomOut = useTimelineStore((state) => state.zoomOut);
  const setScroll = useTimelineStore((state) => state.setScroll);
  const toggleGrid = useTimelineStore((state) => state.toggleGrid);
  const toggleSnap = useTimelineStore((state) => state.toggleSnap);
  const setSnapMode = useTimelineStore((state) => state.setSnapMode);
  const setTimeFormat = useTimelineStore((state) => state.setTimeFormat);
  const timeline = useTimelineStore((state) => state.timeline);

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      // Intercept Ctrl/Cmd + wheel gestures for multiplicative horizontal zoom.
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.15 : 0.85;
        setZoom(Math.round(zoomLevel * factor));
      }
    },
    [setZoom, zoomLevel],
  );

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setScroll(el.scrollLeft, el.scrollTop);
  }, [scrollContainerRef, setScroll]);

  return {
    timeline,
    zoomLevel,
    setZoom,
    zoomIn,
    zoomOut,
    toggleGrid,
    toggleSnap,
    setSnapMode,
    setTimeFormat,
    handleWheel,
    handleScroll,
  };
}
