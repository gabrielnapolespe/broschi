/**
 * Accessible portalled dialog component with Escape/backdrop dismissal,
 * keyboard focus trapping, and focus restoration on close.
 */
import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

/** Width preset supported by {@link Modal}. */
export type ModalSize = 'sm' | 'md' | 'lg';

/** Props accepted by {@link Modal}. */
export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: ModalSize;
}

// Selector matching natively focusable elements for Tab-key trapping inside the dialog.
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const SIZE_STYLES: Record<ModalSize, { maxWidth: string }> = {
  sm: { maxWidth: '24rem' },
  md: { maxWidth: '36rem' },
  lg: { maxWidth: '48rem' },
};

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  );
}

/**
 * Renders a modal dialog via a `document.body` portal when `isOpen` is true.
 * Traps Tab navigation within the dialog, closes on Escape or backdrop click,
 * and returns focus to the triggering element when unmounted or closed.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
}: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // Keep latest onClose callback in a ref so the keyboard/focus effect does not re-run on parent re-renders.
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') {
      return undefined;
    }

    // Capture the element that triggered the modal so focus can be restored on cleanup.
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = dialogRef.current;

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialog) {
        return;
      }

      const focusableElements = getFocusableElements(dialog);

      if (focusableElements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) {
        return;
      }

      // Wrap Tab focus at the dialog boundaries to keep keyboard users inside the modal.
      if (
        event.shiftKey &&
        (document.activeElement === firstElement ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  // Only dismiss when the pointer press starts directly on the backdrop, not inside the dialog.
  const handleOverlayMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onCloseRef.current();
    }
  };

  return createPortal(
    <div
      className="ui-modal"
      onMouseDown={handleOverlayMouseDown}
      style={{
        alignItems: 'center',
        backgroundColor: 'var(--overlay)',
        display: 'flex',
        inset: 0,
        justifyContent: 'center',
        position: 'fixed',
        zIndex: 1000,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={['ui-modal__dialog', `ui-modal__dialog--${size}`]
          .filter(Boolean)
          .join(' ')}
        style={{
          backgroundColor: 'var(--bg-primary)',
          borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-overlay)',
          maxHeight: '90vh',
          maxWidth: SIZE_STYLES[size].maxWidth,
          overflowY: 'auto',
          padding: 'var(--space-5)',
          width: 'calc(100% - var(--space-6))',
        }}
      >
        <header
          style={{
            alignItems: 'center',
            display: 'flex',
            gap: 'var(--space-4)',
            justifyContent: 'space-between',
          }}
        >
          <h2 id={titleId} style={{ margin: 0 }}>
            {title}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close"
            onClick={() => onCloseRef.current()}
            style={{
              background: 'transparent',
              border: 0,
              cursor: 'pointer',
              fontSize: '1.25rem',
              lineHeight: 1,
              padding: 'var(--space-1)',
            }}
          >
            ×
          </button>
        </header>
        <div style={{ marginTop: 'var(--space-4)' }}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
