/**
 * Accessible indeterminate loading indicator backed by CSS keyframe rotation
 * (automatically paused under `prefers-reduced-motion: reduce`).
 */
interface LoadingSpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Renders a visual spinner ring paired with `role="status"` and a visually hidden label
 * for assistive technologies.
 *
 * @param props.label - Accessible status text announced to screen readers (defaults to `"Loading…"`).
 * @param props.size - Visual ring size preset (`'sm' | 'md' | 'lg'`).
 */
export function LoadingSpinner({ label = 'Loading…', size = 'md' }: LoadingSpinnerProps) {
  return (
    <span
      className={`loading-spinner loading-spinner--${size}`}
      role="status"
      aria-label={label}
      data-testid="loading-spinner"
    >
      <span className="loading-spinner__ring" aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}
