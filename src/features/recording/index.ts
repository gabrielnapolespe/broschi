/**
 * Public API for the recording feature, exporting capture engine, Zustand state store,
 * React orchestration hook, indicator UI component, and recording types.
 */
export * from './types';
export { RecordingEngine } from './engine/RecordingEngine';
export { useRecordingStore } from './stores/useRecordingStore';
export { useRecording } from './hooks/useRecording';
export { RecordingIndicator } from './components/RecordingIndicator';
