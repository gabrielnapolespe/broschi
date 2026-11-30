/**
 * Unit tests for `StringEditor`, covering input bindings, boundary-aware
 * move up/down buttons, remove callbacks, fieldset legend numbering, required
 * constraints, and theme-token styling.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';

import { StringEditor } from './StringEditor';
import { useTuningConfig } from '../hooks/useTuningConfig';
import type { TuningStringDraft } from '../types';
import { expectNoHardcodedColors, expectUsesThemeVariables } from '../../../test/themeContract';

vi.mock('../hooks/useTuningConfig', () => ({
  useTuningConfig: vi.fn(),
}));

describe('StringEditor', () => {
  const mockStringDraft: TuningStringDraft = {
    id: 'string-1',
    label: 'E',
    targetFrequency: '82.41',
    customNoteName: 'E2',
    order: 0,
    isNew: false,
  };

  const mockUpdateStringDraft = vi.fn();
  const mockValidateDraft = vi.fn();

  function setupMocks() {
    vi.clearAllMocks();
    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      updateStringDraft: mockUpdateStringDraft,
      validateDraft: mockValidateDraft,
    });
  }

  function renderStringEditor(overrides = {}) {
    return render(
      <StringEditor
        stringDraft={mockStringDraft}
        index={0}
        totalStrings={6}
        onMoveUp={() => {}}
        onMoveDown={() => {}}
        onRemove={() => {}}
        {...overrides}
      />,
    );
  }

  it('renders string editor with label, frequency, and custom note name inputs', () => {
    setupMocks();
    renderStringEditor();

    const labelInput = screen.getByLabelText(/Label/);
    const frequencyInput = screen.getByLabelText(/Frequency/);
    const customNoteInput = screen.getByLabelText(/Custom Note Name/);

    expect(labelInput).toHaveValue('E');
    // For number inputs, testing-library returns number value
    expect(frequencyInput).toHaveValue(82.41);
    expect(customNoteInput).toHaveValue('E2');
  });

  it('renders move up/down and remove buttons', () => {
    setupMocks();
    renderStringEditor({ index: 1 });

    expect(screen.getByRole('button', { name: /Move string up/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Move string down/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove string 2/i })).toBeInTheDocument();
  });

  it('disables up button for first string', () => {
    setupMocks();
    renderStringEditor({ index: 0 });

    const upButton = screen.getByRole('button', { name: /Move string up/i });
    expect(upButton).toBeDisabled();
  });

  it('disables down button for last string', () => {
    setupMocks();
    renderStringEditor({ index: 5, totalStrings: 6 });

    const downButton = screen.getByRole('button', { name: /Move string down/i });
    expect(downButton).toBeDisabled();
  });

  it('calls onMoveUp when up button clicked', async () => {
    const user = userEvent.setup();
    setupMocks();
    const onMoveUp = vi.fn();
    renderStringEditor({ index: 1, onMoveUp });

    const upButton = screen.getByRole('button', { name: /Move string up/i });
    await user.click(upButton);

    expect(onMoveUp).toHaveBeenCalledTimes(1);
  });

  it('calls onMoveDown when down button clicked', async () => {
    const user = userEvent.setup();
    setupMocks();
    const onMoveDown = vi.fn();
    renderStringEditor({ index: 0, onMoveDown });

    const downButton = screen.getByRole('button', { name: /Move string down/i });
    await user.click(downButton);

    expect(onMoveDown).toHaveBeenCalledTimes(1);
  });

  it('calls onRemove when remove button clicked', async () => {
    const user = userEvent.setup();
    setupMocks();
    const onRemove = vi.fn();
    renderStringEditor({ onRemove });

    const removeButton = screen.getByRole('button', { name: /Remove string 1/i });
    await user.click(removeButton);

    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('renders fieldset with legend showing string number', () => {
    setupMocks();
    renderStringEditor({ index: 2 });

    expect(screen.getByText('String 3')).toBeInTheDocument();
  });

  it('shows required indicator on label and frequency inputs', () => {
    setupMocks();
    renderStringEditor();

    const labelInput = screen.getByLabelText(/Label/);
    const frequencyInput = screen.getByLabelText(/Frequency/);

    expect(labelInput).toBeRequired();
    expect(frequencyInput).toBeRequired();
  });

  it('does not show required indicator on custom note name input', () => {
    setupMocks();
    renderStringEditor();

    const customNoteInput = screen.getByLabelText(/Custom Note Name/);
    expect(customNoteInput).not.toBeRequired();
  });

  it('paints the fieldset with theme variables', () => {
    setupMocks();
    const { container } = renderStringEditor();

    expectUsesThemeVariables(container, [
      '--border-subtle',
      '--border',
      '--bg-subtle',
    ]);
    expectNoHardcodedColors(container);
  });
});