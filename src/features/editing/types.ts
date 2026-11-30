/**
 * Domain types for command-based undo/redo history entries and clip clipboard payloads.
 */
import type { TimelineAudioClip } from '../timeline/types';

/**
 * Single reversible edit action stored in the undo/redo stack using the command pattern.
 */
export interface HistoryEntry {
  id: string;
  description: string;
  /** Unix timestamp in milliseconds when the edit was recorded. */
  timestamp: number;
  undo: () => void;
  redo: () => void;
}

/**
 * Snapshot of timeline clips placed on the internal editing clipboard.
 */
export interface ClipboardPayload {
  clips: TimelineAudioClip[];
  /** Unix timestamp in milliseconds when the clips were copied. */
  copiedAt: number;
}
