/**
 * Singleton Web Audio engine managing the shared `AudioContext`, master/track gain routing,
 * reference-counted microphone access, AudioWorklet registration, and an LRU decoded buffer cache.
 */
import {
  createPitchDetectionNode as createTunerPitchDetectionNode,
  loadPitchDetectionModule as loadTunerPitchDetectionModule,
} from '../tuner/services/pitchDetection';
import type {
  AudioEngineConfig,
  AudioAsset,
  AudioBufferCacheEntry,
  MicrophoneAccessResult,
  MicrophonePermissionState,
  MasterGainState,
} from './types';

/** Default engine cache budget and sample rate used when no overrides are supplied. */
const DEFAULT_CONFIG: AudioEngineConfig = {
  maxAudioBufferCacheSize: 50 * 1024 * 1024, // 50MB
  defaultSampleRate: 44100,
};

/**
 * Ramp applied to track gain changes so volume moves never click.
 */
const GAIN_RAMP_SECONDS = 0.015;

type CleanupFunction = () => void;

/**
 * Centralized coordinator for Web Audio resources shared across the tuner,
 * timeline playback, and recording subsystems.
 */
export class AudioEngine {
  private static instance: AudioEngine | null = null;
  private static initializationPromise: Promise<AudioEngine> | null = null;

  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private savedMasterVolume = 1;
  private isMasterMuted = false;
  private microphoneStream: MediaStream | null = null;
  private microphoneSource: MediaStreamAudioSourceNode | null = null;
  private microphoneRefCount = 0;
  private permissionState: MicrophonePermissionState = 'unknown';
  private permissionStatus: PermissionStatus | null = null;
  private config: AudioEngineConfig;
  private cleanupFunctions = new Set<CleanupFunction>();
  private audioBufferCache = new Map<string, AudioBufferCacheEntry>();
  private trackGains = new Map<string, GainNode>();
  // Track contexts that already loaded the pitch worklet so addModule() is only called once per context.
  private loadedWorkletContexts = new WeakSet<AudioContext>();
  private currentCacheSize = 0;
  private isInitialized = false;
  private userGestureHandler: (() => void) | null = null;

