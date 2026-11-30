/**
 * Minimal integration-test harness composing the core tuner components inside `TuningConfigProvider`.
 */
import { useTuningConfig } from '../hooks/useTuningConfig';
import { TuningConfigProvider } from '../hooks/TuningConfigContext';
import { ConfigDropdown } from '../components/ConfigDropdown';
import { InstrumentView } from '../components/InstrumentView';
import { TunerView } from '../components/TunerView';
import { DirtyStateBanner } from '../components/DirtyStateBanner';
import { TuningConfigEditor } from '../components/TuningConfigEditor';

function TestTunerAppContent() {
  const { draft, discardDraft } = useTuningConfig();
  const isEditorOpen = draft !== null;

  const handleCloseEditor = () => {
    discardDraft();
  };

  return (
    <div>
      <ConfigDropdown />
      <InstrumentView />
      <TunerView />
      <DirtyStateBanner />
      <TuningConfigEditor isOpen={isEditorOpen} onClose={handleCloseEditor} />
    </div>
  );
}

/** Top-level test harness component wrapping tuner views and the configuration editor modal. */
export function TestTunerApp() {
  return (
    <TuningConfigProvider>
      <TestTunerAppContent />
    </TuningConfigProvider>
  );
}