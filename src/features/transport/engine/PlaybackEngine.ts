/**
 * Web Audio multitrack playback scheduler and transport clock.
 * Manages `AudioBufferSourceNode` lifecycles, mute/solo gain routing, loop wraparound,
 * playback range boundaries, and rAF-driven playhead notifications.
 */
import { AudioEngine } from '../../audio-engine/AudioEngine';
import type { LoopRegion, PlaybackRange, TimelineAudioClip } from '../../timeline/types';
import { resolveTrackGain, type AudioTrack } from '../../tracks/types';
import type {
  EndedListener,
  StateChangeListener,
  TimeUpdateListener,
  TransportState,
} from '../types';

/** Snapshot of tracks, clips, and optional loop/range bounds needed to schedule playback. */
export interface PlaybackScheduleInput {
  tracks: AudioTrack[];
  clips: TimelineAudioClip[];
  loopRegion: LoopRegion | null;
  playbackRange: PlaybackRange | null;
}

/** Tracks an active clip's Web Audio nodes so both can be stopped and disconnected together. */
interface ActiveSourceEntry {
  source: AudioBufferSourceNode;
  clipGain: GainNode;
}

/**
 * Sample-accurate multitrack playback engine driven exclusively by
 * AudioContext.currentTime. Never depends on React render cycles for
 * scheduling or timing.
 */
export class PlaybackEngine {
  private static instance: PlaybackEngine | null = null;

  private engine: AudioEngine;
  private state: TransportState = 'stopped';
  private playbackOffset = 0; // Timeline time (s) at startContextTime
  private startContextTime = 0; // AudioContext.currentTime when play started
  private activeSources: ActiveSourceEntry[] = [];
  private rafId: number | null = null;
  private loopRegion: LoopRegion | null = null;
  private playbackRange: PlaybackRange | null = null;
  private projectDuration = 0;
  private lastScheduleInput: PlaybackScheduleInput | null = null;

  private timeListeners = new Set<TimeUpdateListener>();
  private stateListeners = new Set<StateChangeListener>();
  private endedListeners = new Set<EndedListener>();

  constructor(engine: AudioEngine = AudioEngine.getInstance()) {
    this.engine = engine;
  }

  /** Returns the shared singleton `PlaybackEngine`, creating it lazily if needed. */
  static getInstance(): PlaybackEngine {
    if (!PlaybackEngine.instance) {
      PlaybackEngine.instance = new PlaybackEngine(AudioEngine.getInstance());
    }
    return PlaybackEngine.instance;
  }

  /** Disposes and clears the singleton instance (primarily for test isolation). */
  static resetInstance(): void {
    if (PlaybackEngine.instance) {
      PlaybackEngine.instance.dispose();
      PlaybackEngine.instance = null;
    }
  }

  /** Returns the current transport lifecycle state. */
  getState(): TransportState {
    return this.state;
  }

  /**
   * Computes the current timeline playhead position in seconds from `AudioContext.currentTime`
   * while playing or recording, or returns the stored offset when paused/stopped.
   */
  getCurrentTime(): number {
    if (this.state === 'playing' || this.state === 'recording') {
      const ctx = this.engine.getContextSync();
      if (ctx) {
        const elapsed = Math.max(0, ctx.currentTime - this.startContextTime);
        return this.playbackOffset + elapsed;
      }
    }
    return this.playbackOffset;
  }

  /** Updates the active loop region used during the clock loop. */
  setLoop(loop: LoopRegion | null): void {
    this.loopRegion = loop;
  }

  /** Updates the active playback range boundary. */
  setPlaybackRange(range: PlaybackRange | null): void {
    this.playbackRange = range;
  }

  /** Subscribes to playhead time updates (seconds). Returns an unsubscribe callback. */
  onTimeUpdate(listener: TimeUpdateListener): () => void {
    this.timeListeners.add(listener);
    return () => {
      this.timeListeners.delete(listener);
    };
  }

