/**
 * HiDPI HTML5 Canvas component that renders a downsampled min/max audio peak
 * envelope for a clip's visible trim slice inside `requestAnimationFrame`.
 */
import { useEffect, useRef } from 'react';

interface WaveformProps {
  clipId: string;
  peaks: Float32Array | null;
  width: number;
  height: number;
  color: string;
  /** Fraction [0, 1] of asset where this clip starts. */
  startRatio?: number;
  /** Fraction [0, 1] of asset where this clip ends. */
  endRatio?: number;
}

/**
 * Renders the min/max peak waveform of a clip onto a device-pixel-ratio scaled
 * `<canvas>`, respecting trimmed `startRatio` and `endRatio` bounds.
 */
export function Waveform({
  clipId,
  peaks,
  width,
  height,
  color,
  startRatio = 0,
  endRatio = 1,
}: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const safeWidth = Math.max(1, Math.floor(width));
    const safeHeight = Math.max(1, Math.floor(height));

    // Batch redraws onto the next animation frame and cancel stale paints during rapid zoom/trim drags.
    const rafId = window.requestAnimationFrame(() => {
      // Size backing store by devicePixelRatio while keeping drawing coordinates in CSS pixels.
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      canvas.width = Math.floor(safeWidth * dpr);
      canvas.height = Math.floor(safeHeight * dpr);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, safeWidth, safeHeight);

      const midY = safeHeight / 2;

      // Center baseline
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(safeWidth, midY);
      ctx.stroke();

      if (!peaks || peaks.length < 2) {
        return;
      }

      const totalBuckets = Math.floor(peaks.length / 2);
      const safeStart = Math.max(0, Math.min(1, startRatio));
      const safeEnd = Math.max(safeStart + 0.001, Math.min(1, endRatio));
      const startBucket = Math.floor(safeStart * totalBuckets);
      const endBucket = Math.max(startBucket + 1, Math.ceil(safeEnd * totalBuckets));
      const visibleBuckets = endBucket - startBucket;

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = color;

      // Leave 6% vertical headroom on top and bottom (2 * 0.44 = 88% of canvas height).
      const amplitude = safeHeight * 0.44;
      for (let x = 0; x < safeWidth; x++) {
        const bucketIdx =
          startBucket + Math.min(visibleBuckets - 1, Math.floor((x / safeWidth) * visibleBuckets));
        const min = peaks[bucketIdx * 2] ?? 0;
        const max = peaks[bucketIdx * 2 + 1] ?? 0;

        const yTop = midY - max * amplitude;
        const yBottom = midY - min * amplitude;
        // Clamp minimum bar height to 1.5px so silent or very quiet regions remain visible.
        const barHeight = Math.max(1.5, yBottom - yTop);
        ctx.fillRect(x, yTop, 1, barHeight);
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [peaks, width, height, color, startRatio, endRatio]);

  return (
    <canvas
      ref={canvasRef}
      className="waveform-canvas"
      style={{ width: `${Math.max(1, Math.floor(width))}px`, height: `${Math.max(1, Math.floor(height))}px` }}
      data-testid={`waveform-${clipId}`}
      aria-hidden="true"
    />
  );
}
