/**
 * Unit tests for `AudioEngine` covering AudioContext lifecycle, master mute/volume restoration,
 * microphone availability/permission listener cleanup, and pitch detection AudioWorklet registration.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PITCH_DETECTION_PROCESSOR_NAME,
  PITCH_DETECTION_WORKLET_URL,
} from '../tuner/services/pitchDetection';
import { AudioEngine } from './AudioEngine';

/** Minimal mutable stand-in for the browser `PermissionStatus` object. */
interface MutablePermissionStatus {
  state: PermissionState;
  onchange: (() => void) | null;
}

describe('AudioEngine', () => {
  let engine: AudioEngine;
  const originalMediaDevices = navigator.mediaDevices;
  const originalPermissions = navigator.permissions;

  beforeEach(async () => {
    AudioEngine.resetInstance();
    engine = await AudioEngine.initialize();
  });

  afterEach(async () => {
    await engine.close();
    AudioEngine.resetInstance();

    // Restore browser navigator stubs mutated by individual permission/device tests.
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: originalPermissions,
    });
  });

  it('closes and reinitializes its audio context', async () => {
    await engine.close();

    expect(engine.getContextSync()).toBeNull();

    await AudioEngine.initialize();

    expect(engine.getContextSync()).not.toBeNull();
  });

  it('restores the previous master volume when unmuted', () => {
    const masterGain = engine.getMasterGain();
    if (!masterGain) {
      throw new Error('Expected the audio engine to create a master gain node');
    }

    engine.setMasterVolume(0.5);
    engine.setMasterMuted(true);
    expect(masterGain.gain.value).toBe(0);

    engine.setMasterMuted(false);

    expect(masterGain.gain.value).toBeCloseTo(0.5);
  });

  it('keeps permission state unknown when no microphone device exists', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(
          new DOMException('No audio input device', 'NotFoundError'),
        ),
      },
    });

    await expect(engine.acquireMicrophone()).rejects.toThrow();

    expect(engine.getPermissionState()).not.toBe('prompt');
  });

  it('reports a clear error when microphone access is unavailable', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });

    await expect(engine.acquireMicrophone()).rejects.toThrow(
      /microphone.*unavailable/i,
    );
  });

  it('removes the permission change listener when closed', async () => {
    const permissionStatus: MutablePermissionStatus = {
      state: 'granted',
      onchange: null,
    };

    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {
        query: vi.fn().mockResolvedValue(permissionStatus),
      },
    });

    await engine.checkPermission();
    expect(permissionStatus.onchange).toBeTypeOf('function');

    await engine.close();

    expect(permissionStatus.onchange).toBeNull();
  });

  it('loads the compiled pitch detection worklet module once per AudioContext', async () => {
    const context = await engine.getContext();
    const addModule = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(context, 'audioWorklet', {
      configurable: true,
      value: { addModule },
    });

    await engine.loadPitchDetectionModule();
    await engine.loadPitchDetectionModule();

    expect(addModule).toHaveBeenCalledTimes(1);
    expect(addModule).toHaveBeenCalledWith(PITCH_DETECTION_WORKLET_URL.href);
    expect(String(addModule.mock.calls[0]?.[0])).toMatch(/worker_file|\.js(?:$|\?)/);
  });

  it('creates a mono pitch detection AudioWorkletNode via the shared processor name', () => {
    const constructorSpy = vi.fn();
    const mockNode = { id: 'pitch-node' };

    // Stub global AudioWorkletNode constructor to assert node configuration without a real worklet thread.
    vi.stubGlobal(
      'AudioWorkletNode',
      class {
        constructor(...args: unknown[]) {
          constructorSpy(...args);
          return mockNode;
        }
      },
    );

    const node = engine.createPitchDetectionNode();

    expect(node).toBe(mockNode);
    expect(constructorSpy).toHaveBeenCalledWith(
      engine.getContextSync(),
      PITCH_DETECTION_PROCESSOR_NAME,
      expect.objectContaining({
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        channelCountMode: 'explicit',
      }),
    );

    vi.unstubAllGlobals();
  });
});
