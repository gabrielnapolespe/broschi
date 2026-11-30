/**
 * Bottom studio transport bar composing playback, recording, time display,
 * loop toggle, recording error alert, and master volume controls.
 */
import { useRecording } from '../../recording/hooks/useRecording';
import { useTransport } from '../hooks/useTransport';
import { LoopControls } from './LoopControls';
import { MasterVolume } from './MasterVolume';
import { PlaybackControls } from './PlaybackControls';
import { RecordingControls } from './RecordingControls';
import { TimeDisplay } from './TimeDisplay';

/**
 * Connected footer bar coordinating `useTransport` and `useRecording` actions
 * across the left (playback/recording), center (time/loop/errors), and right (master volume) zones.
 */
export function TransportBar() {
  const {
    state,
    currentTime,
    duration,
    loopRegion,
    masterVolume,
    isMasterMuted,
    timeFormat,
    bpm,
    beatsPerBar,
    togglePlayPause,
    stop,
    returnToStart,
    rewind,
    fastForward,
    toggleLoop,
    setMasterVolume,
    toggleMasterMute,
    toggleTimeFormat,
  } = useTransport();

  const {
    status: recordingStatus,
    elapsedSeconds,
    monitoringEnabled,
    error: recordingError,
    toggleRecording,
    cancelRecording,
    setMonitoringEnabled,
  } = useRecording();

  // Finalize an in-progress recording before stopping transport so the take is not left dangling.
  const handleStop = () => {
    if (recordingStatus === 'recording') {
      void toggleRecording();
    }
    stop();
  };

  return (
    <footer
      className="transport-bar"
      data-testid="transport-bar"
      aria-label="Transport controls"
    >
      <div className="transport-bar__left" data-testid="transport-left">
        <PlaybackControls
          state={state}
          onReturnToStart={() => void returnToStart()}
          onRewind={() => void rewind()}
          onTogglePlayPause={() => void togglePlayPause()}
          onStop={handleStop}
          onFastForward={() => void fastForward()}
        />
        <RecordingControls
          status={recordingStatus}
          elapsedSeconds={elapsedSeconds}
          monitoringEnabled={monitoringEnabled}
          onToggleRecord={() => void toggleRecording()}
          onCancelRecord={cancelRecording}
          onToggleMonitoring={() => setMonitoringEnabled(!monitoringEnabled)}
        />
      </div>

      <div className="transport-bar__center" data-testid="transport-center">
        <TimeDisplay
          currentTime={currentTime}
          duration={duration}
          timeFormat={timeFormat}
          bpm={bpm}
          beatsPerBar={beatsPerBar}
          onToggleFormat={toggleTimeFormat}
        />
        <LoopControls loopRegion={loopRegion} onToggleLoop={toggleLoop} />
        {recordingError && (
          <span className="transport-bar__error" role="alert">
            {recordingError}
          </span>
        )}
      </div>

      <div className="transport-bar__right" data-testid="transport-right">
        <MasterVolume
          volume={masterVolume}
          isMuted={isMasterMuted}
          onChangeVolume={setMasterVolume}
          onToggleMute={toggleMasterMute}
        />
      </div>
    </footer>
  );
}
