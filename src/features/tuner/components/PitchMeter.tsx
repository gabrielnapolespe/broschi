/**
 * Horizontal precision pitch deviation meter spanning -50 to +50 cents with a
 * tolerance band, 10-cent tick marks, transform-only needle animation, and
 * redundant directional icon/text cues.
 */

import type { CSSProperties } from 'react';

import { IN_TUNE_CENTS_THRESHOLD } from '../tunerConstants';

/** Half-width of the scale, in cents. The meter reads from -50 to +50. */
const SCALE_LIMIT = 50;

/** Distance between two tick marks, in cents. */
const TICK_STEP = 10;

/** Deviation, in cents, beyond which a reading counts as far off. */
const NEAR_CENTS_THRESHOLD = 20;

type MeterTone = 'in-tune' | 'near' | 'far';

const TONE_COLORS: Record<MeterTone, string> = {
  'in-tune': 'var(--in-tune)',
  near: 'var(--near)',
  far: 'var(--far)',
};

/** Tick marks along the scale, from -50 to +50 in steps of 10 cents. */
const TICKS = Array.from(
  { length: (SCALE_LIMIT * 2) / TICK_STEP + 1 },
  (_, index) => -SCALE_LIMIT + index * TICK_STEP,
);

export interface PitchMeterProps {
  /** Signed deviation from the target pitch, in cents. */
  cents: number;
  /** Deviation still considered in tune, in cents. Defaults to 5. */
  inTuneTolerance?: number;
  /** Whether the meter is currently measuring a pitch. */
  disabled?: boolean;
}

/**
 * Clamps a deviation to the readable range of the scale. The caller keeps the
 * unclamped value so the meter can report a reading that exceeds the scale.
 */
function clampCents(cents: number): number {
  return Math.min(SCALE_LIMIT, Math.max(-SCALE_LIMIT, cents));
}

/** Formats a deviation with an explicit sign, for example `+12 cents`. */
function formatSignedCents(cents: number): string {
  return `${cents > 0 ? '+' : ''}${cents} cents`;
}

/**
 * Classifies a deviation into a tone. The in-tune band follows the configured
 * tolerance; anything past `NEAR_CENTS_THRESHOLD` is far off.
 */
function getTone(cents: number, tolerance: number): MeterTone {
  const absoluteCents = Math.abs(cents);

  if (absoluteCents <= tolerance) {
    return 'in-tune';
  }

  if (absoluteCents <= NEAR_CENTS_THRESHOLD) {
    return 'near';
  }

  return 'far';
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      height="12"
      viewBox="0 0 12 12"
      width="12"
    >
      <path
        d="M 2.5 6.2 L 5 8.7 L 9.5 3.6"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      height="12"
      viewBox="0 0 12 12"
      width="12"
    >
      <path d="M 6 2 L 10 9.5 L 2 9.5 Z" fill="currentColor" />
    </svg>
  );
}

function ArrowDownIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      height="12"
      viewBox="0 0 12 12"
      width="12"
    >
      <path d="M 6 10 L 10 2.5 L 2 2.5 Z" fill="currentColor" />
    </svg>
  );
}

/**
 * Horizontal precision pitch meter.
 *
 * The scale spans -50 to +50 cents with a tick every 10 cents and a shaded
 * band around the centre whose width follows the in-tune tolerance. The needle
 * animates its transform only, so the transition never triggers layout.
 *
 * While the meter measures a reading it exposes the `meter` role and its
 * value. Without a reading it drops the role entirely: a zero-cent reading
 * would otherwise be indistinguishable from "no signal".
 */
