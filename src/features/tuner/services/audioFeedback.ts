/**
 * Confirmation tone played when the tuner auto-advances to the next string.
 *
 * Uses the Web Audio API directly (no dependency): a short 880 Hz sine tone
 * with a 10 ms attack and a 150 ms exponential release to avoid clicks.
 */

const CONFIRMATION_FREQUENCY_HZ = 880;
const TONE_DURATION_SECONDS = 0.15;
const PEAK_GAIN = 0.3;
const ATTACK_SECONDS = 0.01;
const RELEASE_FLOOR = 0.001;
// Stop shortly after the release ends so the tone is not cut by the envelope.
const STOP_MARGIN_SECONDS = 0.01;

let audioContextInstance: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContextInstance) {
    audioContextInstance = new AudioContext();
  }

  return audioContextInstance;
}

/**
 * Plays the confirmation tone and resolves when it finishes.
 * The AudioContext is created lazily on the first user-driven call and reused.
 */
export async function playConfirmationTone(): Promise<void> {
  const context = getAudioContext();

  // Browsers start the context suspended until a user gesture occurs.
  if (context.state === 'suspended') {
    await context.resume();
  }

  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(CONFIRMATION_FREQUENCY_HZ, now);

  gainNode.gain.setValueAtTime(0, now);
  gainNode.gain.linearRampToValueAtTime(PEAK_GAIN, now + ATTACK_SECONDS);
  gainNode.gain.exponentialRampToValueAtTime(
    RELEASE_FLOOR,
    now + TONE_DURATION_SECONDS,
  );

  oscillator.connect(gainNode);
  gainNode.connect(context.destination);

  return new Promise<void>((resolve) => {
    oscillator.onended = () => {
      resolve();
    };
    oscillator.start(now);
    oscillator.stop(now + TONE_DURATION_SECONDS + STOP_MARGIN_SECONDS);
  });
}