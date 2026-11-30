/**
 * Assertion helpers for the theme contract declared in `src/index.css`.
 *
 * Components express their colors through CSS variables so that the light and
 * dark palettes defined on `:root` and `[data-theme="dark"]` reach every part
 * of the UI, including content rendered through a portal outside the themed
 * subtree.
 *
 * jsdom does not resolve `var()` here, so these helpers read the literal
 * `style` attribute: it preserves `var(--name)` verbatim, which is exactly what
 * the contract is about.
 */

import { expect } from 'vitest';

const HARDCODED_COLOR_PATTERN =
  /#[0-9a-fA-F]{3,8}|\b(?:rgba?|hsla?|hwb)\(|\b(?:red|blue|green|white|black|gray|grey|orange|purple|yellow|pink|cyan|magenta|silver|navy|teal|olive|maroon|lime|aqua|fuchsia|indigo|violet|gold|khaki|salmon|coral|crimson|beige|ivory|tan|lavender|plum|orchid|sienna|brown|azure)\b/i;

/** Every element inside `root` that carries an inline style. */
export function styledElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[style]'));
}

/** The literal inline style declarations of `root` and its descendants. */
export function inlineStylesOf(root: HTMLElement): string {
  return styledElements(root)
    .map((element) => element.getAttribute('style') ?? '')
    .join(' ');
}

/** The declarations that still hardcode a color instead of using a variable. */
export function hardcodedColorDeclarations(root: HTMLElement): string[] {
  return styledElements(root)
    .map((element) => element.getAttribute('style') ?? '')
    .filter((declaration) => HARDCODED_COLOR_PATTERN.test(declaration));
}

/** Asserts that no inline style hardcodes a color. */
export function expectNoHardcodedColors(root: HTMLElement): void {
  const offenders = hardcodedColorDeclarations(root);

  expect(
    offenders,
    `Expected theme variables instead of hardcoded colors, found: ${offenders.join(
      ' | ',
    )}`,
  ).toHaveLength(0);
}

/** Asserts that every listed theme variable appears in the inline styles. */
export function expectUsesThemeVariables(
  root: HTMLElement,
  variables: readonly string[],
): void {
  const declarations = inlineStylesOf(root);
  const missing = variables.filter(
    (variable) => !declarations.includes(`var(${variable})`),
  );

  expect(
    missing,
    `Expected inline styles to reference ${missing
      .map((variable) => `var(${variable})`)
      .join(', ')}`,
  ).toHaveLength(0);
}