export function PitchMeter({
  cents,
  inTuneTolerance = IN_TUNE_CENTS_THRESHOLD,
  disabled = false,
}: PitchMeterProps) {
  const tolerance = Number.isFinite(inTuneTolerance)
    ? Math.min(SCALE_LIMIT, Math.max(0, inTuneTolerance))
    : IN_TUNE_CENTS_THRESHOLD;
  const hasReading = Number.isFinite(cents);
  const isActive = hasReading && !disabled;
  const signedCents = hasReading ? Math.round(cents) : 0;
  const clampedCents = clampCents(signedCents);
  const isBeyondScale = hasReading && Math.abs(cents) > SCALE_LIMIT;
  const tone = getTone(clampedCents, tolerance);
  // Map clamped cents in [-SCALE_LIMIT, +SCALE_LIMIT] linearly onto 0%..100% of track width
  const needlePosition = ((clampedCents + SCALE_LIMIT) / (SCALE_LIMIT * 2)) * 100;

  const trackStyle: CSSProperties = {
    backgroundColor: 'var(--meter-bg)',
    borderRadius: '999px',
    height: '1rem',
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  };

  const hintStyle: CSSProperties = {
    alignItems: 'center',
    color: isActive ? TONE_COLORS[tone] : 'var(--text-muted)',
    display: 'flex',
    fontSize: '0.875rem',
    fontWeight: 600,
    gap: 'var(--space-1)',
    justifyContent: 'center',
    margin: 'var(--space-2) 0 0',
  };

  const valueText = isBeyondScale
    ? `${formatSignedCents(signedCents)} (beyond scale)`
    : formatSignedCents(signedCents);

  return (
    <div
      aria-disabled={disabled ? true : undefined}
      aria-label={isActive ? 'Cents deviation' : undefined}
      aria-valuemax={isActive ? SCALE_LIMIT : undefined}
      aria-valuemin={isActive ? -SCALE_LIMIT : undefined}
      aria-valuenow={isActive ? clampedCents : undefined}
      aria-valuetext={isActive ? valueText : undefined}
      data-state={isActive ? 'active' : disabled ? 'inactive' : 'no-signal'}
      data-testid="pitch-meter"
      data-tone={isActive ? tone : undefined}
      role={isActive ? 'meter' : undefined}
      style={{ width: '100%' }}
    >
      <div aria-hidden="true" style={trackStyle}>
        <div
          data-testid="pitch-meter-in-tune-band"
          style={{
            backgroundColor: 'var(--in-tune)',
            bottom: 0,
            left: `${50 - tolerance}%`,
            opacity: 0.35,
            position: 'absolute',
            top: 0,
            width: `${tolerance * 2}%`,
          }}
        />

        {TICKS.map((tickCents) => {
          const isMajor = tickCents === 0 || Math.abs(tickCents) === SCALE_LIMIT;

          return (
            <div
              data-cents={tickCents}
              data-testid="pitch-meter-tick"
              key={tickCents}
              style={{
                backgroundColor: 'var(--meter-center)',
                bottom: 0,
                height: isMajor ? '100%' : '55%',
                left: `${tickCents + SCALE_LIMIT}%`,
                opacity: isMajor ? 1 : 0.45,
                position: 'absolute',
                top: 0,
                transform: 'translateX(-50%)',
                width: '1px',
              }}
            />
          );
        })}

        {isActive ? (
          <div
            className="pitch-meter__needle"
            data-testid="pitch-meter-needle"
            style={{
              bottom: 0,
              left: 0,
              pointerEvents: 'none',
              position: 'absolute',
              right: 0,
              top: 0,
              transform: `translateX(${needlePosition}%)`,
            }}
          >
            <div
              style={{
                backgroundColor: TONE_COLORS[tone],
                borderRadius: '999px',
                bottom: 0,
                left: 0,
                position: 'absolute',
                top: 0,
                transform: 'translateX(-50%)',
                width: '3px',
              }}
            />
          </div>
        ) : null}
      </div>

      <div
        aria-hidden="true"
        style={{
          color: 'var(--text-muted)',
          display: 'flex',
          fontSize: '0.75rem',
          justifyContent: 'space-between',
          marginTop: 'var(--space-1)',
        }}
      >
        <span>-{SCALE_LIMIT}</span>
        <span>0</span>
        <span>+{SCALE_LIMIT}</span>
      </div>

      <p style={hintStyle}>
        {!isActive ? null : tone === 'in-tune' ? (
          <CheckIcon />
        ) : clampedCents < 0 ? (
          <ArrowUpIcon />
        ) : (
          <ArrowDownIcon />
        )}
        <span>
          {!isActive
            ? disabled
              ? 'Tuner inactive'
              : 'Waiting for signal…'
            : tone === 'in-tune'
              ? 'In tune'
              : clampedCents < 0
                ? 'Tune up'
                : 'Tune down'}
        </span>
      </p>
    </div>
  );
}
