/**
 * Vite build and dev-server configuration for the frontend bundle.
 * Splits core framework and state libraries into dedicated vendor chunks for caching.
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Isolate stable vendor libraries from application code to improve long-term cache hit rates.
        manualChunks: {
          react: ['react', 'react-dom'],
          state: ['zustand'],
        },
      },
    },
  },
});
