import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { UI } from '../src/shared/config';

/**
 * UI Config Synchronization Tests
 *
 * These tests verify that the pixel values in config.ts stay in sync with
 * the rem-based CSS variables in styles.css.
 *
 * Conversion formula: pixels = rem * 16 (browser default font size)
 *
 * When a test fails, it means either:
 * 1. A CSS variable was changed without updating config.ts
 * 2. A config.ts constant was changed without updating styles.css
 * 3. The conversion math is incorrect
 */

const CSS_PATH = join(__dirname, '../src/renderer/styles.css');
const cssContent = readFileSync(CSS_PATH, 'utf-8');

/**
 * Extract a CSS variable value from the :root section
 */
function getCssVariable(varName: string): string | null {
  // Match pattern: --var-name: value; (with optional spaces and comments)
  const regex = new RegExp(`--${varName}:\\s*([^;/]+)`);
  const match = cssContent.match(regex);
  return match ? match[1].trim() : null;
}

/**
 * Convert rem to pixels (assuming 16px base)
 */
function remToPx(rem: number): number {
  return rem * 16;
}

/**
 * Parse a rem value string (e.g., "2.4rem") to number
 */
function parseRem(value: string): number | null {
  const match = value.match(/^([\d.]+)rem$/);
  return match ? parseFloat(match[1]) : null;
}

describe('UI Config ↔ CSS Sync', () => {
  it('INSET_PX matches --inset', () => {
    const cssValue = getCssVariable('inset');
    expect(cssValue).not.toBeNull();

    const remValue = parseRem(cssValue!);
    expect(remValue).not.toBeNull();
    expect(UI.INSET_PX).toBe(remToPx(remValue!));
  });
});
