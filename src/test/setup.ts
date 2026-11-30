/**
 * Global Vitest setup executed before every test suite.
 * Registers `@testing-library/jest-dom` matchers, installs a minimal Web Audio `AudioContext`
 * stub for jsdom, and runs React Testing Library DOM cleanup after each test.
 */
import { cleanup } from '@testing-library/react';
import { beforeEach, afterEach, expect } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Minimal AudioContext mock so audio-engine consumers can mount in jsdom without real Web Audio APIs.
class MockAudioContext {
  state: AudioContextState = 'running';
  currentTime = 0;
  sampleRate = 44100;
  destination = {
    connect: () => undefined,
    disconnect: () => undefined,
  };

  createGain() {
    return {
      gain: { value: 1 },
      connect: () => undefined,
      disconnect: () => undefined,
    };
  }

  async suspend(): Promise<void> {}
  async resume(): Promise<void> {}
  async close(): Promise<void> {}
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    writable: true,
    value: MockAudioContext,
  });
});

afterEach(() => {
  cleanup();
});
