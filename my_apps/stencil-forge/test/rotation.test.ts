import { describe, expect, it } from 'vitest';
import { applyDrag, wrapAngle } from '../src/rotation';

describe('rotation', () => {
  it('wraps angles into [0, 2π)', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(Math.PI * 2)).toBe(0);
    expect(wrapAngle(-Math.PI / 2)).toBeCloseTo(1.5 * Math.PI);
    expect(wrapAngle(5 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-1e-18)).toBeLessThan(Math.PI * 2);
    expect(wrapAngle(NaN)).toBe(0);
  });

  it('a drag of one full width rotates 360° and returns to start', () => {
    expect(applyDrag(1, 800, 800)).toBeCloseTo(1);
    expect(applyDrag(0, 200, 800)).toBeCloseTo(1.5 * Math.PI);
    expect(applyDrag(0.5, 10, 0)).toBeCloseTo(0.5);
  });
});
