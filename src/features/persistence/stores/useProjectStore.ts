/**
 * Zustand store holding active project metadata, dirty/save/export status,
 * saved project summaries, and pending crash-recovery snapshot state.
 */
import { create } from 'zustand';

import type { ProjectSnapshotRecord, ProjectSummary } from '../types';

/**
 * State and actions exposed by `useProjectStore`.
 */
export interface ProjectStoreState {
  currentProjectId: string;
  projectName: string;
  /** Creation timestamp in Unix epoch milliseconds. */
  createdAt: number;
  isDirty: boolean;
  /** Last-saved timestamp in Unix epoch milliseconds, or `null` if never saved. */
  lastSaved: number | null;
  savedProjects: ProjectSummary[];
  isSaving: boolean;
  isExporting: boolean;
  recoverySnapshot: ProjectSnapshotRecord | null;
  error: string | null;

  setProjectMeta: (id: string, name: string, createdAt?: number) => void;
  setProjectName: (name: string) => void;
  markDirty: () => void;
  markSaved: (timestamp?: number) => void;
  setSavedProjects: (projects: ProjectSummary[]) => void;
  setSaving: (isSaving: boolean) => void;
  setExporting: (isExporting: boolean) => void;
  setRecoverySnapshot: (snapshot: ProjectSnapshotRecord | null) => void;
  setError: (error: string | null) => void;
}

/**
 * Generates a unique client-side project identifier using timestamp and random entropy.
 */
function createProjectId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Global project persistence state store.
 */
export const useProjectStore = create<ProjectStoreState>((set) => ({
  currentProjectId: createProjectId(),
  projectName: 'Untitled Project',
  createdAt: Date.now(),
  isDirty: false,
  lastSaved: null,
  savedProjects: [],
  isSaving: false,
  isExporting: false,
  recoverySnapshot: null,
  error: null,

  setProjectMeta: (currentProjectId, projectName, createdAt) => {
    set({
      currentProjectId,
      projectName,
      createdAt: createdAt ?? Date.now(),
      isDirty: false,
      error: null,
    });
  },

  setProjectName: (projectName) => {
    set({ projectName, isDirty: true });
  },

  markDirty: () => {
    set({ isDirty: true });
  },

  markSaved: (timestamp) => {
    set({
      isDirty: false,
      lastSaved: timestamp ?? Date.now(),
      error: null,
    });
  },

  setSavedProjects: (savedProjects) => {
    set({ savedProjects });
  },

  setSaving: (isSaving) => {
    set({ isSaving });
  },

  setExporting: (isExporting) => {
    set({ isExporting });
  },

  setRecoverySnapshot: (recoverySnapshot) => {
    set({ recoverySnapshot });
  },

  setError: (error) => {
    set({ error });
  },
}));

export { createProjectId };
