/**
 * Zustand store managing timeline clips, registered audio asset metadata,
 * viewport zoom/scroll/grid state, playhead position, playback range, and loop region.
 */
import { create } from 'zustand';

import { AudioEngine } from '../../audio-engine/AudioEngine';
import {
  createTimelineClip,
  DEFAULT_TIMELINE_DURATION,
  DEFAULT_ZOOM_LEVEL,
  MAX_ZOOM_LEVEL,
  MIN_CLIP_DURATION,
  MIN_ZOOM_LEVEL,
  type LoopRegion,
  type PlaybackRange,
  type SnapMode,
  type TimeFormat,
  type TimelineAudioAsset,
  type TimelineAudioClip,
  type TimelineViewState,
} from '../types';

/** State shape and mutation/query actions for the timeline store. */
export interface TimelineStoreState {
  clips: TimelineAudioClip[];
  assets: Record<string, TimelineAudioAsset>;
  timeline: TimelineViewState;
  playheadTime: number;
  playbackRange: PlaybackRange | null;
  loopRegion: LoopRegion | null;
  selectedClipIds: string[];
  importProgress: number | null;
  importError: string | null;

  // Clip CRUD
  addClip: (clip: TimelineAudioClip) => void;
  updateClip: (id: string, updates: Partial<Omit<TimelineAudioClip, 'id'>>) => void;
  removeClip: (id: string) => void;
  removeClips: (ids: string[]) => void;
  removeClipsForTrack: (trackId: string) => void;
  moveClip: (id: string, targetTrackId: string, startTime: number) => void;
  trimClip: (id: string, sourceOffset: number, duration: number, startTime?: number) => void;
  splitClip: (id: string, splitTime: number) => [TimelineAudioClip, TimelineAudioClip] | null;
  duplicateClip: (id: string, offsetSeconds?: number) => TimelineAudioClip | null;

  // Selection
  selectClips: (ids: string[]) => void;
  toggleClipSelection: (id: string) => void;
  clearSelection: () => void;

  // Assets
  registerAsset: (asset: TimelineAudioAsset) => void;
  unloadAsset: (assetId: string) => void;
  setImportState: (progress: number | null, error?: string | null) => void;