  private constructor(config: Partial<AudioEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Returns the singleton `AudioEngine`, creating it lazily on first access.
   * Configuration overrides only apply when instantiating a new singleton.
   */
  static getInstance(config?: Partial<AudioEngineConfig>): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine(config);
    }
    return AudioEngine.instance;
  }

  /**
   * Tears down the active singleton and clears cached initialization promises.
   * Intended for test isolation and full application teardown.
   */
  static resetInstance(): void {
    if (AudioEngine.instance) {
      AudioEngine.instance.close().catch(() => undefined);
      AudioEngine.instance = null;
      AudioEngine.initializationPromise = null;
    }
  }

  /**
   * Initializes the singleton engine and its `AudioContext`, deduplicating concurrent calls.
   */
  static async initialize(config?: Partial<AudioEngineConfig>): Promise<AudioEngine> {
    if (AudioEngine.initializationPromise) {
      return AudioEngine.initializationPromise;
    }

    AudioEngine.initializationPromise = (async () => {
      const engine = AudioEngine.getInstance(config);
      await engine.ensureInitialized();
      return engine;
    })();

    return AudioEngine.initializationPromise;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.isInitialized && this.audioContext && this.audioContext.state !== 'closed') {
      return;
    }

    this.audioContext = new AudioContext();
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = this.isMasterMuted ? 0 : this.savedMasterVolume;
    this.masterGain.connect(this.audioContext.destination);

    this.setupUserGestureResume();
    this.isInitialized = true;
  }

  /**
   * Registers one-shot window listeners to resume a browser-suspended `AudioContext`
   * on the first user gesture, in accordance with autoplay policies.
   */
  private setupUserGestureResume(): void {
    if (typeof window === 'undefined') {
      return;
    }

    const resumeHandler = async (): Promise<void> => {
      if (this.audioContext?.state === 'suspended') {
        await this.audioContext.resume().catch(() => undefined);
      }
      this.removeUserGestureListener();
    };

    this.userGestureHandler = resumeHandler;
    window.addEventListener('click', resumeHandler, { once: true, passive: true });
    window.addEventListener('keydown', resumeHandler, { once: true, passive: true });
    window.addEventListener('touchstart', resumeHandler, { once: true, passive: true });
  }

  private removeUserGestureListener(): void {
    if (this.userGestureHandler && typeof window !== 'undefined') {
      window.removeEventListener('click', this.userGestureHandler);
      window.removeEventListener('keydown', this.userGestureHandler);
      window.removeEventListener('touchstart', this.userGestureHandler);
      this.userGestureHandler = null;
    }
  }

  /** Ensures the engine is initialized and returns the active `AudioContext`. */
  async getContext(): Promise<AudioContext> {
    await this.ensureInitialized();
    if (!this.audioContext) {
      throw new Error('AudioContext not initialized');
    }
    return this.audioContext;
  }

  /** Returns the current `AudioContext` without triggering lazy initialization, or `null` if closed/uninitialized. */
  getContextSync(): AudioContext | null {
    return this.audioContext;
  }

  /** Returns the current hardware audio clock time in seconds, or `0` when uninitialized. */
  getCurrentTime(): number {
    return this.audioContext?.currentTime ?? 0;
  }

  /** Returns the master output `GainNode`, or `null` when uninitialized. */
  getMasterGain(): GainNode | null {
    return this.masterGain;
  }

  /** Creates a new `GainNode` routed directly into the master gain bus. */
  createGainNode(): GainNode | null {
    if (!this.audioContext || !this.masterGain) {
      return null;
    }
    const gainNode = this.audioContext.createGain();
    gainNode.connect(this.masterGain);
    return gainNode;
  }

  /** Creates a one-shot `AudioBufferSourceNode` bound to the active `AudioContext`. */
  createBufferSource(): AudioBufferSourceNode | null {
    if (!this.audioContext) {
      return null;
    }
    return this.audioContext.createBufferSource();
  }

  /**
   * Creates an `AnalyserNode` connected to the master gain bus.
   * @param fftSize Power-of-two FFT window size (defaults to `2048`).
   */
  createAnalyserNode(fftSize = 2048): AnalyserNode | null {
    if (!this.audioContext || !this.masterGain) {
      return null;
    }
    const analyser = this.audioContext.createAnalyser();
    analyser.fftSize = fftSize;
    analyser.connect(this.masterGain);
    return analyser;
  }

  /**
   * Creates (or returns) the dedicated gain node for a track.
   *
   * Track gain nodes are owned by the engine so that the persisted project
   * state never has to hold a live Web Audio object.
   */
  getOrCreateTrackGain(trackId: string): GainNode | null {
    const existing = this.trackGains.get(trackId);
    if (existing) {
      return existing;
    }

    const gainNode = this.createGainNode();
    if (!gainNode) {
      return null;
    }

    this.trackGains.set(trackId, gainNode);
    return gainNode;
  }

  /**
   * Returns the gain node for a track, if one has been created.
   */
  getTrackGain(trackId: string): GainNode | null {
    return this.trackGains.get(trackId) ?? null;
  }

  /**
   * Applies an effective gain to a track, creating its gain node if needed.
   */
  setTrackGain(trackId: string, gain: number): void {
    const gainNode = this.getOrCreateTrackGain(trackId);
    if (!gainNode) {
      return;
    }

    // Clamp to linear 0..1 and ramp exponentially when supported to avoid zipper noise/clicks.
    const clampedGain = Math.max(0, Math.min(1, gain));
    if (typeof gainNode.gain.setTargetAtTime === 'function') {
      gainNode.gain.setTargetAtTime(
        clampedGain,
        this.audioContext?.currentTime ?? 0,
        GAIN_RAMP_SECONDS,
      );
    } else {
      gainNode.gain.value = clampedGain;
    }
  }

  /**
   * Releases the gain node owned by a track.
   */
  removeTrackGain(trackId: string): void {
    const gainNode = this.trackGains.get(trackId);
    if (!gainNode) {
      return;
    }

    gainNode.disconnect();
    this.trackGains.delete(trackId);
  }

  /**
   * Releases every track gain node.
   */
  removeAllTrackGains(): void {
    for (const trackId of Array.from(this.trackGains.keys())) {
      this.removeTrackGain(trackId);
    }
  }

  /**
   * Decodes compressed audio bytes into a Web Audio `AudioBuffer`.
   * Clones the input buffer because `AudioContext.decodeAudioData` detaches its `ArrayBuffer`.
   */
  async decodeAudioData(arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
    const context = await this.getContext();
    return context.decodeAudioData(arrayBuffer.slice(0));
  }

  /**
   * Loads the pitch-detection `AudioWorklet` module once per active `AudioContext`.
   */
  async loadPitchDetectionModule(): Promise<void> {
    const context = await this.getContext();
    if (this.loadedWorkletContexts.has(context)) {
      return;
    }
    await loadTunerPitchDetectionModule(context);
    this.loadedWorkletContexts.add(context);
  }

  /**
   * Instantiates a mono pitch-detection `AudioWorkletNode` on the current `AudioContext`.
   * Caller must invoke `loadPitchDetectionModule()` beforehand.
   */
  createPitchDetectionNode(): AudioWorkletNode | null {
    if (!this.audioContext) {
      return null;
    }
    return createTunerPitchDetectionNode(this.audioContext);
  }

  /** Registers a teardown callback invoked when `close()` shuts down the engine. */
  registerForCleanup(fn: CleanupFunction): void {
    this.cleanupFunctions.add(fn);
  }

  /** Unregisters a previously registered teardown callback. */
  unregisterForCleanup(fn: CleanupFunction): void {
    this.cleanupFunctions.delete(fn);
  }

  /**
   * Acquires the shared microphone `MediaStream` and `MediaStreamAudioSourceNode`.
   * Uses reference counting so concurrent consumers (e.g., tuner and recorder) share a single stream
   * instead of opening duplicate browser capture sessions.
   */
  async acquireMicrophone(): Promise<MicrophoneAccessResult> {
    await this.ensureInitialized();

    if (this.microphoneRefCount > 0 && this.microphoneStream && this.microphoneSource) {
      this.microphoneRefCount++;
      return { stream: this.microphoneStream, mediaStreamSource: this.microphoneSource };
    }

    if (!this.audioContext) {
      throw new Error('AudioContext not initialized');
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error('Microphone access is unavailable in this browser or context.');
    }

    try {
      this.microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.microphoneSource = this.audioContext.createMediaStreamSource(this.microphoneStream);
      this.microphoneRefCount = 1;
      this.updatePermissionState('granted');

      return { stream: this.microphoneStream, mediaStreamSource: this.microphoneSource };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        this.updatePermissionState('denied');
      }
      throw error;
    }
  }

  /**
   * Decrements the microphone reference count and stops all underlying media tracks
   * once no consumers remain.
   */
  releaseMicrophone(): void {
    this.microphoneRefCount = Math.max(0, this.microphoneRefCount - 1);

    if (this.microphoneRefCount === 0) {
      this.microphoneStream?.getTracks().forEach((track) => track.stop());
      this.microphoneStream = null;
      this.microphoneSource?.disconnect();
      this.microphoneSource = null;
    }
  }

  /** Returns the active shared microphone `MediaStream`, or `null` when not acquired. */
  getMicrophoneStream(): MediaStream | null {
    return this.microphoneStream;
  }

  /** Returns the Web Audio source node wrapping the shared microphone stream, or `null`. */
  getMicrophoneSource(): MediaStreamAudioSourceNode | null {
    return this.microphoneSource;
  }

  /** Returns the number of active consumers holding a microphone lease. */
  getMicrophoneRefCount(): number {
    return this.microphoneRefCount;
  }

  /** Returns the last known browser microphone permission state. */
  getPermissionState(): MicrophonePermissionState {
    return this.permissionState;
  }

  /**
   * Queries the browser Permissions API for microphone access and subscribes to status changes.
   * Falls back to `'unknown'` in browsers or contexts where `navigator.permissions` is unsupported.
   */
  async checkPermission(): Promise<MicrophonePermissionState> {
    if (typeof navigator === 'undefined' || !navigator.permissions) {
      return 'unknown';
    }

    try {
      const permission = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (this.permissionStatus) {
        this.permissionStatus.onchange = null;
      }
      this.permissionStatus = permission;
      this.updatePermissionState(permission.state as MicrophonePermissionState);

      permission.onchange = () => {
        this.updatePermissionState(permission.state as MicrophonePermissionState);
      };

      return this.permissionState;
    } catch {
      return 'unknown';
    }
  }

  private updatePermissionState(state: MicrophonePermissionState): void {
    this.permissionState = state;
  }

  /** Returns the current master output linear volume (`0..1`) and mute flag. */
  getMasterVolume(): MasterGainState {
    return {
      volume: this.savedMasterVolume,
      isMuted: this.isMasterMuted,
    };
  }

  /**
   * Sets the master output volume (clamped to `0..1`), automatically unmuting when set above `0`.
   */
  setMasterVolume(value: number): void {
    const clamped = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
    this.savedMasterVolume = clamped;
    if (clamped > 0 && this.isMasterMuted) {
      this.isMasterMuted = false;
    }
    if (this.masterGain && !this.isMasterMuted) {
      this.masterGain.gain.value = clamped;
    }
  }

  /** Mutes or unmutes the master output bus while preserving the saved master volume level. */
  setMasterMuted(muted: boolean): void {
    this.isMasterMuted = muted;
    if (this.masterGain) {
      this.masterGain.gain.value = muted ? 0 : this.savedMasterVolume;
    }
  }

  /** Decodes raw audio bytes and stores the resulting `AudioBuffer` in the engine's LRU cache. */
  async loadAudioAsset(id: string, arrayBuffer: ArrayBuffer, name: string): Promise<AudioAsset> {
    const buffer = await this.decodeAudioData(arrayBuffer);
    return this.cacheAudioAsset(id, name, buffer);
  }

  /** Inserts an already-decoded `AudioBuffer` into the engine's LRU cache under `id`. */
  cacheDecodedBuffer(id: string, name: string, buffer: AudioBuffer): AudioAsset {
    return this.cacheAudioAsset(id, name, buffer);
  }

  private cacheAudioAsset(id: string, name: string, buffer: AudioBuffer): AudioAsset {
    // Web Audio decodes channels into 32-bit float samples (4 bytes per sample).
    const size = buffer.length * buffer.numberOfChannels * 4;

    const existing = this.audioBufferCache.get(id);
    if (existing) {
      this.currentCacheSize -= existing.size;
      this.audioBufferCache.delete(id);
    }

    this.evictIfNeeded(size);

    const asset: AudioAsset = {
      id,
      name,
      buffer,
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
      channels: buffer.numberOfChannels,
    };

    const entry: AudioBufferCacheEntry = {
      buffer,
      lastAccessed: Date.now(),
      size,
    };

    this.audioBufferCache.set(id, entry);
    this.currentCacheSize += size;

    return asset;
  }

  /** Retrieves a cached `AudioBuffer` by ID and refreshes its LRU access timestamp. */
  getAudioBuffer(id: string): AudioBuffer | null {
    const entry = this.audioBufferCache.get(id);
    if (entry) {
      entry.lastAccessed = Date.now();
      return entry.buffer;
    }
    return null;
  }

  /** Retrieves a cached `AudioAsset` wrapper by ID and refreshes its LRU access timestamp. */
  getAudioAsset(id: string): AudioAsset | null {
    const entry = this.audioBufferCache.get(id);
    if (entry) {
      entry.lastAccessed = Date.now();
      return {
        id,
        name: '',
        buffer: entry.buffer,
        duration: entry.buffer.duration,
        sampleRate: entry.buffer.sampleRate,
        channels: entry.buffer.numberOfChannels,
      };
    }
    return null;
  }

  /** Evicts a single cached asset by ID and returns `true` if it was present. */
  removeAudioAsset(id: string): boolean {
    const entry = this.audioBufferCache.get(id);
    if (entry) {
      this.currentCacheSize -= entry.size;
      return this.audioBufferCache.delete(id);
    }
    return false;
  }

  /** Empties the decoded `AudioBuffer` cache and resets tracked memory usage to `0`. */
  clearAudioCache(): void {
    this.audioBufferCache.clear();
    this.currentCacheSize = 0;
  }

  /** Returns the current cache footprint in bytes and number of cached entries. */
  getCacheStats(): { size: number; entries: number } {
    return {
      size: this.currentCacheSize,
      entries: this.audioBufferCache.size,
    };
  }

  /** Evicts least-recently-accessed cache entries until `requiredSize` bytes fit within budget. */
  private evictIfNeeded(requiredSize: number): void {
    if (this.currentCacheSize + requiredSize <= this.config.maxAudioBufferCacheSize) {
      return;
    }

    const entries = Array.from(this.audioBufferCache.entries());
    entries.sort((a, b) => a[1].lastAccessed - b[1].lastAccessed);

    for (const [id, entry] of entries) {
      if (this.currentCacheSize + requiredSize <= this.config.maxAudioBufferCacheSize) {
        break;
      }
      this.currentCacheSize -= entry.size;
      this.audioBufferCache.delete(id);
    }
  }

  /** Suspends audio rendering on the active `AudioContext` if it is open. */
  async suspend(): Promise<void> {
    if (this.audioContext && this.audioContext.state !== 'closed') {
      await this.audioContext.suspend().catch(() => undefined);
    }
  }

  /** Resumes a suspended `AudioContext`. */
  async resume(): Promise<void> {
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume().catch(() => undefined);
    }
  }

  /**
   * Releases all engine-owned resources: gesture/permission listeners, registered cleanup hooks,
   * track gain nodes, microphone stream tracks, decoded buffer cache, and the `AudioContext`.
   */
  async close(): Promise<void> {
    this.removeUserGestureListener();

    if (this.permissionStatus) {
      this.permissionStatus.onchange = null;
      this.permissionStatus = null;
    }

    for (const fn of this.cleanupFunctions) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    }
    this.cleanupFunctions.clear();

    this.removeAllTrackGains();

    this.microphoneRefCount = 0;
    this.microphoneStream?.getTracks().forEach((track) => track.stop());
    this.microphoneStream = null;
    this.microphoneSource?.disconnect();
    this.microphoneSource = null;

    if (this.audioContext && this.audioContext.state !== 'closed') {
      await this.audioContext.close().catch(() => undefined);
    }

    this.audioContext = null;
    this.masterGain = null;
    this.clearAudioCache();
    this.isInitialized = false;
    AudioEngine.initializationPromise = null;
  }
}
