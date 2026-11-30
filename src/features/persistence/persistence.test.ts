/**
 * Unit and round-trip tests for `ProjectDB` content-hash blob deduplication, project
 * serialization/deserialization, orphaned asset cleanup, and RIFF/WAVE PCM encoding.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { useTimelineStore } from '../timeline/stores/useTimelineStore';
import { createTimelineClip } from '../timeline/types';
import { useTrackStore } from '../tracks/stores/useTrackStore';
import { blobToArrayBuffer, ProjectDB, computeBlobHash } from './db/ProjectDB';
import {
  deserializeProject,
  encodeAudioBufferToWav,
  serializeProject,
} from './serialization/projectSerializer';

describe('Project Persistence', () => {
  beforeEach(() => {
    ProjectDB.resetInstance();
    useTrackStore.setState({
      tracks: [],
      selectedTrackId: null,
      colorIndexCounter: 0,
    });
    useTimelineStore.getState().resetTimeline();
  });

  it('deduplicates identical audio blobs by content hash in ProjectDB', async () => {
    const db = ProjectDB.getInstance();
    const blobA = new Blob([new Uint8Array([10, 20, 30, 40])], { type: 'audio/wav' });
    const blobB = new Blob([new Uint8Array([10, 20, 30, 40])], { type: 'audio/wav' });

    const hashA = await db.putAssetBlob(blobA, 'a.wav');
    const hashB = await db.putAssetBlob(blobB, 'b.wav');

    expect(hashA).toBe(hashB);
    expect(await db.getAssetCount()).toBe(1);
    expect(await computeBlobHash(blobA)).toBe(hashA);
  });

  it('serializes, saves, loads, and deserializes a full project round-trip', async () => {
    const db = ProjectDB.getInstance();
    const trackId = useTrackStore
      .getState()
      .addTrack({ name: 'Acoustic', tuningConfigId: 'guitar-standard' });
    const blob = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])], { type: 'audio/webm' });

    useTimelineStore.getState().registerAsset({
      id: 'asset-1',
      name: 'acoustic.webm',
      duration: 4.5,
      sampleRate: 44100,
      channels: 1,
      peaks: new Float32Array([0, 0.5, -0.5, 0.25]),
      blob,
    });
    useTimelineStore.getState().addClip(
      createTimelineClip({
        id: 'clip-1',
        assetId: 'asset-1',
        trackId,
        name: 'Intro',
        startTime: 1.5,
        sourceOffset: 0.25,
        duration: 3,
        color: '#FF6B6B',
      }),
    );

    const record = await serializeProject('proj-1', 'Demo Song');
    await db.saveProject(record);

    const projects = await db.listProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0]?.name).toBe('Demo Song');

    // Clear stores and restore
    useTrackStore.getState().setTracks([], null);
    useTimelineStore.getState().resetTimeline();

    const loaded = await db.loadProject('proj-1');
    expect(loaded).not.toBeNull();
    if (!loaded) {
      throw new Error('Expected project to load');
    }
    await deserializeProject(loaded.project, loaded.assetBlobs);

    expect(useTrackStore.getState().tracks).toHaveLength(1);
    expect(useTrackStore.getState().tracks[0]?.name).toBe('Acoustic');
    expect(useTrackStore.getState().tracks[0]?.tuningConfigId).toBe('guitar-standard');
    expect(useTimelineStore.getState().clips).toHaveLength(1);
    expect(useTimelineStore.getState().clips[0]?.startTime).toBe(1.5);
    expect(useTimelineStore.getState().assets['asset-1']?.name).toBe('acoustic.webm');

    // Deleting project cleans up orphaned assets
    await db.deleteProject('proj-1');
    expect(await db.listProjects()).toHaveLength(0);
    expect(await db.getAssetCount()).toBe(0);
  });

  it('encodes an AudioBuffer to a valid RIFF WAVE PCM blob', async () => {
    // Minimal stereo AudioBuffer stub with constant 0.25 amplitude samples.
    const fakeBuffer = {
      numberOfChannels: 2,
      sampleRate: 44100,
      length: 100,
      getChannelData: () => new Float32Array(100).fill(0.25),
    } as unknown as AudioBuffer;

    const wav = encodeAudioBufferToWav(fakeBuffer);
    expect(wav.type).toBe('audio/wav');
    // 44-byte header + 100 samples * 2 channels * 2 bytes = 444 bytes
    expect(wav.size).toBe(444);

    const bytes = new Uint8Array(await blobToArrayBuffer(wav));
    const header = String.fromCharCode(
      bytes[0] ?? 0,
      bytes[1] ?? 0,
      bytes[2] ?? 0,
      bytes[3] ?? 0,
    );
    expect(header).toBe('RIFF');
  });
});
