/**
 * Accessible controlled text input primitive with associated label, required marker,
 * error alert wiring, and theme-token styling.
 */
import {
  forwardRef,
  useId,
  type ChangeEventHandler,
  type InputHTMLAttributes,
} from 'react';

/** Props accepted by {@link Input}, enforcing controlled `value` and `onChange` handling. */
export interface InputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'onChange' | 'value'
  > {
  label: string;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  error?: string;
  name?: string;
}

/**
 * Forward-ref controlled `<input>` paired with a `<label>` and optional `role="alert"` error message.
 * Automatically links `aria-invalid` and `aria-describedby` when `error` is present.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input(
    {
      id,
      label,
      value,
      onChange,
      error,
      type = 'text',
      required,
      className,
      name,
      'aria-describedby': ariaDescribedBy,
      ...inputProps
    },
    ref,
  ) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    // Preserve caller-supplied aria-describedby IDs while appending the live error ID when invalid.
    const describedBy = [ariaDescribedBy, error ? errorId : undefined]
      .filter(Boolean)
      .join(' ');

    return (
      <div className={['ui-input', className].filter(Boolean).join(' ')}>
        <label htmlFor={inputId}>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </label>
        <input
          {...inputProps}
          ref={ref}
          id={inputId}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          style={{
            border: `1px solid ${error ? 'var(--far)' : 'var(--border)'}`,
            borderRadius: 'var(--radius-sm)',
            display: 'block',
            marginTop: 'var(--space-1)',
            padding: 'var(--space-2)',
            width: '100%',
          }}
        />
        {error ? (
          <p id={errorId} role="alert" style={{ color: 'var(--far)' }}>
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
