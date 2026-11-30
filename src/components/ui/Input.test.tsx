/**
 * Unit tests for {@link Input}, covering label association, validation alert semantics,
 * ref forwarding, and theme-token styling in resting and error states.
 */
import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Input } from './Input';
import { expectNoHardcodedColors, expectUsesThemeVariables } from '../../test/themeContract';

describe('Input', () => {
  it('associates its label with the input and reports changes', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    render(
      <Input
        label="Target frequency"
        value="82.41"
        onChange={handleChange}
      />,
    );

    const input = screen.getByLabelText('Target frequency');
    await user.type(input, '9');

    expect(handleChange).toHaveBeenCalled();
  });

  it('connects an error message to the input', () => {
    render(
      <Input
        label="Target frequency"
        value=""
        onChange={() => undefined}
        error="Enter a valid frequency"
      />,
    );

    const input = screen.getByLabelText('Target frequency');
    const error = screen.getByRole('alert');

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);
  });

  it('forwards its ref to the native input', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(
      <Input
        ref={inputRef}
        label="Target frequency"
        value=""
        onChange={() => undefined}
      />,
    );

    expect(inputRef.current).toBeInstanceOf(HTMLInputElement);
  });

  it('expresses radius and spacing through design tokens', () => {
    render(
      <Input label="Target frequency" value="82.41" onChange={() => undefined} />,
    );

    const input = screen.getByLabelText('Target frequency');

    expect(input.style.getPropertyValue('border-radius')).toBe(
      'var(--radius-sm)',
    );
    expect(input.style.getPropertyValue('padding')).toBe('var(--space-2)');
    expect(input.style.getPropertyValue('margin-top')).toBe('var(--space-1)');
  });

  it('paints its resting border with the theme border variable', () => {
    const { container } = render(
      <Input label="Target frequency" value="82.41" onChange={() => undefined} />,
    );

    expectUsesThemeVariables(container, ['--border']);
    expectNoHardcodedColors(container);
  });

  it('paints its error state with the theme danger variables', () => {
    const { container } = render(
      <Input
        label="Target frequency"
        value=""
        onChange={() => undefined}
        error="Enter a valid frequency"
      />,
    );

    // The error border replaces the resting --border with --far.
    expectUsesThemeVariables(container, ['--far']);
    expectNoHardcodedColors(container);
  });
});
