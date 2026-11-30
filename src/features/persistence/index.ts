/**
 * Public barrel exports for the project persistence feature (IndexedDB storage,
 * serialization/WAV export, project metadata store, persistence hook, toolbar UI, and types).
 */
export * from './types';
export { ProjectDB, computeBlobHash } from './db/ProjectDB';
export * from './serialization/projectSerializer';
export { useProjectStore } from './stores/useProjectStore';
export { useProjectPersistence } from './hooks/useProjectPersistence';
export { ProjectToolbar } from './components/ProjectToolbar';
