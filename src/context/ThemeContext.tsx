/**
 * Global light/dark theme context that resolves system preference and persisted overrides,
 * syncing the active theme to `<html data-theme="...">` for CSS custom properties.
 */
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/** Supported color scheme values synchronized with `[data-theme]` in `src/index.css`. */
export type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

/** `localStorage` key used to persist the user's explicit theme selection. */
export const THEME_STORAGE_KEY = 'tuner:theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

function getSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }

  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  } catch {
    return 'light';
  }
}

function readStoredTheme(): Theme | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const storedTheme: unknown = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(storedTheme) ? storedTheme : null;
  } catch {
    // Storage can be unavailable (private mode, blocked cookies): fall back.
    return null;
  }
}

function writeStoredTheme(theme: Theme): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The in-memory theme remains usable when storage is unavailable or full.
  }
}

// Prefer an explicit persisted choice over the OS color-scheme media query.
function resolveInitialTheme(): Theme {
  return readStoredTheme() ?? getSystemTheme();
}

/**
 * Provides theme state and mutators (`setTheme`, `toggleTheme`) to descendant components
 * and mirrors the active value onto `document.documentElement[data-theme]`.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(resolveInitialTheme);

  // Layout effect so the attribute is in place before the browser paints,
  // avoiding a flash of the wrong theme on first load.
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const setTheme = useCallback((nextTheme: Theme) => {
    if (!isTheme(nextTheme)) {
      return;
    }

    setThemeState(nextTheme);
    writeStoredTheme(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((currentTheme) => {
      const nextTheme: Theme = currentTheme === 'dark' ? 'light' : 'dark';
      writeStoredTheme(nextTheme);
      return nextTheme;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, toggleTheme, setTheme }),
    [theme, toggleTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Reads the active {@link ThemeContextValue} from the nearest {@link ThemeProvider}.
 * @throws {Error} When called outside a {@link ThemeProvider}.
 */
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }

  return context;
}