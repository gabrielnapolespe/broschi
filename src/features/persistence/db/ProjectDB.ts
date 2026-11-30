/**
 * IndexedDB persistence layer for projects, content-addressed audio blobs, and
 * auto-save crash-recovery snapshots, with an in-memory Map fallback for headless/test environments.
 */
import type {
  AudioAssetRecord,
  AudioProjectRecord,
  ProjectSnapshotRecord,
  ProjectSummary,
} from '../types';

const DB_NAME = 'music-workspace-db';
const DB_VERSION = 1;
const PROJECTS_STORE = 'projects';
const ASSETS_STORE = 'audioAssets';
const SNAPSHOTS_STORE = 'snapshots';

/**
 * Reads a `Blob` into an `ArrayBuffer`, falling back to `FileReader` in environments
 * where `Blob.prototype.arrayBuffer` is unavailable (e.g., older jsdom runtimes).
 */
export function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read blob as ArrayBuffer'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Computes a stable content hash for an audio Blob (SHA-256 when Web Crypto
 * is available, deterministic FNV-1a fallback otherwise).
 */
export async function computeBlobHash(blob: Blob): Promise<string> {
  const buffer = await blobToArrayBuffer(blob);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to deterministic fallback
    }
  }

  // 32-bit FNV-1a offset basis (2166136261) and prime (16777619), suffixed with byte length.
  const bytes = new Uint8Array(buffer);
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i] ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}-${bytes.length}`;
}

/** Promisifies a single `IDBRequest` lifecycle. */
function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

/** Resolves once an `IDBTransaction` commits or rejects if it errors/aborts. */
function idbTransactionComplete(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/**
 * IndexedDB storage wrapper for projects, deduplicated audio blobs, and crash
 * recovery snapshots. Gracefully falls back to in-memory Maps when IndexedDB
 * is unavailable (e.g. headless test environments).
 */
export class ProjectDB {
  private static instance: ProjectDB | null = null;

  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private memoryProjects = new Map<string, AudioProjectRecord>();
  private memoryAssets = new Map<string, AudioAssetRecord>();
  private memorySnapshots = new Map<string, ProjectSnapshotRecord>();

  /** Returns the singleton `ProjectDB` instance, creating it lazily on first access. */
  static getInstance(): ProjectDB {
    if (!ProjectDB.instance) {
      ProjectDB.instance = new ProjectDB();
    }
    return ProjectDB.instance;
  }

  /** Resets the singleton instance (primarily for test isolation). */
  static resetInstance(): void {
    ProjectDB.instance = null;
  }

  /** Lazily opens the IndexedDB database and provisions object stores, or resolves `null` on fallback. */
  private async getDB(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') {
      return null;
    }

    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
        try {
          const request = indexedDB.open(DB_NAME, DB_VERSION);
          request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
              db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(ASSETS_STORE)) {
              db.createObjectStore(ASSETS_STORE, { keyPath: 'hash' });
            }
            if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
              db.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'id' });
            }
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }

    return this.dbPromise;
  }

  /**
   * Stores an audio blob keyed by content hash, incrementing `refCount` if an identical
   * blob already exists.
   *
   * @returns Content hash identifying the stored asset.
   */
  async putAssetBlob(blob: Blob, name: string): Promise<string> {
    const hash = await computeBlobHash(blob);
    const db = await this.getDB();

    if (!db) {
      const existing = this.memoryAssets.get(hash);
      if (existing) {
        existing.refCount += 1;
      } else {
        this.memoryAssets.set(hash, {
          hash,
          name,
          mimeType: blob.type || 'audio/wav',
          size: blob.size,
          blob,
          refCount: 1,
          createdAt: Date.now(),
        });
      }
      return hash;
    }

    const tx = db.transaction(ASSETS_STORE, 'readwrite');
    const store = tx.objectStore(ASSETS_STORE);
    const existing = (await idbRequest(store.get(hash))) as AudioAssetRecord | undefined;

    if (existing) {
      store.put({ ...existing, refCount: existing.refCount + 1 });
    } else {
      const record: AudioAssetRecord = {
        hash,
        name,
        mimeType: blob.type || 'audio/wav',
        size: blob.size,
        blob,
        refCount: 1,
        createdAt: Date.now(),
      };
      store.put(record);
    }

    await idbTransactionComplete(tx);
    return hash;
  }

  /** Retrieves a deduplicated audio blob by its content hash, or `null` if missing. */
  async getAssetBlob(hash: string): Promise<Blob | null> {
    const db = await this.getDB();
    if (!db) {
      return this.memoryAssets.get(hash)?.blob ?? null;
    }

    const tx = db.transaction(ASSETS_STORE, 'readonly');
    const record = (await idbRequest(tx.objectStore(ASSETS_STORE).get(hash))) as
      | AudioAssetRecord
      | undefined;
    return record?.blob ?? null;
  }

  /** Upserts a serialized project record by its `id`. */
  async saveProject(project: AudioProjectRecord): Promise<void> {
    const db = await this.getDB();
    if (!db) {
      this.memoryProjects.set(project.id, project);
      return;
    }

    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).put(project);
    await idbTransactionComplete(tx);
  }

  /**
   * Loads a project record by `id` along with a map of its referenced audio blobs keyed by asset ID.
   */
  async loadProject(id: string): Promise<{
    project: AudioProjectRecord;
    assetBlobs: Record<string, Blob>;
  } | null> {
    const db = await this.getDB();
    let project: AudioProjectRecord | undefined;

    if (!db) {
      project = this.memoryProjects.get(id);
    } else {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      project = (await idbRequest(tx.objectStore(PROJECTS_STORE).get(id))) as
        | AudioProjectRecord
        | undefined;
    }

    if (!project) {
      return null;
    }

    const assetBlobs: Record<string, Blob> = {};
    for (const ref of project.assets) {
      if (!ref.hash) continue;
      const blob = await this.getAssetBlob(ref.hash);
      if (blob) {
        assetBlobs[ref.id] = blob;
      }
    }

    return { project, assetBlobs };
  }

  /** Returns lightweight summaries of all saved projects ordered from most recently updated to oldest. */
  async listProjects(): Promise<ProjectSummary[]> {
    const db = await this.getDB();
    let records: AudioProjectRecord[];

    if (!db) {
      records = Array.from(this.memoryProjects.values());
    } else {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      records = (await idbRequest(
        tx.objectStore(PROJECTS_STORE).getAll(),
      )) as AudioProjectRecord[];
    }

    return records
      .map((p) => ({
        id: p.id,
        name: p.name,
        updatedAt: p.updatedAt,
        trackCount: p.tracks.length,
        clipCount: p.clips.length,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /** Deletes a project record by `id` and garbage-collects any unreferenced audio blobs. */
  async deleteProject(id: string): Promise<void> {
    const db = await this.getDB();
    if (!db) {
      this.memoryProjects.delete(id);
      await this.cleanupOrphanedAssets();
      return;
    }

    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(id);
    await idbTransactionComplete(tx);
    await this.cleanupOrphanedAssets();
  }

  /**
   * Scans all saved projects and removes audio asset records whose hashes are no longer
   * referenced by any project.
   */
  async cleanupOrphanedAssets(): Promise<void> {
    const db = await this.getDB();
    if (!db) {
      const referencedHashes = new Set<string>();
      for (const project of this.memoryProjects.values()) {
        for (const asset of project.assets) {
          referencedHashes.add(asset.hash);
        }
      }
      for (const hash of Array.from(this.memoryAssets.keys())) {
        if (!referencedHashes.has(hash)) {
          this.memoryAssets.delete(hash);
        }
      }
      return;
    }

    const readTx = db.transaction([PROJECTS_STORE, ASSETS_STORE], 'readonly');
    const projects = (await idbRequest(
      readTx.objectStore(PROJECTS_STORE).getAll(),
    )) as AudioProjectRecord[];
    const assets = (await idbRequest(
      readTx.objectStore(ASSETS_STORE).getAll(),
    )) as AudioAssetRecord[];

    const referencedHashes = new Set<string>();
    for (const project of projects) {
      for (const asset of project.assets) {
        referencedHashes.add(asset.hash);
      }
    }

    const orphaned = assets.filter((a) => !referencedHashes.has(a.hash));
    if (orphaned.length === 0) return;

    const writeTx = db.transaction(ASSETS_STORE, 'readwrite');
    const store = writeTx.objectStore(ASSETS_STORE);
    for (const asset of orphaned) {
      store.delete(asset.hash);
    }
    await idbTransactionComplete(writeTx);
  }

  /** Persists a crash-recovery auto-save snapshot. */
  async saveSnapshot(snapshot: ProjectSnapshotRecord): Promise<void> {
    const db = await this.getDB();
    if (!db) {
      this.memorySnapshots.set(snapshot.id, snapshot);
      return;
    }

    const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
    tx.objectStore(SNAPSHOTS_STORE).put(snapshot);
    await idbTransactionComplete(tx);
  }

  /** Returns the most recent crash-recovery snapshot by `savedAt`, or `null` if none exist. */
  async getLatestSnapshot(): Promise<ProjectSnapshotRecord | null> {
    const db = await this.getDB();
    let records: ProjectSnapshotRecord[];

    if (!db) {
      records = Array.from(this.memorySnapshots.values());
    } else {
      const tx = db.transaction(SNAPSHOTS_STORE, 'readonly');
      records = (await idbRequest(
        tx.objectStore(SNAPSHOTS_STORE).getAll(),
      )) as ProjectSnapshotRecord[];
    }

    if (records.length === 0) return null;
    records.sort((a, b) => b.savedAt - a.savedAt);
    return records[0] ?? null;
  }

  /** Removes all stored crash-recovery snapshots. */
  async clearSnapshots(): Promise<void> {
    const db = await this.getDB();
    if (!db) {
      this.memorySnapshots.clear();
      return;
    }

    const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
    tx.objectStore(SNAPSHOTS_STORE).clear();
    await idbTransactionComplete(tx);
  }

  /** Returns the total number of deduplicated audio asset blobs currently stored. */
  async getAssetCount(): Promise<number> {
    const db = await this.getDB();
    if (!db) {
      return this.memoryAssets.size;
    }
    const tx = db.transaction(ASSETS_STORE, 'readonly');
    return idbRequest(tx.objectStore(ASSETS_STORE).count());
  }
}
