/**
 * Hover- and focus-triggered accessible tooltip wrapper with configurable show delay.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface TooltipProps {
  content: string;
  delayMs?: number;
  children: ReactNode;
}

/**
 * Displays a `role="tooltip"` bubble after `delayMs` when the wrapped trigger receives
 * pointer hover or keyboard focus, wiring `aria-describedby` while visible.
 *
 * @param props.content - Plain text shown inside the tooltip bubble.
 * @param props.delayMs - Delay in milliseconds before revealing the tooltip (default `500` ms).
 */
export function Tooltip({ content, delayMs = 500, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();

  // Cancel any pending reveal timer if the component unmounts while hovered or focused.
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const show = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => setVisible(true), delayMs);
  };

  const hide = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setVisible(false);
  };

  return (
    <span
      className="tooltip-wrapper"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      {visible && (
        <span id={tooltipId} role="tooltip" className="tooltip-bubble">
          {content}
        </span>
      )}
    </span>
  );
}
