/**
 * Unit tests for `DirtyStateBanner`, covering visibility guards, draft-origin
 * save buttons, save/discard handlers, validation error display/disabling, and
 * theme-variable styling contracts.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';

import { DirtyStateBanner } from './DirtyStateBanner';
import { useTuningConfig } from '../hooks/useTuningConfig';
import { expectNoHardcodedColors, expectUsesThemeVariables } from '../../../test/themeContract';

vi.mock('../hooks/useTuningConfig', () => ({
  useTuningConfig: vi.fn(),
}));

describe('DirtyStateBanner', () => {
  const mockDraft = {
    id: 'draft-1',
    instrumentId: 'guitar',
    name: 'Test Config',
    type: 'custom' as const,
    isProtected: false,
    strings: [],
    baseConfigId: 'custom-1',
    isDirty: true,
    validationErrors: [],
    isNew: false,
  };

  const mockDefaultDraft = {
    ...mockDraft,
    type: 'default' as const,
    baseConfigId: 'guitar-standard',
    name: 'Standard',
  };

  const mockNewDraft = {
    ...mockDraft,
    baseConfigId: null,
    isNew: true,
    name: '',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders null when not dirty', () => {
    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: false,
      draft: null,
      discardDraft: vi.fn(),
      saveDraft: vi.fn(),
      getValidationErrors: vi.fn(() => []),
    });

    render(<DirtyStateBanner />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders null when draft is null', () => {
    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: null,
      discardDraft: vi.fn(),
      saveDraft: vi.fn(),
      getValidationErrors: vi.fn(() => []),
    });

    render(<DirtyStateBanner />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders banner when editing default config with "Save as new" button', () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDefaultDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/You have unsaved changes in/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save as new/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Discard/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save changes/i })).not.toBeInTheDocument();
  });

  it('renders banner when editing custom config with "Save changes" and "Save as new" buttons', () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    expect(screen.getByRole('button', { name: /Save changes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save as new/i })).toBeInTheDocument();
  });

  it('renders banner when creating new config with only "Save" button', () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockNewDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    expect(screen.getByRole('button', { name: /^Save$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save changes/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save as new/i })).not.toBeInTheDocument();
  });

  it('calls discardDraft when Discard button clicked', async () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    await userEvent.click(screen.getByRole('button', { name: /Discard/i }));

    expect(discardDraft).toHaveBeenCalledTimes(1);
  });

  it('calls saveDraft with asNew=true when "Save as new" clicked', async () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDefaultDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    await userEvent.click(screen.getByRole('button', { name: /Save as new/i }));

    expect(saveDraft).toHaveBeenCalledWith({ asNew: true });
  });

  it('calls saveDraft with overwrite=true when "Save changes" clicked', async () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    await userEvent.click(screen.getByRole('button', { name: /Save changes/i }));

    expect(saveDraft).toHaveBeenCalledWith({ overwrite: true });
  });

  it('calls saveDraft with asNew=true when "Save" clicked for new config', async () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockNewDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    await userEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    expect(saveDraft).toHaveBeenCalledWith({ asNew: true });
  });

  it('disables save buttons when validation errors exist', () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => ['Name is required', 'Frequency invalid']);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    expect(screen.getByRole('button', { name: /Save changes/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Save as new/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Discard/i })).not.toBeDisabled();
  });

  it('displays validation errors list', () => {
    const discardDraft = vi.fn();
    const saveDraft = vi.fn();
    const getValidationErrors = vi.fn(() => ['Name is required', 'Frequency must be positive']);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft,
      saveDraft,
      getValidationErrors,
    });

    render(<DirtyStateBanner />);

    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('Frequency must be positive')).toBeInTheDocument();
  });

  it('paints the dirty banner with theme variables', () => {
    const getValidationErrors = vi.fn(() => []);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft: vi.fn(),
      saveDraft: vi.fn(),
      getValidationErrors,
    });

    const { container } = render(<DirtyStateBanner />);

    expectUsesThemeVariables(container, ['--bg-warning', '--border-warning']);
    expectNoHardcodedColors(container);
  });

  it('paints validation errors with theme variables', () => {
    const getValidationErrors = vi.fn(() => ['Name is required']);

    (useTuningConfig as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      isDirty: true,
      draft: mockDraft,
      discardDraft: vi.fn(),
      saveDraft: vi.fn(),
      getValidationErrors,
    });

    const { container } = render(<DirtyStateBanner />);

    expectUsesThemeVariables(container, ['--far']);
    expectNoHardcodedColors(container);
  });
});