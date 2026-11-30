/**
 * Project serialization, schema migration, store/AudioEngine hydration, and offline
 * stereo 16-bit PCM WAV export utilities.
 */
import { AudioEngine } from '../../audio-engine/AudioEngine';
import { useHistoryStore } from '../../editing/stores/useHistoryStore';
import { useTimelineStore } from '../../timeline/stores/useTimelineStore';
import {
  computePeakEnvelope,
  type TimelineAudioAsset,
  type TimelineAudioClip,
} from '../../timeline/types';
import { useTrackStore } from '../../tracks/stores/useTrackStore';
import { resolveTrackGain, type AudioTrack } from '../../tracks/types';
import { blobToArrayBuffer, ProjectDB } from '../db/ProjectDB';
import {
  PROJECT_SCHEMA_VERSION,
  type AudioProjectRecord,
  type SerializedAssetRef,
} from '../types';

/**
 * Serializes current Zustand stores into a versioned AudioProjectRecord and
 * stores any audio asset blobs in ProjectDB with content-hash deduplication.
 */
export async function serializeProject(
  projectId: string,
  projectName: string,
  createdAt?: number,
): Promise<AudioProjectRecord> {
  const db = ProjectDB.getInstance();
  const trackState = useTrackStore.getState();
  const timelineState = useTimelineStore.getState();

  const serializedAssets: SerializedAssetRef[] = [];

  for (const asset of Object.values(timelineState.assets)) {
    let hash = asset.hash ?? '';
    if (!hash && asset.blob) {
      // Persist new binary blobs once and cache the content hash back on the in-memory asset.
      hash = await db.putAssetBlob(asset.blob, asset.name);
      useTimelineStore.getState().registerAsset({ ...asset, hash });
    }
    serializedAssets.push({
      id: asset.id,
      name: asset.name,
      hash,
      duration: asset.duration,
      sampleRate: asset.sampleRate,
      channels: asset.channels,
    });
  }

  const now = Date.now();
  return {
    id: projectId,
    name: projectName,
    version: PROJECT_SCHEMA_VERSION,
    createdAt: createdAt ?? now,
    updatedAt: now,
    tracks: trackState.tracks.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      volume: t.volume,
      tuningConfigId: t.tuningConfigId,
    })),
    assets: serializedAssets,
    clips: timelineState.clips.map((c) => ({ ...c })),
    timeline: { ...timelineState.timeline },
    transport: {
      loopRegion: timelineState.loopRegion ? { ...timelineState.loopRegion } : null,
      playbackRange: timelineState.playbackRange ? { ...timelineState.playbackRange } : null,
    },
  };
}

/**
 * Migrates older project schema versions forward when needed.
 */
export function migrateProjectRecord(record: AudioProjectRecord): AudioProjectRecord {
  if (record.version === PROJECT_SCHEMA_VERSION) {
    return record;
  }
  return {
    ...record,
    version: PROJECT_SCHEMA_VERSION,
  };
}

/**
 * Restores a serialized project record and its associated audio blobs into
 * AudioEngine, useTrackStore, and useTimelineStore.
 */
export async function deserializeProject(
  rawRecord: AudioProjectRecord,
  assetBlobs: Record<string, Blob>,
): Promise<void> {
  const record = migrateProjectRecord(rawRecord);
  const engine = AudioEngine.getInstance();

  const hydratedAssets: Record<string, TimelineAudioAsset> = {};

  for (const ref of record.assets) {
    const blob = assetBlobs[ref.id];
    let peaks: Float32Array = new Float32Array(256);

    if (blob) {
      try {
        const arrayBuffer = await blobToArrayBuffer(blob);
        const decoded = await engine.loadAudioAsset(ref.id, arrayBuffer, ref.name);
        peaks = computePeakEnvelope(decoded.buffer);
      } catch {
        // Keep silent placeholder peaks if decoding fails in headless environment
      }
    }

    hydratedAssets[ref.id] = {
      id: ref.id,
      name: ref.name,
      duration: ref.duration,
      sampleRate: ref.sampleRate,
      channels: ref.channels,
      peaks,
      blob,
      hash: ref.hash,
    };
  }

  // Restore tracks with transient mixer flags reset and the first track selected.
  const hydratedTracks: AudioTrack[] = record.tracks.map((t, index) => ({
    id: t.id,
    name: t.name,
    color: t.color,
    volume: t.volume,
    mute: false,
    solo: false,
    recordArm: false,
    selected: index === 0,
    clips: [],
    tuningConfigId: typeof t.tuningConfigId === 'string' ? t.tuningConfigId : null,
  }));

  useTrackStore.getState().setTracks(hydratedTracks, hydratedTracks[0]?.id ?? null);
  useTimelineStore.getState().setTimelineData({
    clips: record.clips.map((c) => ({ ...c })),
    assets: hydratedAssets,
    timeline: record.timeline,
    playbackRange: record.transport.playbackRange,
    loopRegion: record.transport.loopRegion,
  });
  // Reset playhead and undo history so prior project commands cannot mutate the newly loaded state.
  useTimelineStore.getState().setPlayheadTime(0);
  useHistoryStore.getState().clear();
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM WAV Blob.
 */
export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.max(1, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  // Standard canonical 44-byte RIFF/WAVE header followed by interleaved little-endian PCM frames.
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  // Clamp normalized [-1, 1] float samples and scale asymmetrically into signed 16-bit PCM [-32768, 32767].
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const raw = channels[ch]?.[i] ?? 0;
      const clamped = Math.max(-1, Math.min(1, raw));
      const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Renders the multitrack arrangement to a stereo WAV Blob via OfflineAudioContext.
 */
export async function exportProjectToWav(
  tracks: AudioTrack[],
  clips: TimelineAudioClip[],
  sampleRate = 44100,
): Promise<Blob> {
  if (typeof OfflineAudioContext === 'undefined') {
    throw new Error('Audio export is not supported in this browser.');
  }

  const engine = AudioEngine.getInstance();
  let totalDuration = 0;
  for (const clip of clips) {
    totalDuration = Math.max(totalDuration, clip.startTime + clip.duration);
  }
  // Ensure a non-empty render buffer (at least 0.5 s) even for an empty arrangement.
  const safeDuration = Math.max(0.5, totalDuration);
  const frameCount = Math.ceil(safeDuration * sampleRate);

  const offlineContext = new OfflineAudioContext(2, frameCount, sampleRate);
  const anySoloed = tracks.some((t) => t.solo);
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  for (const clip of clips) {
    const track = trackMap.get(clip.trackId);
    if (!track) continue;
    const effectiveTrackGain = resolveTrackGain(track, anySoloed);
    if (effectiveTrackGain <= 0) continue;

    const buffer = engine.getAudioBuffer(clip.assetId);
    if (!buffer) continue;

    const source = offlineContext.createBufferSource();
    const gainNode = offlineContext.createGain();
    source.buffer = buffer;
    gainNode.gain.value = effectiveTrackGain * clip.gain;
    source.connect(gainNode);
    gainNode.connect(offlineContext.destination);

    // Guard against source offsets or durations that exceed the decoded buffer length.
    const safeOffset = Math.min(clip.sourceOffset, Math.max(0, buffer.duration - 0.01));
    const safeLength = Math.min(clip.duration, Math.max(0.01, buffer.duration - safeOffset));
    source.start(clip.startTime, safeOffset, safeLength);
  }

  const rendered = await offlineContext.startRendering();
  return encodeAudioBufferToWav(rendered);
}