  // View & navigation
  setZoom: (zoomLevel: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setScroll: (scrollX: number, scrollY?: number) => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  setSnapMode: (mode: SnapMode) => void;
  setTimeFormat: (format: TimeFormat) => void;
  setBpm: (bpm: number) => void;

  // Playhead, range & loop
  setPlayheadTime: (time: number) => void;
  setPlaybackRange: (range: PlaybackRange | null) => void;
  setLoopRegion: (loop: LoopRegion | null) => void;
  toggleLoop: () => void;

  // Queries & bulk hydration
  getProjectDuration: () => number;
  setTimelineData: (data: {
    clips: TimelineAudioClip[];
    assets: Record<string, TimelineAudioAsset>;
    timeline?: Partial<TimelineViewState>;
    playbackRange?: PlaybackRange | null;
    loopRegion?: LoopRegion | null;
  }) => void;
  resetTimeline: () => void;
}

/** Initial viewport and musical grid defaults restored on timeline reset. */
const DEFAULT_VIEW_STATE: TimelineViewState = {
  zoomLevel: DEFAULT_ZOOM_LEVEL,
  scrollX: 0,
  scrollY: 0,
  gridEnabled: true,
  snapEnabled: false,
  snapMode: 'second',
  timeFormat: 'time',
  bpm: 120,
  timeSignature: [4, 4],
};

/** Global Zustand store for timeline editing state and view configuration. */
export const useTimelineStore = create<TimelineStoreState>((set, get) => ({
  clips: [],
  assets: {},
  timeline: { ...DEFAULT_VIEW_STATE },
  playheadTime: 0,
  playbackRange: null,
  loopRegion: null,
  selectedClipIds: [],
  importProgress: null,
  importError: null,

  addClip: (clip) => {
    set((state) => ({
      clips: [...state.clips, clip],
    }));
  },

  updateClip: (id, updates) => {
    set((state) => ({
      clips: state.clips.map((clip) =>
        clip.id === id
          ? {
              ...clip,
              ...updates,
              startTime:
                updates.startTime !== undefined
                  ? Math.max(0, updates.startTime)
                  : clip.startTime,
              sourceOffset:
                updates.sourceOffset !== undefined
                  ? Math.max(0, updates.sourceOffset)
                  : clip.sourceOffset,
              duration:
                updates.duration !== undefined
                  ? Math.max(MIN_CLIP_DURATION, updates.duration)
                  : clip.duration,
              gain:
                updates.gain !== undefined
                  ? Math.max(0, Math.min(1, updates.gain))
                  : clip.gain,
            }
          : clip,
      ),
    }));
  },

  removeClip: (id) => {
    set((state) => ({
      clips: state.clips.filter((c) => c.id !== id),
      selectedClipIds: state.selectedClipIds.filter((selectedId) => selectedId !== id),
    }));
  },

  removeClips: (ids) => {
    const idSet = new Set(ids);
    set((state) => ({
      clips: state.clips.filter((c) => !idSet.has(c.id)),
      selectedClipIds: state.selectedClipIds.filter((selectedId) => !idSet.has(selectedId)),
    }));
  },

  removeClipsForTrack: (trackId) => {
    set((state) => {
      const removedIds = new Set(
        state.clips.filter((c) => c.trackId === trackId).map((c) => c.id),
      );
      return {
        clips: state.clips.filter((c) => c.trackId !== trackId),
        selectedClipIds: state.selectedClipIds.filter((id) => !removedIds.has(id)),
      };
    });
  },

  moveClip: (id, targetTrackId, startTime) => {
    set((state) => ({
      clips: state.clips.map((clip) =>
        clip.id === id
          ? { ...clip, trackId: targetTrackId, startTime: Math.max(0, startTime) }
          : clip,
      ),
    }));
  },

  trimClip: (id, sourceOffset, duration, startTime) => {
    const assetMap = get().assets;
    set((state) => ({
      clips: state.clips.map((clip) => {
        if (clip.id !== id) return clip;
        // Clamp trim bounds against the backing asset duration when loaded,
        // while still enforcing MIN_CLIP_DURATION if asset metadata is absent.
        const asset = assetMap[clip.assetId];
        const maxOffset = asset ? Math.max(0, asset.duration - MIN_CLIP_DURATION) : Infinity;
        const clampedOffset = Math.max(0, Math.min(sourceOffset, maxOffset));
        const maxDuration = asset
          ? Math.max(MIN_CLIP_DURATION, asset.duration - clampedOffset)
          : Infinity;
        const clampedDuration = Math.max(
          MIN_CLIP_DURATION,
          Math.min(duration, maxDuration),
        );
        return {
          ...clip,
          sourceOffset: clampedOffset,
          duration: clampedDuration,
          startTime: startTime !== undefined ? Math.max(0, startTime) : clip.startTime,
        };
      }),
    }));
  },

  splitClip: (id, splitTime) => {
    const state = get();
    const clip = state.clips.find((c) => c.id === id);
    if (!clip) return null;

    // Reject splits too close to either edge so both resulting halves remain usable.
    const relativeSplit = splitTime - clip.startTime;
    if (
      relativeSplit < MIN_CLIP_DURATION ||
      clip.duration - relativeSplit < MIN_CLIP_DURATION
    ) {
      return null;
    }

    const firstClip: TimelineAudioClip = {
      ...clip,
      duration: relativeSplit,
    };

    const secondClip = createTimelineClip({
      assetId: clip.assetId,
      trackId: clip.trackId,
      name: `${clip.name} (2)`,
      startTime: splitTime,
      sourceOffset: clip.sourceOffset + relativeSplit,
      duration: clip.duration - relativeSplit,
      gain: clip.gain,
      color: clip.color,
    });

    set({
      clips: state.clips.flatMap((c) => (c.id === id ? [firstClip, secondClip] : [c])),
      selectedClipIds: [firstClip.id, secondClip.id],
    });

    return [firstClip, secondClip];
  },

  duplicateClip: (id, offsetSeconds) => {
    const state = get();
    const clip = state.clips.find((c) => c.id === id);
    if (!clip) return null;

    const newStart =
      offsetSeconds !== undefined ? Math.max(0, offsetSeconds) : clip.startTime + clip.duration;

    const copy = createTimelineClip({
      assetId: clip.assetId,
      trackId: clip.trackId,
      name: `${clip.name} Copy`,
      startTime: newStart,
      sourceOffset: clip.sourceOffset,
      duration: clip.duration,
      gain: clip.gain,
      color: clip.color,
    });

    set({
      clips: [...state.clips, copy],
      selectedClipIds: [copy.id],
    });

    return copy;
  },

  selectClips: (ids) => {
    set({ selectedClipIds: [...new Set(ids)] });
  },

  toggleClipSelection: (id) => {
    set((state) => {
      const exists = state.selectedClipIds.includes(id);
      return {
        selectedClipIds: exists
          ? state.selectedClipIds.filter((item) => item !== id)
          : [...state.selectedClipIds, id],
      };
    });
  },

  clearSelection: () => {
    set({ selectedClipIds: [] });
  },

  registerAsset: (asset) => {
    set((state) => ({
      assets: {
        ...state.assets,
        [asset.id]: asset,
      },
    }));
  },

  unloadAsset: (assetId) => {
    // Release the decoded AudioBuffer from AudioEngine and drop all clips referencing it.
    AudioEngine.getInstance().removeAudioAsset(assetId);
    set((state) => {
      const nextAssets = { ...state.assets };
      delete nextAssets[assetId];
      return {
        assets: nextAssets,
        clips: state.clips.filter((c) => c.assetId !== assetId),
      };
    });
  },

  setImportState: (progress, error = null) => {
    set({ importProgress: progress, importError: error });
  },

  setZoom: (zoomLevel) => {
    const clamped = Math.max(MIN_ZOOM_LEVEL, Math.min(MAX_ZOOM_LEVEL, zoomLevel));
    set((state) => ({
      timeline: { ...state.timeline, zoomLevel: clamped },
    }));
  },

  zoomIn: () => {
    const current = get().timeline.zoomLevel;
    get().setZoom(Math.round(current * 1.25));
  },

  zoomOut: () => {
    const current = get().timeline.zoomLevel;
    get().setZoom(Math.round(current / 1.25));
  },

  setScroll: (scrollX, scrollY) => {
    set((state) => ({
      timeline: {
        ...state.timeline,
        scrollX: Math.max(0, scrollX),
        scrollY: scrollY !== undefined ? Math.max(0, scrollY) : state.timeline.scrollY,
      },
    }));
  },

  toggleGrid: () => {
    set((state) => ({
      timeline: { ...state.timeline, gridEnabled: !state.timeline.gridEnabled },
    }));
  },

  toggleSnap: () => {
    set((state) => ({
      timeline: { ...state.timeline, snapEnabled: !state.timeline.snapEnabled },
    }));
  },

  setSnapMode: (snapMode) => {
    set((state) => ({
      timeline: { ...state.timeline, snapMode },
    }));
  },

  setTimeFormat: (timeFormat) => {
    set((state) => ({
      timeline: { ...state.timeline, timeFormat },
    }));
  },

  setBpm: (bpm) => {
    const clamped = Math.max(30, Math.min(300, Math.round(bpm)));
    set((state) => ({
      timeline: { ...state.timeline, bpm: clamped },
    }));
  },

  setPlayheadTime: (time) => {
    const safe = Number.isFinite(time) ? Math.max(0, time) : 0;
    set({ playheadTime: safe });
  },

  setPlaybackRange: (range) => {
    if (!range) {
      set({ playbackRange: null });
      return;
    }
    const startTime = Math.max(0, Math.min(range.startTime, range.endTime));
    const endTime = Math.max(startTime, Math.max(range.startTime, range.endTime));
    // Clear negligible (<50ms) drags so accidental micro-movements do not leave stray ranges.
    if (endTime - startTime < 0.05) {
      set({ playbackRange: null });
      return;
    }
    set({ playbackRange: { startTime, endTime } });
  },

  setLoopRegion: (loop) => {
    if (!loop) {
      set({ loopRegion: null });
      return;
    }
    const startTime = Math.max(0, Math.min(loop.startTime, loop.endTime));
    // Enforce at least a 0.1s loop window to prevent zero-length playback loops.
    const endTime = Math.max(startTime + 0.1, Math.max(loop.startTime, loop.endTime));
    set({ loopRegion: { startTime, endTime, enabled: loop.enabled } });
  },

  toggleLoop: () => {
    const state = get();
    if (state.loopRegion) {
      set({
        loopRegion: {
          ...state.loopRegion,
          enabled: !state.loopRegion.enabled,
        },
      });
      return;
    }

    // Create a default loop region from playback range or [0, 8s]
    const defaultStart = state.playbackRange?.startTime ?? 0;
    const defaultEnd =
      state.playbackRange?.endTime ??
      Math.max(4, Math.min(8, state.getProjectDuration() || 8));
    set({
      loopRegion: {
        startTime: defaultStart,
        endTime: defaultEnd,
        enabled: true,
      },
    });
  },

  getProjectDuration: () => {
    const { clips, loopRegion, playbackRange } = get();
    let maxEnd = 0;
    for (const clip of clips) {
      const end = clip.startTime + clip.duration;
      if (end > maxEnd) maxEnd = end;
    }
    if (loopRegion && loopRegion.endTime > maxEnd) {
      maxEnd = loopRegion.endTime;
    }
    if (playbackRange && playbackRange.endTime > maxEnd) {
      maxEnd = playbackRange.endTime;
    }
    return maxEnd;
  },

  setTimelineData: ({ clips, assets, timeline, playbackRange, loopRegion }) => {
    set((state) => ({
      clips,
      assets,
      timeline: timeline ? { ...state.timeline, ...timeline } : state.timeline,
      playbackRange: playbackRange !== undefined ? playbackRange : state.playbackRange,
      loopRegion: loopRegion !== undefined ? loopRegion : state.loopRegion,
      selectedClipIds: [],
    }));
  },

  resetTimeline: () => {
    set({
      clips: [],
      assets: {},
      timeline: { ...DEFAULT_VIEW_STATE },
      playheadTime: 0,
      playbackRange: null,
      loopRegion: null,
      selectedClipIds: [],
      importProgress: null,
      importError: null,
    });
  },
}));

/**
 * Computes the total visible timeline span in seconds, guaranteeing at least
 * `DEFAULT_TIMELINE_DURATION` and 15 seconds of trailing workspace padding.
 *
 * @param projectDuration Current end time of the furthest clip or region in seconds.
 */
export function getTimelineVisibleDuration(projectDuration: number): number {
  return Math.max(DEFAULT_TIMELINE_DURATION, Math.ceil(projectDuration + 15));
}
