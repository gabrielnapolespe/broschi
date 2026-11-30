/**
 * Accessible draggable vertical separator between the tuning panel and audio editor.
 */
interface PanelDividerProps {
  /** Current tuning panel width as a percentage in the 15–60 range. */
  dividerPosition?: number;
  isDragging?: boolean;
  onMouseDown?: (event: React.MouseEvent<HTMLDivElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void;
}

/**
 * Renders a focusable ARIA `separator` handle supporting pointer dragging and
 * keyboard resizing via ArrowLeft, ArrowRight, and Home keys.
 */
export function PanelDivider({
  dividerPosition = 25,
  isDragging = false,
  onMouseDown,
  onKeyDown,
}: PanelDividerProps) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize tuning panel"
      aria-valuemin={15}
      aria-valuemax={60}
      aria-valuenow={Math.round(dividerPosition)}
      className={`panel-divider ${isDragging ? 'dragging' : ''}`}
      onMouseDown={onMouseDown}
      onKeyDown={onKeyDown}
      tabIndex={0}
      data-testid="panel-divider"
    >
      <div className="panel-divider__handle" aria-hidden="true" />
    </div>
  );
}
