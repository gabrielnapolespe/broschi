/**
 * React hook managing project persistence workflows (new, open, save, save-as, delete),
 * WAV mixdown downloads, dirty tracking, periodic auto-save snapshots, and unload warnings.
 */
import { useCallback, useEffect } from 'react';

import { useHistoryStore } from '../../editing/stores/useHistoryStore';
import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { PlaybackEngine } from '../../transport/engine/PlaybackEngine';
import { ProjectDB } from '../db/ProjectDB';
import {
  deserializeProject,
  exportProjectToWav,
  serializeProject,
} from '../serialization/projectSerializer';
import { createProjectId, useProjectStore } from '../stores/useProjectStore';

/** Interval in milliseconds between automatic crash-recovery snapshots while dirty. */
const AUTO_SAVE_INTERVAL_MS = 30_000;

/**
 * Exposes project persistence state and actions, and mounts background effects for
 * loading the saved project list, detecting crash-recovery snapshots, tracking dirty
 * state across stores, saving periodic snapshots, and guarding browser unload.
 */
export function useProjectPersistence() {
  const currentProjectId = useProjectStore((s) => s.currentProjectId);
  const projectName = useProjectStore((s) => s.projectName);
  const createdAt = useProjectStore((s) => s.createdAt);
  const isDirty = useProjectStore((s) => s.isDirty);
  const lastSaved = useProjectStore((s) => s.lastSaved);
  const savedProjects = useProjectStore((s) => s.savedProjects);
  const isSaving = useProjectStore((s) => s.isSaving);
  const isExporting = useProjectStore((s) => s.isExporting);
  const recoverySnapshot = useProjectStore((s) => s.recoverySnapshot);
  const error = useProjectStore((s) => s.error);

  const setProjectMeta = useProjectStore((s) => s.setProjectMeta);
  const setProjectName = useProjectStore((s) => s.setProjectName);
  const markDirty = useProjectStore((s) => s.markDirty);
  const markSaved = useProjectStore((s) => s.markSaved);
  const setSavedProjects = useProjectStore((s) => s.setSavedProjects);
  const setSaving = useProjectStore((s) => s.setSaving);
  const setExporting = useProjectStore((s) => s.setExporting);
  const setRecoverySnapshot = useProjectStore((s) => s.setRecoverySnapshot);
  const setError = useProjectStore((s) => s.setError);

  const refreshProjectList = useCallback(async () => {
    try {
      const list = await ProjectDB.getInstance().listProjects();
      setSavedProjects(list);
    } catch {
      // Ignore initial list errors
    }
  }, [setSavedProjects]);

  const saveProject = useCallback(
    async (overrideName?: string) => {
      const store = useProjectStore.getState();
      const targetName = (overrideName ?? store.projectName).trim() || 'Untitled Project';
      setSaving(true);
      setError(null);

      try {
        const record = await serializeProject(
          store.currentProjectId,
          targetName,
          store.createdAt,
        );
        const db = ProjectDB.getInstance();
        await db.saveProject(record);
        // Clear pending auto-save snapshots once the project is explicitly persisted.
        await db.clearSnapshots();
        setProjectMeta(record.id, record.name, record.createdAt);
        markSaved(record.updatedAt);
        await refreshProjectList();
        return true;
      } catch (saveError) {
        setError(
          saveError instanceof Error ? saveError.message : 'Failed to save project.',
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [markSaved, refreshProjectList, setError, setProjectMeta, setSaving],
  );

  const saveProjectAs = useCallback(
    async (newName: string) => {
      const newId = createProjectId();
      const trimmed = newName.trim() || 'Untitled Project Copy';
      setProjectMeta(newId, trimmed, Date.now());
      return saveProject(trimmed);
    },
    [saveProject, setProjectMeta],
  );

  const newProject = useCallback(() => {
    PlaybackEngine.getInstance().stop();
    useTrackStore.getState().setTracks([], null);
    useTimelineStore.getState().resetTimeline();
    useHistoryStore.getState().clear();
    setProjectMeta(createProjectId(), 'Untitled Project', Date.now());
  }, [setProjectMeta]);

  const openProject = useCallback(
    async (id: string) => {
      setError(null);
      try {
        PlaybackEngine.getInstance().stop();
        const loaded = await ProjectDB.getInstance().loadProject(id);
        if (!loaded) {
          setError('Project not found.');
          return false;
        }
        await deserializeProject(loaded.project, loaded.assetBlobs);
        setProjectMeta(loaded.project.id, loaded.project.name, loaded.project.createdAt);
        markSaved(loaded.project.updatedAt);
        return true;
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Failed to open project.',
        );
        return false;
      }
    },
    [markSaved, setError, setProjectMeta],
  );

  const deleteSavedProject = useCallback(
    async (id: string) => {
      await ProjectDB.getInstance().deleteProject(id);
      await refreshProjectList();
    },
    [refreshProjectList],
  );

  const exportWav = useCallback(async () => {
    setExporting(true);
    setError(null);

    try {
      const tracks = useTrackStore.getState().tracks;
      const clips = useTimelineStore.getState().clips;
      const wavBlob = await exportProjectToWav(tracks, clips);
      // Trigger a browser file download and release the transient object URL immediately.
      const url = URL.createObjectURL(wavBlob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${projectName.replace(/[^a-z0-9_-]/gi, '_') || 'mixdown'}.wav`;
      anchor.click();
      URL.revokeObjectURL(url);
      return true;
    } catch (exportError) {
      setError(
        exportError instanceof Error ? exportError.message : 'Failed to export WAV.',
      );
      return false;
    } finally {
      setExporting(false);
    }
  }, [projectName, setError, setExporting]);

  const recoverSnapshot = useCallback(async () => {
    if (!recoverySnapshot) return;
    const db = ProjectDB.getInstance();
    const assetBlobs: Record<string, Blob> = {};
    for (const asset of recoverySnapshot.project.assets) {
      const blob = await db.getAssetBlob(asset.hash);
      if (blob) assetBlobs[asset.id] = blob;
    }
    await deserializeProject(recoverySnapshot.project, assetBlobs);
    setProjectMeta(
      recoverySnapshot.project.id,
      recoverySnapshot.project.name,
      recoverySnapshot.project.createdAt,
    );
    // Keep the recovered session marked dirty until the user performs an explicit save.
    markDirty();
    await db.clearSnapshots();
    setRecoverySnapshot(null);
  }, [markDirty, recoverySnapshot, setProjectMeta, setRecoverySnapshot]);

  const dismissRecovery = useCallback(async () => {
    await ProjectDB.getInstance().clearSnapshots();
    setRecoverySnapshot(null);
  }, [setRecoverySnapshot]);

  // Load saved projects & check crash recovery snapshot on mount
  useEffect(() => {
    void refreshProjectList();
    void ProjectDB.getInstance()
      .getLatestSnapshot()
      .then((snapshot) => {
        if (snapshot) {
          setRecoverySnapshot(snapshot);
        }
      })
      .catch(() => undefined);
  }, [refreshProjectList, setRecoverySnapshot]);

  // Mark dirty when tracks or clips change
  useEffect(() => {
    const unsubTracks = useTrackStore.subscribe((state, prev) => {
      if (state.tracks !== prev.tracks) {
        markDirty();
      }
    });
    const unsubTimeline = useTimelineStore.subscribe((state, prev) => {
      if (state.clips !== prev.clips) {
        markDirty();
      }
    });
    return () => {
      unsubTracks();
      unsubTimeline();
    };
  }, [markDirty]);

  // Periodic auto-save snapshot when dirty (every 30s)
  useEffect(() => {
    if (!isDirty) return;

    const timer = window.setInterval(() => {
      const store = useProjectStore.getState();
      if (!store.isDirty) return;
      void serializeProject(store.currentProjectId, store.projectName, store.createdAt)
        .then((record) =>
          ProjectDB.getInstance().saveSnapshot({
            id: `snap-${record.id}`,
            projectId: record.id,
            savedAt: Date.now(),
            project: record,
          }),
        )
        .catch(() => undefined);
    }, AUTO_SAVE_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [isDirty]);

  // Warn before unload if unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (useProjectStore.getState().isDirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  return {
    currentProjectId,
    projectName,
    createdAt,
    isDirty,
    lastSaved,
    savedProjects,
    isSaving,
    isExporting,
    recoverySnapshot,
    error,
    setProjectName,
    newProject,
    openProject,
    saveProject,
    saveProjectAs,
    deleteSavedProject,
    exportWav,
    recoverSnapshot,
    dismissRecovery,
    refreshProjectList,
  };
}
