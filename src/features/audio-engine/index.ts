/**
 * Public API for the shared Web Audio engine, React context provider, microphone hooks, and audio types.
 */
export { AudioEngine } from './AudioEngine';
export { AudioEngineProvider, useAudioEngine, useMicrophoneAccess } from './AudioEngineContext';
export type {
  AudioEngineConfig,
  AudioAsset,
  AudioBufferCacheEntry,
  MicrophoneAccessResult,
  MicrophonePermissionState,
  MasterGainState,
} from './types';