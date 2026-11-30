/**
 * Unit tests for {@link ErrorBoundary}, verifying error capture, fallback rendering,
 * and section recovery via the reload button.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './ErrorBoundary';

// Controlled test child that throws synchronously during render when `shouldThrow` is enabled.
function ExplodingChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Synthetic failure');
  }
  return <p>Healthy content</p>;
}

describe('ErrorBoundary', () => {
  it('catches render errors and allows recovery', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = render(
      <ErrorBoundary areaName="Audio Editor">
        <ExplodingChild shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId('error-boundary-audio-editor')).toBeInTheDocument();
    expect(screen.getByText('Synthetic failure')).toBeInTheDocument();

    rerender(
      <ErrorBoundary areaName="Audio Editor">
        <ExplodingChild shouldThrow={false} />
      </ErrorBoundary>,
    );

    await userEvent.click(screen.getByRole('button', { name: /reload section/i }));
    expect(screen.getByText('Healthy content')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
