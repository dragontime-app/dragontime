import { describe, it, expect } from 'vitest';
import { flameColor } from '../src/renderer/alert-effects';

describe('flameColor', () => {
  it('starts white-hot and fully opaque-ish', () => {
    expect(flameColor(0)).toBe('rgba(255, 246, 214, 0.950)');
  });

  it('passes through the logo yellow', () => {
    expect(flameColor(0.2)).toBe('rgba(254, 211, 59, 0.900)');
  });

  it('interpolates between stops', () => {
    expect(flameColor(0.35)).toBe('rgba(255, 175, 60, 0.800)');
  });

  it('fades out fully and clamps out-of-range input', () => {
    expect(flameColor(1)).toBe('rgba(120, 30, 40, 0.000)');
    expect(flameColor(2)).toBe(flameColor(1));
    expect(flameColor(-1)).toBe(flameColor(0));
  });
});