  /** Subscribes to transport state transitions. Returns an unsubscribe callback. */
  onStateChange(listener: StateChangeListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /** Subscribes to natural end-of-project or playback-range completion events. Returns an unsubscribe callback. */
  onEnded(listener: EndedListener): () => void {
    this.endedListeners.add(listener);
    return () => {
      this.endedListeners.delete(listener);
    };
  }

  private emitTime(time: number): void {
    for (const listener of this.timeListeners) {
      listener(time);
    }
  }

  private emitState(nextState: TransportState): void {
    if (this.state === nextState) return;
    this.state = nextState;
    for (const listener of this.stateListeners) {
      listener(nextState);
    }
  }

  private emitEnded(): void {
    for (const listener of this.endedListeners) {
      listener();
    }
  }

  /**
   * Resumes the `AudioContext` if suspended, stops any active sources, and schedules
   * all audible clips from `startTime` (or the current offset if omitted).
   *
   * @param input - Snapshot of tracks, clips, loop region, and playback range.
   * @param startTime - Optional start position in seconds; clamped to >= 0 and snapped
   *   into `playbackRange` when outside its bounds.
   * @param mode - Transport state to enter (`'playing'` or `'recording'`).
   */
  async play(
    input: PlaybackScheduleInput,
    startTime?: number,
    mode: 'playing' | 'recording' = 'playing',
  ): Promise<void> {
    const context = await this.engine.getContext();
    if (context.state === 'suspended') {
      await this.engine.resume();
    }

    this.stopSourcesOnly();
    this.stopClockLoop();

    this.lastScheduleInput = input;
    this.loopRegion = input.loopRegion;
    this.playbackRange = input.playbackRange;

    let originTime = startTime !== undefined ? Math.max(0, startTime) : this.playbackOffset;
    // Snap into the active playback range when the requested start falls outside it.
    if (
      this.playbackRange &&
      (originTime < this.playbackRange.startTime || originTime >= this.playbackRange.endTime)
    ) {
      originTime = this.playbackRange.startTime;
    }

    this.projectDuration = this.computeProjectDuration(input.clips);
    this.playbackOffset = originTime;
    this.startContextTime = context.currentTime;

    this.scheduleClips(context, input, originTime);
    this.emitState(mode);
    this.emitTime(originTime);
    this.startClockLoop();
  }

  /**
   * Freezes playback at the current playhead time, tears down active audio sources,
   * and returns the paused timeline position in seconds.
   */
  pause(): number {
    const current = this.getCurrentTime();
    this.stopSourcesOnly();
    this.stopClockLoop();
    this.playbackOffset = current;
    this.emitState('paused');
    this.emitTime(current);
    return current;
  }

  /** Stops all scheduled audio sources, halts the clock loop, and resets playhead time to 0 s. */
  stop(): void {
    this.stopSourcesOnly();
    this.stopClockLoop();
    this.playbackOffset = 0;
    this.emitState('stopped');
    this.emitTime(0);
  }

  /**
   * Moves the playhead to `time` (seconds). If playback or recording is active,
   * reschedules audio immediately from the new position.
   */
  async seek(time: number, input?: PlaybackScheduleInput): Promise<void> {
    const clamped = Math.max(0, Number.isFinite(time) ? time : 0);
    const wasActive = this.state === 'playing' || this.state === 'recording';
    const currentMode = this.state === 'recording' ? 'recording' : 'playing';

    this.playbackOffset = clamped;
    this.emitTime(clamped);

    if (wasActive) {
      const schedule = input ?? this.lastScheduleInput;
      if (schedule) {
        await this.play(schedule, clamped, currentMode);
      }
    }
  }

  private computeProjectDuration(clips: TimelineAudioClip[]): number {
    let maxEnd = 0;
    for (const clip of clips) {
      const end = clip.startTime + clip.duration;
      if (end > maxEnd) maxEnd = end;
    }
    if (this.playbackRange && this.playbackRange.endTime > maxEnd) {
      maxEnd = this.playbackRange.endTime;
    }
    if (this.loopRegion?.enabled && this.loopRegion.endTime > maxEnd) {
      maxEnd = this.loopRegion.endTime;
    }
    return maxEnd;
  }

  /**
   * Schedules an `AudioBufferSourceNode` per audible clip intersecting `[playheadTime, windowEnd]`,
   * routing each through a per-clip `GainNode` into its track's gain node.
   */
  private scheduleClips(
    context: AudioContext,
    input: PlaybackScheduleInput,
    playheadTime: number,
  ): void {
    const { tracks, clips, playbackRange, loopRegion } = input;
    const anySoloed = tracks.some((t) => t.solo);
    const trackById = new Map<string, AudioTrack>();

    for (const track of tracks) {
      trackById.set(track.id, track);
      const effectiveGain = resolveTrackGain(track, anySoloed);
      this.engine.setTrackGain(track.id, effectiveGain);
    }

    // Limit scheduled audio to the loop end or playback range end so clips do not bleed past wrap/stop.
    const windowEnd =
      loopRegion?.enabled && loopRegion.endTime > playheadTime
        ? loopRegion.endTime
        : playbackRange
          ? playbackRange.endTime
          : Infinity;

    const now = context.currentTime;

    for (const clip of clips) {
      const track = trackById.get(clip.trackId);
      if (!track) continue;
      if (resolveTrackGain(track, anySoloed) <= 0) continue;

      const buffer = this.engine.getAudioBuffer(clip.assetId);
      if (!buffer) continue;

      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= playheadTime) continue;
      if (clip.startTime >= windowEnd) continue;

      const effectiveStart = Math.max(clip.startTime, playheadTime);
      const effectiveEnd = Math.min(clipEnd, windowEnd);
      const playableDuration = effectiveEnd - effectiveStart;
      // Skip sub-millisecond slivers that can produce clicks or invalid source durations.
      if (playableDuration <= 0.001) continue;

      const offsetIntoClip = effectiveStart - clip.startTime;
      const sourceOffset = clip.sourceOffset + offsetIntoClip;
      if (sourceOffset >= buffer.duration) continue;

      const safeDuration = Math.min(playableDuration, buffer.duration - sourceOffset);
      // Convert timeline delta to AudioContext hardware time.
      const when = now + Math.max(0, effectiveStart - playheadTime);

      const source = this.engine.createBufferSource();
      const clipGain = context.createGain();
      const trackGain =
        this.engine.getOrCreateTrackGain(track.id) ?? this.engine.getMasterGain();

      if (!source || !trackGain) continue;

      source.buffer = buffer;
      clipGain.gain.value = Math.max(0, Math.min(1, clip.gain));
      source.connect(clipGain);
      clipGain.connect(trackGain);

      try {
        source.start(when, sourceOffset, safeDuration);
        this.activeSources.push({ source, clipGain });
      } catch {
        clipGain.disconnect();
      }
    }
  }

