/**
 * React hook subscribing to the user's `prefers-reduced-motion` OS/browser media query.
 */
import { useEffect, useState } from 'react';

/**
 * Returns `true` when the user has requested reduced motion (`prefers-reduced-motion: reduce`),
 * updating reactively if the system preference changes while the app is open.
 * Safely defaults to `false` during SSR or when `matchMedia` is unavailable.
 */
export function useReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReduced(event.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return prefersReduced;
}
