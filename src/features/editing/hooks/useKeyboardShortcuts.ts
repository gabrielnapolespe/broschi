/**
 * Global keyboard shortcut listener for DAW transport, timeline editing, and history actions.
 */
import { useEffect } from 'react';

import { useTimelineStore } from '../../timeline/stores/useTimelineStore';

/**
 * Callbacks invoked by `useKeyboardShortcuts` when matching key combinations are pressed.
 */
export interface KeyboardShortcutHandlers {
  onTogglePlayPause: () => void;
  onStop: () => void;
  /** Seeks the playhead relative to its current position (`deltaSeconds` in seconds). */
  onSeekDelta: (deltaSeconds: number) => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onToggleGridSnap: () => void;
  onToggleLoop: () => void;
}

/**
 * Returns true when focus is inside a form control or editable region so shortcuts
 * do not hijack normal typing.
 */
function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Attaches a window-level `keydown` listener for workspace shortcuts (Space, Enter,
 * Arrow seek, Ctrl/Cmd+Z/Y/C/V, Delete/Backspace, S, D, G, L) and removes it on unmount.
 */
export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableElement(event.target)) {
        return;
      }

      const key = event.key;
      const lowerKey = key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;

      if (mod && lowerKey === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handlers.onRedo();
        } else {
          handlers.onUndo();
        }
        return;
      }

      if (mod && lowerKey === 'y') {
        event.preventDefault();
        handlers.onRedo();
        return;
      }

      // Only intercept Copy when timeline clips are selected so native text copying still works.
      if (mod && lowerKey === 'c') {
        if (useTimelineStore.getState().selectedClipIds.length > 0) {
          event.preventDefault();
          handlers.onCopy();
        }
        return;
      }

      if (mod && lowerKey === 'v') {
        event.preventDefault();
        handlers.onPaste();
        return;
      }

      // Ignore unhandled modifier shortcuts so browser defaults remain intact.
      if (mod || event.altKey) {
        return;
      }

      switch (key) {
        case ' ':
          event.preventDefault();
          handlers.onTogglePlayPause();
          break;
        case 'Enter':
          event.preventDefault();
          handlers.onStop();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          handlers.onSeekDelta(event.shiftKey ? -10 : -1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          handlers.onSeekDelta(event.shiftKey ? 10 : 1);
          break;
        case 'Delete':
        case 'Backspace':
          if (useTimelineStore.getState().selectedClipIds.length > 0) {
            event.preventDefault();
            handlers.onDelete();
          }
          break;
        default:
          if (lowerKey === 's') {
            if (useTimelineStore.getState().selectedClipIds.length > 0) {
              event.preventDefault();
              handlers.onSplit();
            }
          } else if (lowerKey === 'd') {
            if (useTimelineStore.getState().selectedClipIds.length > 0) {
              event.preventDefault();
              handlers.onDuplicate();
            }
          } else if (lowerKey === 'g') {
            event.preventDefault();
            handlers.onToggleGridSnap();
          } else if (lowerKey === 'l') {
            event.preventDefault();
            handlers.onToggleLoop();
          }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handlers]);
}
