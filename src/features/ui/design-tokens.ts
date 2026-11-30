/**
 * Consolidated design token references corresponding to CSS custom properties
 * declared in `src/index.css`. All components must reference tokens rather
 * than hardcoding color or spacing values.
 */
export const DESIGN_TOKENS = {
  color: {
    bgPrimary: 'var(--bg-primary)',
    bgSecondary: 'var(--bg-secondary)',
    bgSubtle: 'var(--bg-subtle)',
    bgElevated: 'var(--bg-elevated)',
    bgDanger: 'var(--bg-danger)',
    bgWarning: 'var(--bg-warning)',
    border: 'var(--border)',
    borderSubtle: 'var(--border-subtle)',
    borderDanger: 'var(--border-danger)',
    borderWarning: 'var(--border-warning)',
    textPrimary: 'var(--text-primary)',
    textMuted: 'var(--text-muted)',
    accent: 'var(--accent)',
    accentContrast: 'var(--accent-contrast)',
    focusRing: 'var(--focus-ring)',
    inTune: 'var(--in-tune)',
    near: 'var(--near)',
    far: 'var(--far)',
    farContrast: 'var(--far-contrast)',
  },
  space: {
    1: 'var(--space-1)',
    2: 'var(--space-2)',
    3: 'var(--space-3)',
    4: 'var(--space-4)',
    5: 'var(--space-5)',
    6: 'var(--space-6)',
  },
  radius: {
    sm: 'var(--radius-sm)',
    md: 'var(--radius-md)',
    lg: 'var(--radius-lg)',
  },
  duration: {
    fast: 'var(--dur-fast)',
    slow: 'var(--dur-slow)',
  },
  layout: {
    tuningPanelWidth: 'var(--tuning-panel-width)',
    audioEditorWidth: 'var(--audio-editor-width)',
    transportHeight: 'var(--transport-height)',
    dividerWidth: 'var(--divider-width)',
    trackRowHeight: 'var(--track-row-height)',
  },
} as const;
