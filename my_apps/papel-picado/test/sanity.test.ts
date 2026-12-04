import { describe, expect, it } from 'vitest';

describe('papel-picado skeleton', () => {
  it('runs in a jsdom environment', () => {
    expect(typeof document).toBe('object');
  });
});
