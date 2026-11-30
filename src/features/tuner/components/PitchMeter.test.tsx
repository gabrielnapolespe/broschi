/**
 * Unit tests for `PitchMeter`, covering ARIA meter semantics, signed and
 * beyond-scale value formatting, tone classification, custom tolerance bands,
 * tick and needle placement, directional hints, inactive/no-signal states, and
 * theme-token compliance.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PitchMeter } from './PitchMeter';
import {
  expectNoHardcodedColors,
  expectUsesThemeVariables,
} from '../../../test/themeContract';

describe('PitchMeter', () => {
  it('exposes the deviation as an accessible meter', () => {
    render(<PitchMeter cents={12} />);

    const meter = screen.getByRole('meter', { name: 'Cents deviation' });

    expect(meter.getAttribute('aria-valuemin')).toBe('-50');
    expect(meter.getAttribute('aria-valuemax')).toBe('50');
    expect(meter.getAttribute('aria-valuenow')).toBe('12');
    expect(meter.getAttribute('aria-valuetext')).toBe('+12 cents');
  });

  it('signs the deviation so the direction is never ambiguous', () => {
    const { rerender } = render(<PitchMeter cents={-12} />);

    expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe(
      '-12 cents',
    );

    rerender(<PitchMeter cents={0} />);

    expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe(
      '0 cents',
    );
  });

  it('clamps the needle to the scale but keeps the real deviation in the value text', () => {
    render(<PitchMeter cents={80} />);

    const meter = screen.getByRole('meter');

    expect(meter.getAttribute('aria-valuenow')).toBe('50');
    expect(meter.getAttribute('aria-valuetext')).toBe(
      '+80 cents (beyond scale)',
    );
  });

  it.each([
    [0, 'in-tune'],
    [12, 'near'],
    [35, 'far'],
  ] as const)('classifies %s cents as %s', (cents, expectedTone) => {
    render(<PitchMeter cents={cents} />);

    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe(
      expectedTone,
    );
  });

  it('follows a custom in-tune tolerance', () => {
    render(<PitchMeter cents={15} inTuneTolerance={20} />);

    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe('in-tune');
  });

  it('marks a tick every 10 cents across the scale', () => {
    render(<PitchMeter cents={0} />);

    const ticks = screen.getAllByTestId('pitch-meter-tick');

    expect(ticks).toHaveLength(11);
    expect(ticks[0]).toHaveAttribute('data-cents', '-50');
    expect(ticks[5]).toHaveAttribute('data-cents', '0');
    expect(ticks[10]).toHaveAttribute('data-cents', '50');
  });

  it('shades the in-tune band around the centre at the tolerance width', () => {
    const { container } = render(<PitchMeter cents={0} />);

    const band = screen.getByTestId('pitch-meter-in-tune-band');

    expect(band.style.left).toBe('45%');
    expect(band.style.width).toBe('10%');
    expect(container).toBeTruthy();
  });

  it.each([
    [-12, 'translateX(38%)'],
    [0, 'translateX(50%)'],
    [12, 'translateX(62%)'],
    [-50, 'translateX(0%)'],
    [50, 'translateX(100%)'],
  ] as const)('places the needle at %s cents', (cents, expectedTransform) => {
    render(<PitchMeter cents={cents} />);

    const needle = screen.getByTestId('pitch-meter-needle');

    expect(needle.style.transform).toBe(expectedTransform);
    expect(needle).toHaveClass('pitch-meter__needle');
  });

  it.each([
    [-12, 'Tune up'],
    [12, 'Tune down'],
    [0, 'In tune'],
  ] as const)('hints the direction for %s cents with %s', (cents, expectedHint) => {
    render(<PitchMeter cents={cents} />);

    expect(screen.getByText(expectedHint)).toBeInTheDocument();
  });

  it('never communicates the tuning state through colour alone', () => {
    render(<PitchMeter cents={-12} />);

    // The hint pairs an icon with text, so the direction survives a reader
    // that cannot distinguish the tone colours.
    expect(screen.getByText('Tune up')).toBeInTheDocument();
    expect(screen.getByRole('meter')).toHaveAttribute('data-tone', 'near');
  });

  it('reports no reading instead of a zero-cent deviation when the value is invalid', () => {
    render(<PitchMeter cents={Number.NaN} />);

    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.getByText('Waiting for signal…')).toBeInTheDocument();
    expect(screen.getByTestId('pitch-meter')).toHaveAttribute(
      'data-state',
      'no-signal',
    );
  });

  it('drops the meter role and the needle while it is disabled', () => {
    render(<PitchMeter cents={12} disabled />);

    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByTestId('pitch-meter-needle')).toBeNull();
    expect(screen.getByText('Tuner inactive')).toBeInTheDocument();
    expect(screen.getByTestId('pitch-meter')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it.each([
    [0, '--in-tune'],
    [12, '--near'],
    [35, '--far'],
  ] as const)('paints the %s cents tone with %s', (cents, toneVariable) => {
    const { container } = render(<PitchMeter cents={cents} />);

    expectUsesThemeVariables(container, [
      toneVariable,
      '--meter-bg',
      '--meter-center',
      '--in-tune',
      '--text-muted',
    ]);
    expectNoHardcodedColors(container);
  });
});
