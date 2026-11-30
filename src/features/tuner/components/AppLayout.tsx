/**
 * Top-level application layout shell composing the header, tuning configuration
 * sidebar, main tuner workspace, and configuration editor modal.
 */

import { ConfigDropdown } from './ConfigDropdown';
import { InstrumentView } from './InstrumentView';
import { StringContextBar } from './StringContextBar';
import { TunerView } from './TunerView';
import { TuningConfigEditor } from './TuningConfigEditor';
import { useTheme } from '../../../context/ThemeContext';
import { useTunerStore } from '../stores/useTunerStore';
import { useTuningConfig } from '../hooks/useTuningConfig';

/**
 * Inner layout container wired to store orientation and active draft editor state.
 */
function AppLayoutContent({ theme }: { theme: string }) {
  const { draft, discardDraft } = useTuningConfig();
  const instrumentOrientation = useTunerStore((state) => state.instrumentOrientation);
  const setInstrumentOrientation = useTunerStore((state) => state.setInstrumentOrientation);
  const isEditorOpen = draft !== null;

  const handleCloseEditor = () => {
    discardDraft();
  };

  const handleToggleOrientation = () => {
    setInstrumentOrientation(instrumentOrientation === 'horizontal' ? 'vertical' : 'horizontal');
  };

  return (
    <div className="app-layout" data-theme={theme}>
      <header className="app-layout__header">
        <h1 className="app-layout__title">Music App</h1>
        <button
          type="button"
          className="orientation-toggle"
          onClick={handleToggleOrientation}
          aria-label={`Switch to ${instrumentOrientation === 'horizontal' ? 'vertical' : 'horizontal'} orientation`}
        >
          {instrumentOrientation === 'horizontal' ? '⟳' : '⟲'}
        </button>
      </header>

      <div className="app-layout__grid">
        <aside className="app-layout__sidebar" aria-label="Configuration">
          <ConfigDropdown />
          <InstrumentView />
          <StringContextBar />
        </aside>

        <main className="app-layout__main" role="main" data-theme={theme}>
          <TunerView />
        </main>
      </div>

      <TuningConfigEditor isOpen={isEditorOpen} onClose={handleCloseEditor} />
    </div>
  );
}

/**
 * Root layout component that injects the active theme from context into the shell.
 */
export function AppLayout() {
  const { theme } = useTheme();
  return <AppLayoutContent theme={theme} />;
}