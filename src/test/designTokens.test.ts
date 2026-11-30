/**
 * Contract tests for CSS custom properties and base utilities declared in `src/index.css`.
 * Ensures light and dark theme parity, consistent scale tokens, and typography/accessibility defaults.
 */
import { describe, expect, it } from 'vitest';
import css from '../index.css?raw';

interface CssBlock {
  selector: string;
  declarations: Map<string, string>;
}

/** Parses the flat (non-nested) rule blocks of the token stylesheet. */
function parseBlocks(source: string): CssBlock[] {
  const blocks: CssBlock[] = [];
  // Matches non-nested selector { declarations } blocks; assumes no nested braces or braces inside comments.
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
  let match = rulePattern.exec(source);

  while (match !== null) {
    const selector = (match[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const declarations = new Map<string, string>();

    for (const declaration of (match[2] ?? '').split(';')) {
      const separator = declaration.indexOf(':');
      if (separator === -1) {
        continue;
      }

      const name = declaration.slice(0, separator).trim();
      const value = declaration.slice(separator + 1).trim();
      if (name.length > 0) {
        declarations.set(name, value);
      }
    }

    if (selector.length > 0) {
      blocks.push({ selector, declarations });
    }

    match = rulePattern.exec(source);
  }

  return blocks;
}

function blockFor(selector: string): CssBlock {
  const block = parseBlocks(css).find((entry) => entry.selector === selector);

  expect(
    block,
    `Expected a "${selector}" rule block in src/index.css`,
  ).toBeDefined();

  return block as CssBlock;
}

const THEME_VARIABLES = [
  '--bg-elevated',
  '--focus-ring',
  '--instrument-body',
  '--instrument-neck',
  '--instrument-string',
  '--instrument-fret',
  '--instrument-peg',
] as const;

const SCALE_VARIABLES: Record<string, string> = {
  '--space-1': '4px',
  '--space-2': '8px',
  '--space-3': '12px',
  '--space-4': '16px',
  '--space-5': '24px',
  '--space-6': '32px',
  '--radius-sm': '4px',
  '--radius-md': '8px',
  '--radius-lg': '12px',
  '--dur-fast': '80ms',
  '--dur-slow': '200ms',
};

describe('design tokens', () => {
  it('declares every theme variable in both themes', () => {
    const light = blockFor(':root').declarations;
    const dark = blockFor("[data-theme='dark']").declarations;

    for (const variable of THEME_VARIABLES) {
      expect(light.get(variable), `${variable} missing from :root`).toBeTruthy();
      expect(
        dark.get(variable),
        `${variable} missing from [data-theme='dark']`,
      ).toBeTruthy();
    }
  });

  it('keeps spacing, radius and duration scales identical across themes', () => {
    const light = blockFor(':root').declarations;
    const dark = blockFor("[data-theme='dark']").declarations;

    for (const [variable, expected] of Object.entries(SCALE_VARIABLES)) {
      expect(light.get(variable), `${variable} in :root`).toBe(expected);
      expect(dark.get(variable), `${variable} in [data-theme='dark']`).toBe(
        expected,
      );
    }
  });

  it('uses the documented elevated-surface values', () => {
    expect(blockFor(':root').declarations.get('--bg-elevated')?.toLowerCase()).toBe(
      '#ffffff',
    );
    expect(
      blockFor("[data-theme='dark']").declarations
        .get('--bg-elevated')
        ?.toLowerCase(),
    ).toBe('#27272a');
  });

  it('derives the focus ring from the accent in both themes', () => {
    expect(blockFor(':root').declarations.get('--focus-ring')).toBe(
      'var(--accent)',
    );
    expect(
      blockFor("[data-theme='dark']").declarations.get('--focus-ring'),
    ).toBe('var(--accent)');
  });

  it('gives the instrument palette distinct values per theme', () => {
    const light = blockFor(':root').declarations;
    const dark = blockFor("[data-theme='dark']").declarations;

    for (const variable of THEME_VARIABLES.filter((name) =>
      name.startsWith('--instrument-'),
    )) {
      expect(light.get(variable), `${variable} in :root`).not.toBe(
        dark.get(variable),
      );
    }
  });

  it('applies the system font stack and tabular numerals on body', () => {
    const body = blockFor('body').declarations;

    expect(body.get('font-family')).toContain('-apple-system');
    expect(body.get('font-family')).toContain('sans-serif');
    expect(body.get('font-variant-numeric')).toBe('tabular-nums');
  });

  it('provides a visually-hidden utility', () => {
    const utility = blockFor('.visually-hidden').declarations;

    expect(utility.get('position')).toBe('absolute');
    expect(utility.get('overflow')).toBe('hidden');
  });
});
