# Music Workspace Frontend

An integrated React + TypeScript musical workspace combining a precision Web Audio instrument tuner with a multitrack audio editor, timeline, recording engine, non-destructive clip editing, and IndexedDB project persistence.

## Features

- **Instrument Tuner (Left Panel):** YIN pitch detection in an `AudioWorklet`, interactive vertical SVG instrument string selector, cents meter, custom tuning CRUD, and auto-advance.
- **Multitrack Audio Editor (Right Panel):** Track management (volume/dB, mute, solo, record arm, drag-to-reorder), audio file import, Canvas waveform rendering, zoomable timeline, playback range selection, and loop regions.
- **Global Transport & Playback:** Sample-accurate Web Audio scheduling driven by `AudioContext.currentTime`, seamless looping, 60fps direct-DOM playhead sync, and master volume control.
- **Audio Recording:** Shared microphone lifecycle (no duplicate streams with the tuner), input monitoring with feedback prevention, overdub playback, latency compensation, and take management.
- **Non-Destructive Editing:** Move, left/right trim, split, duplicate, copy/paste, grid snapping, bounded undo/redo history, and DAW keyboard shortcuts.
- **Project Persistence & Export:** IndexedDB project and content-deduplicated audio asset storage, periodic auto-save snapshots with crash recovery, and offline 16-bit PCM WAV mixdown export.

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start Vite development server
- `npm run typecheck` — Run strict TypeScript checks (`tsconfig.json` & `tsconfig.node.json`)
- `npm run lint` — Run ESLint across the repository
- `npm test` — Run the Vitest unit & integration test suite
- `npm run build` — Typecheck and create production bundle in `dist/`

## Documentation

- [User Guide](./docs/USER_GUIDE.md)
- [Architecture & API Reference](./docs/API.md)
- [Implementation Plan](./docs/planning/MULTITRACK_AUDIO_EDITOR_IMPLEMENTATION_PLAN.md)
- [Phase 0 Audit & ADRs](./docs/planning/PHASE0_AUDIT_AND_ADRS.md)
