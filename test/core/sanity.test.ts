import { describe, expect, it } from 'vitest';
import * as core from '../../src/core/index.js';

describe('core package skeleton', () => {
  it('loads the barrel in a DOM-free node environment', () => {
    expect(typeof core).toBe('object');
    expect(typeof (globalThis as Record<string, unknown>).window).toBe('undefined');
    expect(typeof (globalThis as Record<string, unknown>).document).toBe('undefined');
  });
});
