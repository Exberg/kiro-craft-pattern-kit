import { describe, expect, it } from 'vitest';

describe('stencil-forge sanity', () => {
  it('runs in a DOM environment', () => {
    expect(typeof document).toBe('object');
  });
});
