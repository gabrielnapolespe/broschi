/**
 * Unit tests for `playConfirmationTone`, covering lazy AudioContext creation and reuse,
 * suspended-context resumption, sine oscillator pitch, gain envelope ramps, and completion timing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Mock } from 'vitest';

const CONFIRMATION_FREQUENCY_HZ = 880;
const PEAK_GAIN = 0.3;
const ATTACK_SECONDS = 0.01;
const RELEASE_SECONDS = 0.15;
const RELEASE_FLOOR = 0.001;
const STOP_MARGIN_SECONDS = 0.01;
const NOW = 0.25;

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
}

interface MockOscillatorNode {
  type: string;
  frequency: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

interface MockAudioContext {
  state: 'running' | 'suspended';
  currentTime: number;
  destination: object;
  createOscillator: Mock<never[], MockOscillatorNode>;
  createGain: Mock<never[], MockGainNode>;
  resume: Mock<never[], Promise<void>>;
  close: Mock<never[], Promise<void>>;
}

function createMockOscillator(): MockOscillatorNode {
  return {
    type: 'sine',
    frequency: { value: 0, setValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null,
  };
}

function createMockGain(): MockGainNode {
  return {
    gain: {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  };
}

function createMockAudioContext(state: 'running' | 'suspended' = 'running') {
  const oscillator = createMockOscillator();
  const gain = createMockGain();

  const context: MockAudioContext = {
    state,
    currentTime: NOW,
    destination: { id: 'destination' },
    createOscillator: vi.fn(() => oscillator),
    createGain: vi.fn(() => gain),
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };

  return {
    context,
    oscillator: oscillator as unknown as MockOscillatorNode,
    gain,
  };
}

function stubAudioContext(context: MockAudioContext) {
  const audioContextMock = vi.fn(() => context as unknown as AudioContext);
  vi.stubGlobal('AudioContext', audioContextMock);

  return audioContextMock;
}

describe('playConfirmationTone', () => {
  let audioFeedback: typeof import('./audioFeedback');

  beforeEach(async () => {
    // Reset module cache before each test so the module-scoped AudioContext singleton starts clean.
    vi.resetModules();
    audioFeedback = await import('./audioFeedback');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates an AudioContext and an OscillatorNode', async () => {
    const { context, oscillator } = createMockAudioContext();
    const audioContextMock = stubAudioContext(context);

    const tone = audioFeedback.playConfirmationTone();
    oscillator.onended?.();
    await tone;

    expect(audioContextMock).toHaveBeenCalledTimes(1);
    expect(context.createOscillator).toHaveBeenCalledTimes(1);
    expect(oscillator.start).toHaveBeenCalledTimes(1);
  });

  it('plays an 880 Hz sine tone', async () => {
    const { context, oscillator } = createMockAudioContext();
    stubAudioContext(context);

    const tone = audioFeedback.playConfirmationTone();
    oscillator.onended?.();
    await tone;

    expect(oscillator.type).toBe('sine');
    expect(oscillator.frequency.setValueAtTime).toHaveBeenCalledWith(
      CONFIRMATION_FREQUENCY_HZ,
      NOW,
    );
  });

  it('applies a ~150ms gain envelope with attack and release', async () => {
    const { context, gain, oscillator } = createMockAudioContext();
    stubAudioContext(context);

    const tone = audioFeedback.playConfirmationTone();
    oscillator.onended?.();
    await tone;

    expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0, NOW);
    expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      PEAK_GAIN,
      NOW + ATTACK_SECONDS,
    );
    expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(
      RELEASE_FLOOR,
      NOW + RELEASE_SECONDS,
    );
  });

  it('connects oscillator to gain to destination', async () => {
    const { context, gain, oscillator } = createMockAudioContext();
    stubAudioContext(context);

    const tone = audioFeedback.playConfirmationTone();
    oscillator.onended?.();
    await tone;

    expect(oscillator.connect).toHaveBeenCalledWith(gain);
    expect(gain.connect).toHaveBeenCalledWith(context.destination);
  });

  it('resolves only after the tone ends', async () => {
    const { context, oscillator } = createMockAudioContext();
    stubAudioContext(context);

    const resolved = vi.fn();
    const tone = audioFeedback.playConfirmationTone().then(resolved);

    await Promise.resolve();
    expect(resolved).not.toHaveBeenCalled();
    expect(oscillator.stop).toHaveBeenCalledWith(NOW + RELEASE_SECONDS + STOP_MARGIN_SECONDS);

    oscillator.onended?.();
    await tone;

    expect(resolved).toHaveBeenCalledTimes(1);
  });

  it('reuses a single AudioContext across calls', async () => {
    const { context, oscillator } = createMockAudioContext();
    const audioContextMock = stubAudioContext(context);

    const first = audioFeedback.playConfirmationTone();
    oscillator.onended?.();
    await first;

    const second = audioFeedback.playConfirmationTone();
    oscillator.onended?.();
    await second;

    expect(audioContextMock).toHaveBeenCalledTimes(1);
    expect(context.createOscillator).toHaveBeenCalledTimes(2);
  });

  it('resumes a suspended AudioContext before playing', async () => {
    const { context, oscillator } = createMockAudioContext('suspended');
    stubAudioContext(context);

    const tone = audioFeedback.playConfirmationTone();

    await vi.waitFor(() => expect(context.resume).toHaveBeenCalledTimes(1));
    // The oscillator only exists after resume resolves its microtask.
    await vi.waitFor(() => expect(oscillator.start).toHaveBeenCalledTimes(1));
    oscillator.onended?.();
    await tone;
  });
});