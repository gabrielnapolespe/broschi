/**
 * Reusable themed button primitive styled exclusively via CSS design tokens.
 */
import type {
  ButtonHTMLAttributes,
  CSSProperties,
} from 'react';

/** Visual emphasis variant supported by {@link Button}. */
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'ghost';

/** Padding and typography scale supported by {@link Button}. */
export type ButtonSize = 'sm' | 'md' | 'lg';

/** Props accepted by {@link Button}, extending native HTML button attributes. */
export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_STYLES: Record<ButtonVariant, CSSProperties> = {
  primary: {
    backgroundColor: 'var(--accent)',
    borderColor: 'var(--accent)',
    color: 'var(--accent-contrast)',
  },
  secondary: {
    backgroundColor: 'var(--bg-secondary)',
    borderColor: 'var(--border)',
    color: 'var(--text-primary)',
  },
  danger: {
    backgroundColor: 'var(--far)',
    borderColor: 'var(--far)',
    color: 'var(--far-contrast)',
  },
  ghost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    color: 'inherit',
  },
};

const SIZE_STYLES: Record<ButtonSize, CSSProperties> = {
  sm: {
    fontSize: '0.875rem',
    padding: 'var(--space-1) var(--space-3)',
  },
  md: {
    fontSize: '1rem',
    padding: 'var(--space-2) var(--space-4)',
  },
  lg: {
    fontSize: '1.125rem',
    padding: 'var(--space-3) var(--space-5)',
  },
};

/**
 * Renders a native `<button>` defaulting to `type="button"` (preventing accidental form submission)
 * with variant and size tokens exposed via `data-variant` and `data-size` attributes.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className,
  style,
  ...buttonProps
}: ButtonProps) {
  const classNames = [
    'ui-button',
    `ui-button--${variant}`,
    `ui-button--${size}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      {...buttonProps}
      type={type}
      className={classNames}
      data-variant={variant}
      data-size={size}
      style={{
        border: '1px solid',
        borderRadius: 'var(--radius-sm)',
        cursor: buttonProps.disabled ? 'not-allowed' : 'pointer',
        fontWeight: 600,
        opacity: buttonProps.disabled ? 0.6 : 1,
        ...VARIANT_STYLES[variant],
        ...SIZE_STYLES[size],
        ...style,
      }}
    />
  );
}