  /** Stops and disconnects all currently scheduled buffer sources without altering transport state. */
  private stopSourcesOnly(): void {
    for (const entry of this.activeSources) {
      try {
        entry.source.stop();
      } catch {
        // Already stopped
      }
      try {
        entry.source.disconnect();
        entry.clipGain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
    this.activeSources = [];
  }

  /** Starts the `requestAnimationFrame` loop that publishes playhead time and enforces loop/range/end stops. */
  private startClockLoop(): void {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }

    const tick = () => {
      if (this.state !== 'playing' && this.state !== 'recording') {
        return;
      }

      const current = this.getCurrentTime();

      // Seamless loop wrap
      if (
        this.state === 'playing' &&
        this.loopRegion?.enabled &&
        this.loopRegion.endTime > this.loopRegion.startTime &&
        current >= this.loopRegion.endTime
      ) {
        if (this.lastScheduleInput) {
          void this.play(this.lastScheduleInput, this.loopRegion.startTime, 'playing');
          return;
        }
      }

      // Playback range stop
      if (
        this.state === 'playing' &&
        this.playbackRange &&
        current >= this.playbackRange.endTime
      ) {
        this.stopSourcesOnly();
        this.stopClockLoop();
        this.playbackOffset = this.playbackRange.startTime;
        this.emitState('stopped');
        this.emitTime(this.playbackRange.startTime);
        this.emitEnded();
        return;
      }

      // Natural end of project (only when not recording and clips exist)
      if (
        this.state === 'playing' &&
        !this.loopRegion?.enabled &&
        this.projectDuration > 0 &&
        current >= this.projectDuration
      ) {
        this.stopSourcesOnly();
        this.stopClockLoop();
        this.playbackOffset = 0;
        this.emitState('stopped');
        this.emitTime(0);
        this.emitEnded();
        return;
      }

      this.emitTime(current);
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopClockLoop(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** Stops playback, cancels animation frames, and clears all registered listeners. */
  dispose(): void {
    this.stopSourcesOnly();
    this.stopClockLoop();
    this.timeListeners.clear();
    this.stateListeners.clear();
    this.endedListeners.clear();
    this.playbackOffset = 0;
    this.state = 'stopped';
  }
}
