/**
 * Unit tests for {@link Button}, covering click handling, disabled state,
 * variant/size metadata attributes, and CSS design-token compliance.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button, type ButtonVariant } from './Button';
import { expectNoHardcodedColors, expectUsesThemeVariables } from '../../test/themeContract';

// Theme custom properties expected to be referenced by each Button variant.
const VARIABLE_NAMES: Record<ButtonVariant, readonly string[]> = {
  primary: ['--accent', '--accent-contrast'],
  secondary: ['--bg-secondary', '--border', '--text-primary'],
  danger: ['--far', '--far-contrast'],
  ghost: [],
};

describe('Button', () => {
  it('renders its children and handles clicks', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(
      <Button onClick={handleClick}>Save tuning</Button>,
    );

    await user.click(screen.getByRole('button', { name: 'Save tuning' }));

    expect(handleClick).toHaveBeenCalledOnce();
  });

  it('does not handle clicks while disabled', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(
      <Button disabled onClick={handleClick}>
        Save tuning
      </Button>,
    );

    await user.click(screen.getByRole('button', { name: 'Save tuning' }));

    expect(handleClick).not.toHaveBeenCalled();
  });

  it('exposes the requested variant and size', () => {
    render(
      <Button variant="danger" size="lg">
        Delete
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Delete' });
    expect(button.getAttribute('data-variant')).toBe('danger');
    expect(button.getAttribute('data-size')).toBe('lg');
  });

  it.each([
    ['sm', 'var(--space-1) var(--space-3)'],
    ['md', 'var(--space-2) var(--space-4)'],
    ['lg', 'var(--space-3) var(--space-5)'],
  ] as const)(
    'expresses the %s size through radius and spacing tokens',
    (size, padding) => {
      render(
        <Button size={size}>Save tuning</Button>,
      );

      const button = screen.getByRole('button', { name: 'Save tuning' });

      expect(button.style.getPropertyValue('border-radius')).toBe(
        'var(--radius-sm)',
      );
      expect(button.style.getPropertyValue('padding')).toBe(padding);
    },
  );

  it.each(['primary', 'secondary', 'danger', 'ghost'] as const)(
    'paints the %s variant with theme variables',
    (variant) => {
      const { container } = render(<Button variant={variant}>Act</Button>);

      expectUsesThemeVariables(container, VARIABLE_NAMES[variant]);
      expectNoHardcodedColors(container);
    },
  );
});
