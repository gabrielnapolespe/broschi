/**
 * ESLint flat configuration for the React + TypeScript frontend.
 * Uses FlatCompat to bridge legacy plugin presets into ESLint v9 flat config format.
 */
import js from '@eslint/js';
import { FlatCompat } from '@eslint/eslintrc';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

// Translate eslintrc-style shareable configs relative to this config file's directory.
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

export default [
  {
    ignores: ['dist', 'coverage', '.superpowers', 'playwright-screenshots.js'],
  },
  js.configs.recommended,
  {
    settings: {
      react: { version: '18.3' },
    },
  },
  ...compat.extends(
    'plugin:@typescript-eslint/recommended',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
  ),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    settings: {
      react: { version: '18.3' },
    },
    rules: {
      // React 17+ automatic JSX runtime does not require React in scope.
      'react/react-in-jsx-scope': 'off',
      // Warn when exports break Vite Fast Refresh boundaries, while allowing exported constants.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
];
