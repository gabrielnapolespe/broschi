/**
 * Top-level application component composing global providers around the music workspace.
 */
import { AudioEngineProvider } from './features/audio-engine';
import { TuningConfigProvider } from './features/tuner/hooks/TuningConfigContext';
import { MusicWorkspace } from './features/workspace';
import { ThemeProvider } from './context/ThemeContext';

/**
 * Root React component that wires theme state, shared Web Audio engine context,
 * and tuning configuration state into {@link MusicWorkspace}.
 */
export default function App() {
  return (
    <ThemeProvider>
      <AudioEngineProvider>
        <TuningConfigProvider>
          <MusicWorkspace />
        </TuningConfigProvider>
      </AudioEngineProvider>
    </ThemeProvider>
  );
}