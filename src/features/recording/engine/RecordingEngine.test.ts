/**
 * Unit tests for `RecordingEngine` verifying shared microphone ref-counting,
 * live input monitoring gain control, latency-compensated clip start times, and cancellation cleanup.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import { RecordingEngine } from './RecordingEngine';

describe('RecordingEngine', () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalMediaRecorder = globalThis.MediaRecorder;
  let stopTrackMock: ReturnType<typeof vi.fn>;
  let monitorGainValue: number;

  beforeEach(async () => {
    stopTrackMock = vi.fn();
    monitorGainValue = 0;

    // Minimal Web Audio stub with fixed base/output latencies for deterministic latency compensation assertions.
    class RecordingMockAudioContext {
      state: AudioContextState = 'running';
      currentTime = 5;
      baseLatency = 0.005;
      outputLatency = 0.01;
      sampleRate = 44100;
      destination = { connect: () => undefined, disconnect: () => undefined };

      createGain() {
        return {
          gain: {
            get value() {
              return monitorGainValue;
            },
            set value(v: number) {
              monitorGainValue = v;
            },
          },
          connect: () => undefined,
          disconnect: () => undefined,
        };
      }

      createMediaStreamSource() {
        return {
          connect: () => undefined,
          disconnect: () => undefined,
        };
      }

      async decodeAudioData() {
        return {
          duration: 2.5,
          sampleRate: 44100,
          length: 110250,
          numberOfChannels: 1,
          getChannelData: () => new Float32Array(110250),
        } as unknown as AudioBuffer;
      }

      async resume() {}
      async suspend() {}
      async close() {}
    }

    // Synchronous MediaRecorder stub that immediately emits a single synthetic WebM chunk on start().
    class MockMediaRecorder {
      state: 'inactive' | 'recording' = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((event: BlobEvent) => void) | null = null;
      onstop: (() => void) | null = null;

      static isTypeSupported = () => true;

      start() {
        this.state = 'recording';
        const chunk = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/webm' });
        this.ondataavailable?.({ data: chunk } as BlobEvent);
      }

      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    }

    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: RecordingMockAudioContext,
    });
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      writable: true,
      value: MockMediaRecorder,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrackMock }],
        }),
      },
    });

    AudioEngine.resetInstance();
    RecordingEngine.resetInstance();
    await AudioEngine.initialize();
  });

  afterEach(() => {
    RecordingEngine.resetInstance();
    AudioEngine.resetInstance();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: originalMediaRecorder,
    });
  });

  it('records using shared microphone, applies latency compensation, and releases mic on stop', async () => {
    const recorder = RecordingEngine.getInstance();

    await recorder.startRecording({
      trackId: 'track-1',
      startTime: 4.0,
      monitoringEnabled: false,
      monitoringVolume: 0.6,
      latencyOffsetMs: 5,
    });

    expect(recorder.getIsRecording()).toBe(true);
    expect(AudioEngine.getInstance().getMicrophoneRefCount()).toBe(1);
    expect(monitorGainValue).toBe(0);

    recorder.setMonitoringEnabled(true);
    expect(monitorGainValue).toBeCloseTo(0.6);

    const result = await recorder.stopRecording();
    expect(result).not.toBeNull();
    expect(result?.trackId).toBe('track-1');
    // baseLatency(0.005) + outputLatency(0.01) + userOffset(0.005) = 0.02s
    expect(result?.latencyCompensationSeconds).toBeCloseTo(0.02);
    expect(result?.startTime).toBeCloseTo(3.98);
    expect(result?.duration).toBeCloseTo(2.5);
    expect(AudioEngine.getInstance().getMicrophoneRefCount()).toBe(0);
    expect(stopTrackMock).toHaveBeenCalled();
  });

  it('cancels recording cleanly and releases resources', async () => {
    const recorder = RecordingEngine.getInstance();
    await recorder.startRecording({
      trackId: 'track-1',
      startTime: 1,
      monitoringEnabled: true,
      monitoringVolume: 0.5,
      latencyOffsetMs: 0,
    });

    recorder.cancelRecording();

    expect(recorder.getIsRecording()).toBe(false);
    expect(monitorGainValue).toBe(0);
    expect(AudioEngine.getInstance().getMicrophoneRefCount()).toBe(0);
  });
});
