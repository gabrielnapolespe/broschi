/**
 * Vitest test runner configuration using jsdom and shared test setup.
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Parse imported stylesheets so CSS-dependent assertions (e.g., design tokens) run accurately.
    css: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
