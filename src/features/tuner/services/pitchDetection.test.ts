/**
 * Unit tests for the YIN pitch detector, `PitchDetectionProcessor` worklet buffering,
 * and the main-thread AudioWorklet loader and node factory.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  PITCH_DETECTION_PROCESSOR_NAME,
  PITCH_DETECTION_WORKLET_URL,
  createPitchDetectionNode,
  loadPitchDetectionModule,
} from './pitchDetection';

interface YinDetectionResult {
  frequency: number;
  clarity: number;
}

interface PitchDetectionProcessor {
  port: MessagePort;
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

const SAMPLE_RATE = 48_000;
const FRAME_SIZE = 2_048;
const RENDER_QUANTUM_SIZE = 128;

type RegisteredProcessor = new () => PitchDetectionProcessor;

let detectPitchYin: (
  samples: Float32Array,
  sampleRate: number,
) => YinDetectionResult | null;
let RegisteredPitchProcessor: RegisteredProcessor;

function createSineWave(
  frequency: number,
  sampleCount: number,
  sampleRate = SAMPLE_RATE,
  phase = 0,
): Float32Array {
  const samples = new Float32Array(sampleCount);

  for (let index = 0; index < sampleCount; index += 1) {
    samples[index] = Math.sin(
      2 * Math.PI * frequency * (index / sampleRate) + phase,
    );
  }

  return samples;
}

// Linear congruential generator producing repeatable white noise in [-1, 1].
function createDeterministicNoise(sampleCount: number): Float32Array {
  const samples = new Float32Array(sampleCount);
  let state = 1;

  for (let index = 0; index < sampleCount; index += 1) {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    samples[index] = (state / 0xffff_ffff) * 2 - 1;
  }

  return samples;
}

// Stub AudioWorklet globals before dynamically importing the worklet so its top-level registerProcessor call executes cleanly.
beforeAll(async () => {
  const registerProcessor = vi.fn<[string, RegisteredProcessor], void>();

  vi.stubGlobal('sampleRate', SAMPLE_RATE);
  vi.stubGlobal(
    'AudioWorkletProcessor',
    class {
      readonly port = {
        postMessage: vi.fn(),
      } as unknown as MessagePort;

      process(): boolean {
        return true;
      }
    },
  );
  vi.stubGlobal('registerProcessor', registerProcessor);

  const worklet = await import('../workers/pitchDetection.worklet');
  detectPitchYin = worklet.detectPitchYin;

  const registration = registerProcessor.mock.calls.find(
    ([name]) => name === PITCH_DETECTION_PROCESSOR_NAME,
  );

  if (!registration) {
    throw new Error(`Processor ${PITCH_DETECTION_PROCESSOR_NAME} was not registered`);
  }

  RegisteredPitchProcessor = registration[1] as RegisteredProcessor;
});

describe('detectPitchYin', () => {
  it.each([
    ['low E', 82.41],
    ['middle E', 329.63],
    ['A4', 440],
  ])('detects the %s fundamental within one hertz', (_label, frequency) => {
    const result = detectPitchYin(
      createSineWave(frequency, FRAME_SIZE),
      SAMPLE_RATE,
    );

    expect(result).not.toBeNull();
    expect(result?.frequency).toBeCloseTo(frequency, 0);
    expect(Math.abs((result?.frequency ?? 0) - frequency)).toBeLessThanOrEqual(1);
    expect(result?.clarity).toBeGreaterThanOrEqual(0.7);
  });

  it('identifies the fundamental when a harmonic is stronger', () => {
    const fundamental = createSineWave(220, FRAME_SIZE);
    const harmonic = createSineWave(440, FRAME_SIZE);
    const samples = new Float32Array(FRAME_SIZE);

    for (let index = 0; index < FRAME_SIZE; index += 1) {
      samples[index] = fundamental[index]! + 0.8 * harmonic[index]!;
    }

    const result = detectPitchYin(samples, SAMPLE_RATE);

    expect(result).not.toBeNull();
    expect(Math.abs((result?.frequency ?? 0) - 220)).toBeLessThanOrEqual(1);
  });

  it('rejects a silent frame', () => {
    expect(detectPitchYin(new Float32Array(FRAME_SIZE), SAMPLE_RATE)).toBeNull();
  });

  it('rejects a low-confidence noise frame', () => {
    expect(
      detectPitchYin(createDeterministicNoise(FRAME_SIZE), SAMPLE_RATE),
    ).toBeNull();
  });

  it('rejects a constant DC offset frame without NaN', () => {
    const dcSignal = new Float32Array(FRAME_SIZE).fill(0.5);
    expect(detectPitchYin(dcSignal, SAMPLE_RATE)).toBeNull();
  });
});

describe('PitchDetectionProcessor', () => {
  it('does not post a detection for a silent frame', () => {
    const processor = new RegisteredPitchProcessor();
    const postMessage = vi.spyOn(processor.port, 'postMessage');
    const silentChunk = new Float32Array(RENDER_QUANTUM_SIZE);

    for (let offset = 0; offset < FRAME_SIZE; offset += RENDER_QUANTUM_SIZE) {
      processor.process([[silentChunk]], [[new Float32Array(RENDER_QUANTUM_SIZE)]]);
    }

    expect(postMessage).not.toHaveBeenCalled();
  });

  it('posts a detection only after a complete 2048-sample frame', () => {
    const processor = new RegisteredPitchProcessor();
    const postMessage = vi.spyOn(processor.port, 'postMessage');
    const samples = createSineWave(440, FRAME_SIZE);

    for (let offset = 0; offset < FRAME_SIZE; offset += RENDER_QUANTUM_SIZE) {
      const chunk = samples.slice(offset, offset + RENDER_QUANTUM_SIZE);
      processor.process([[chunk]], [[new Float32Array(RENDER_QUANTUM_SIZE)]]);
    }

    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        frequency: expect.any(Number),
        clarity: expect.any(Number),
      }),
    );
    expect(Math.abs((postMessage.mock.calls[0]?.[0] as YinDetectionResult).frequency - 440)).toBeLessThanOrEqual(1);
  });

  it('outputs silence instead of passing captured audio through', () => {
    const processor = new RegisteredPitchProcessor();
    const samples = createSineWave(440, RENDER_QUANTUM_SIZE);
    const outputChannel = new Float32Array(RENDER_QUANTUM_SIZE).fill(0.5);

    processor.process([[samples]], [[outputChannel]]);

    expect(Array.from(outputChannel).every((sample) => sample === 0)).toBe(true);
  });
});

describe('pitch detection service', () => {
  it('uses a Vite worker asset URL instead of the raw TypeScript source', () => {
    expect(PITCH_DETECTION_WORKLET_URL.href).toMatch(/worker_file|\.js(?:$|\?)/);
  });

  it('loads the worklet module through the audio context', async () => {
    const addModule = vi.fn().mockResolvedValue(undefined);
    const context = {
      audioWorklet: { addModule },
    } as unknown as AudioContext;

    await loadPitchDetectionModule(context);

    expect(addModule).toHaveBeenCalledTimes(1);
    expect(String(addModule.mock.calls[0]?.[0])).toContain(
      'pitchDetection.worklet',
    );
  });

  it('creates a mono AudioWorkletNode with the expected processor', () => {
    const constructor = vi.fn();
    const node = { id: 'pitch-node' };

    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        constructor(...args: unknown[]) {
          constructor(...args);
          return node;
        }
      },
    );

    const context = {} as AudioContext;
    const result = createPitchDetectionNode(context);

    expect(result).toBe(node);
    expect(constructor).toHaveBeenCalledWith(
      context,
      PITCH_DETECTION_PROCESSOR_NAME,
      expect.objectContaining({
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
      }),
    );
  });
});
