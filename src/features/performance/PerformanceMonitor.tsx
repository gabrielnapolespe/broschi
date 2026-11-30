/**
 * Lightweight diagnostics readout polling Web Audio engine state, output latency,
 * audio buffer cache usage, and current workspace track/clip counts.
 */
import { useEffect, useState } from 'react';

import { AudioEngine } from '../audio-engine/AudioEngine';
import { useTimelineStore } from '../timeline/stores/useTimelineStore';
import { useTrackStore } from '../tracks/stores/useTrackStore';

/** Snapshot of runtime audio engine and workspace metrics displayed by {@link PerformanceMonitor}. */
interface PerformanceMetrics {
  audioState: AudioContextState | 'uninitialized';
  /** AudioContext output latency in milliseconds, rounded to 0.1 ms. */
  outputLatencyMs: number;
  cacheEntries: number;
  /** Decoded audio buffer cache footprint in megabytes (MiB), rounded to 0.01 MB. */
  cacheSizeMb: number;
  trackCount: number;
  clipCount: number;
}

/**
 * Renders an `<aside>` telemetry strip that samples {@link AudioEngine} diagnostics
 * immediately on mount/count changes and on a 2-second polling interval.
 */
export function PerformanceMonitor() {
  const trackCount = useTrackStore((s) => s.tracks.length);
  const clipCount = useTimelineStore((s) => s.clips.length);
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    audioState: 'uninitialized',
    outputLatencyMs: 0,
    cacheEntries: 0,
    cacheSizeMb: 0,
    trackCount,
    clipCount,
  });

  useEffect(() => {
    const collect = () => {
      const engine = AudioEngine.getInstance();
      // Read the context synchronously without triggering lazy AudioContext creation.
      const ctx = engine.getContextSync();
      const stats = engine.getCacheStats();
      // Convert AudioContext.outputLatency from seconds to milliseconds when supported by the browser.
      const latency =
        ctx && 'outputLatency' in ctx && typeof ctx.outputLatency === 'number'
          ? ctx.outputLatency * 1000
          : 0;

      setMetrics({
        audioState: ctx?.state ?? 'uninitialized',
        outputLatencyMs: Math.round(latency * 10) / 10,
        cacheEntries: stats.entries,
        cacheSizeMb: Math.round((stats.size / (1024 * 1024)) * 100) / 100,
        trackCount: useTrackStore.getState().tracks.length,
        clipCount: useTimelineStore.getState().clips.length,
      });
    };

    collect();
    const timer = window.setInterval(collect, 2000);
    return () => window.clearInterval(timer);
  }, [trackCount, clipCount]);

  return (
    <aside
      className="performance-monitor"
      aria-label="Audio engine diagnostics"
      data-testid="performance-monitor"
    >
      <span>Audio: {metrics.audioState}</span>
      <span>Latency: {metrics.outputLatencyMs}ms</span>
      <span>
        Cache: {metrics.cacheEntries} ({metrics.cacheSizeMb} MB)
      </span>
      <span>
        Tracks: {metrics.trackCount} · Clips: {metrics.clipCount}
      </span>
    </aside>
  );
}
