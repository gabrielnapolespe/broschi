/**
 * Zustand store managing the bounded undo/redo command stack and internal clip clipboard.
 */
import { create } from 'zustand';

import type { TimelineAudioClip } from '../../timeline/types';
import type { HistoryEntry } from '../types';

/** Maximum number of undo entries retained before evicting the oldest entries. */
const DEFAULT_MAX_HISTORY = 100;

/**
 * State and actions exposed by `useHistoryStore`.
 */
export interface HistoryStoreState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  maxSize: number;
  clipboard: TimelineAudioClip[];

  /** Records a new command, clearing the redo stack and trimming past history to `maxSize`. */
  push: (entry: Omit<HistoryEntry, 'id' | 'timestamp'>) => void;
  /** Reverts the most recent command. Returns `false` if the undo stack is empty. */
  undo: () => boolean;
  /** Re-applies the most recently undone command. Returns `false` if the redo stack is empty. */
  redo: () => boolean;
  /** Clears both undo and redo stacks (e.g., on project load or reset). */
  clear: () => void;
  /** Replaces clipboard contents with shallow clones of the provided clips. */
  setClipboard: (clips: TimelineAudioClip[]) => void;
}

/**
 * Global editing history and clipboard store.
 */
export const useHistoryStore = create<HistoryStoreState>((set, get) => ({
  past: [],
  future: [],
  maxSize: DEFAULT_MAX_HISTORY,
  clipboard: [],

  push: (entry) => {
    const fullEntry: HistoryEntry = {
      ...entry,
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
    };

    set((state) => {
      const nextPast = [...state.past, fullEntry];
      // Evict oldest entries when history exceeds the configured bound.
      if (nextPast.length > state.maxSize) {
        nextPast.splice(0, nextPast.length - state.maxSize);
      }
      // Recording a new edit invalidates any previously undone redo branch.
      return {
        past: nextPast,
        future: [],
      };
    });
  },

  undo: () => {
    const state = get();
    const last = state.past[state.past.length - 1];
    if (!last) {
      return false;
    }

    last.undo();
    set({
      past: state.past.slice(0, -1),
      future: [last, ...state.future],
    });
    return true;
  },

  redo: () => {
    const state = get();
    const next = state.future[0];
    if (!next) {
      return false;
    }

    next.redo();
    set({
      past: [...state.past, next],
      future: state.future.slice(1),
    });
    return true;
  },

  clear: () => {
    set({ past: [], future: [] });
  },

  setClipboard: (clips) => {
    // Shallow-clone clips so subsequent timeline edits do not mutate clipboard entries.
    set({
      clipboard: clips.map((clip) => ({ ...clip })),
    });
  },
}));
