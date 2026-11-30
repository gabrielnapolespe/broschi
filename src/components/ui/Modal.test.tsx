/**
 * Unit tests for {@link Modal}, verifying portal rendering, theme-token compliance,
 * Escape/backdrop dismissal, keyboard focus trapping, and focus restoration.
 */
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Modal } from './Modal';
import { expectNoHardcodedColors, expectUsesThemeVariables } from '../../test/themeContract';

describe('Modal', () => {
  it('renders an accessible dialog in the document body', () => {
    render(
      <Modal isOpen onClose={() => undefined} title="Tuning settings">
        Modal content
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Tuning settings' });
    expect(document.body.contains(dialog)).toBe(true);
    expect(screen.getByText('Modal content')).toBeDefined();
  });

  // The dialog is portalled to document.body, so its themed subtree is the body
  // rather than the render container.
  it('paints the portalled dialog with theme variables', () => {
    render(
      <Modal isOpen onClose={() => undefined} title="Tuning settings">
        Modal content
      </Modal>,
    );

    expectUsesThemeVariables(document.body, [
      '--overlay',
      '--shadow-overlay',
      '--bg-primary',
    ]);
    expectNoHardcodedColors(document.body);
  });

  it('expresses radius and spacing through design tokens', () => {
    render(
      <Modal isOpen onClose={() => undefined} title="Tuning settings">
        Modal content
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    const header = dialog.querySelector('header');
    const closeButton = screen.getByRole('button', { name: 'Close' });
    const content = dialog.lastElementChild as HTMLElement;

    expect(dialog.style.getPropertyValue('border-radius')).toBe(
      'var(--radius-md)',
    );
    expect(dialog.style.getPropertyValue('padding')).toBe('var(--space-5)');
    expect(dialog.style.getPropertyValue('width')).toBe(
      'calc(100% - var(--space-6))',
    );
    expect(header?.style.getPropertyValue('gap')).toBe('var(--space-4)');
    expect(closeButton.style.getPropertyValue('padding')).toBe('var(--space-1)');
    expect(content.style.getPropertyValue('margin-top')).toBe('var(--space-4)');
  });

  it('closes when Escape is pressed', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    render(
      <Modal isOpen onClose={handleClose} title="Tuning settings">
        Modal content
      </Modal>,
    );

    await user.keyboard('{Escape}');

    expect(handleClose).toHaveBeenCalledOnce();
  });

  it('closes when the overlay is clicked', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();
    render(
      <Modal isOpen onClose={handleClose} title="Tuning settings">
        Modal content
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    await user.click(dialog.parentElement as HTMLElement);

    expect(handleClose).toHaveBeenCalledOnce();
  });

  it('traps focus inside the dialog and restores it on close', async () => {
    const user = userEvent.setup();

    function ModalHarness() {
      const [isOpen, setIsOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setIsOpen(true)}>
            Open settings
          </button>
          <Modal
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            title="Tuning settings"
          >
            <button type="button">Save</button>
          </Modal>
        </>
      );
    }

    render(<ModalHarness />);
    const opener = screen.getByRole('button', { name: 'Open settings' });
    await user.click(opener);

    const dialog = screen.getByRole('dialog');
    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(closeButton);

    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.click(closeButton);
    expect(document.activeElement).toBe(opener);
  });
});
