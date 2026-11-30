/**
 * Shared tuning threshold constants and pitch-deviation math utilities.
 */

/** Maximum deviation still considered in tune for auto-advance purposes. */
export const IN_TUNE_CENTS_THRESHOLD = 5;

/**
 * Signed deviation from `targetFrequency` in cents.
 * Positive values are sharp (above the target), negative values are flat.
 *
 * @param frequency - Detected fundamental frequency in Hz (must be > 0).
 * @param targetFrequency - Reference target frequency in Hz (must be > 0).
 * @returns Deviation in cents (100 cents per semitone, 1200 per octave).
 */
export function calculateCents(
  frequency: number,
  targetFrequency: number,
): number {
  return 1_200 * Math.log2(frequency / targetFrequency);
}
