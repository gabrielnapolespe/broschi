/**
 * Public barrel exports for the timeline editing feature (pure clip operations,
 * undo/redo history store, editing actions hook, keyboard shortcuts, and types).
 */
export * from './types';
export * from './engine/EditingEngine';
export { useHistoryStore } from './stores/useHistoryStore';
export { useEditing } from './hooks/useEditing';
export { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
