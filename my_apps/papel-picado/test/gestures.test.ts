import { describe, expect, it } from 'vitest';
import { twistDelta, wheelRotationDelta, wrapAngle } from '../src/gestures';

describe('gestures', () => {
  it('twistDelta measures the rotation of the finger pair', () => {
    const d = twistDelta({ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 });
    expect(d).toBeCloseTo(Math.PI / 2, 9);
  });

  it('twistDelta is zero for pure translation or pinch', () => {
    expect(twistDelta({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 5, y: 5 }, { x: 12, y: 5 })).toBeCloseTo(0, 9);
  });

  it('wrapAngle keeps deltas across the ±π seam small', () => {
    expect(wrapAngle(2 * Math.PI - 0.1)).toBeCloseTo(-0.1, 9);
    expect(wrapAngle(-2 * Math.PI + 0.1)).toBeCloseTo(0.1, 9);
  });

  it('wheel rotates only with Shift, sign follows scroll direction', () => {
    expect(wheelRotationDelta(100, false)).toBe(0);
    expect(wheelRotationDelta(100, true)).toBeLessThan(0);
    expect(wheelRotationDelta(-100, true)).toBeGreaterThan(0);
  });
});
