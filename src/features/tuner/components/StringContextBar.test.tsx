/**
 * Unit tests for `StringContextBar`, verifying selected-string note and
 * frequency rendering, computed note fallback, selection updates, draft-editor
 * triggering, empty states, and theme-token styling.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ReactNode } from 'react';

import { TuningConfigProvider, useTuningConfig } from '../hooks/TuningConfigContext';
import { useTunerStore } from '../stores/useTunerStore';
import type { TuningConfig } from '../types';
import { StringContextBar } from './StringContextBar';
import {
  expectNoHardcodedColors,
  expectUsesThemeVariables,
} from '../../../test/themeContract';

const activeConfig: TuningConfig = {
  id: 'custom-config-1',
  instrumentId: 'guitar',
  name: 'Custom tuning',
  type: 'custom',
  isProtected: false,
  strings: [
    {
      id: 'string-low',
      label: 'Low string',
      targetFrequency: 82.41,
      customNoteName: 'E₂',
      order: 0,
    },
    {
      id: 'string-high',
      label: 'High string',
      targetFrequency: 329.63,
      order: 1,
    },
  ],
  createdAt: 1,
  updatedAt: 1,
};

/** Reveals the draft the context holds, so the test can read the effect. */
function DraftProbe() {
  const { draft } = useTuningConfig();

  return (
    <div data-testid="draft-probe">
      {draft ? `${draft.baseConfigId}|${draft.name}` : 'no-draft'}
    </div>
  );
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <TuningConfigProvider>
      {children}
      <DraftProbe />
    </TuningConfigProvider>
  );
}

describe('StringContextBar', () => {
  beforeEach(() => {
    useTunerStore.setState({
      tuningConfigs: [],
      activeTuningConfigId: null,
      activeStringId: null,
    });
  });

  it('summarises the selected string with its note and target frequency', () => {
    useTunerStore.setState({
      tuningConfigs: [activeConfig],
      activeTuningConfigId: activeConfig.id,
      activeStringId: 'string-low',
    });

    render(<StringContextBar />, { wrapper });

    const status = screen.getByRole('status');

    expect(status).toHaveTextContent('E₂');
    expect(status).toHaveTextContent('82.41 Hz');
  });

  it('falls back to the computed note name when the string has no custom name', () => {
    useTunerStore.setState({
      tuningConfigs: [activeConfig],
      activeTuningConfigId: activeConfig.id,
      activeStringId: 'string-high',
    });

    render(<StringContextBar />, { wrapper });

    const status = screen.getByRole('status');

    expect(status).toHaveTextContent('E4');
    expect(status).toHaveTextContent('329.63 Hz');
  });

  it('follows the selection instead of the first string', () => {
    useTunerStore.setState({
      tuningConfigs: [activeConfig],
      activeTuningConfigId: activeConfig.id,
      activeStringId: 'string-high',
    });

    const { rerender } = render(<StringContextBar />, { wrapper });

    expect(screen.getByRole('status')).toHaveTextContent('329.63 Hz');

    useTunerStore.setState({ activeStringId: 'string-low' });
    rerender(<StringContextBar />);

    expect(screen.getByRole('status')).toHaveTextContent('82.41 Hz');
  });

  it('opens a draft of the active tuning when the edit button is clicked', async () => {
    const user = userEvent.setup();

    useTunerStore.setState({
      tuningConfigs: [activeConfig],
      activeTuningConfigId: activeConfig.id,
      activeStringId: 'string-low',
    });

    render(<StringContextBar />, { wrapper });

    expect(screen.getByTestId('draft-probe')).toHaveTextContent('no-draft');

    await user.click(screen.getByRole('button', { name: 'Edit tuning' }));

    expect(screen.getByTestId('draft-probe')).toHaveTextContent(
      `${activeConfig.id}|Custom tuning`,
    );
  });

  it('renders nothing when no string is selected', () => {
    useTunerStore.setState({
      tuningConfigs: [activeConfig],
      activeTuningConfigId: activeConfig.id,
      activeStringId: null,
    });

    const { container } = render(<StringContextBar />, { wrapper });

    // The probe is the only child, so the bar itself rendered nothing.
    expect(container.children).toHaveLength(1);
    expect(container.children[0]).toHaveAttribute('data-testid', 'draft-probe');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit tuning' })).toBeNull();
  });

  it('renders nothing when there is no active tuning configuration', () => {
    const { container } = render(<StringContextBar />, { wrapper });

    expect(container.children).toHaveLength(1);
    expect(container.children[0]).toHaveAttribute('data-testid', 'draft-probe');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit tuning' })).toBeNull();
  });

  it('paints its controls with theme variables', () => {
    useTunerStore.setState({
      tuningConfigs: [activeConfig],
      activeTuningConfigId: activeConfig.id,
      activeStringId: 'string-low',
    });

    const { container } = render(<StringContextBar />, { wrapper });

    expectNoHardcodedColors(container);
    expectUsesThemeVariables(container, [
      '--bg-elevated',
      '--border',
      '--text-muted',
    ]);
  });
});
