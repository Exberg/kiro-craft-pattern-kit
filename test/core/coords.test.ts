import { describe, expect, it } from 'vitest';
import { SCALE, toInt, toMm } from '../../src/core/index.js';

describe('Integer_Coordinates', () => {
  it('uses a 1000 units/mm scale', () => {
    expect(SCALE).toBe(1000);
    expect(toInt(1)).toBe(1000);
    expect(toMm(1000)).toBe(1);
  });

  it('rounds at ±0.0005 mm boundaries', () => {
    expect(toInt(0.0004)).toBe(0);
    expect(toInt(0.0006)).toBe(1);
    expect(toInt(-0.0004)).toBe(-0);
    expect(toInt(-0.0006)).toBe(-1);
    expect(toInt(0.0015)).toBe(2);
    expect(toInt(1.0004)).toBe(1000);
    expect(toInt(1.0006)).toBe(1001);
  });

  it('round-trips within 1 unit at sheet extremes', () => {
    for (const mm of [0, 0.0005, -0.0005, 297, 420, 1000, -1000, 999.9996]) {
      const back = toInt(toMm(toInt(mm)));
      expect(Math.abs(back - toInt(mm))).toBeLessThanOrEqual(1);
      expect(Math.abs(toMm(toInt(mm)) - mm)).toBeLessThanOrEqual(1 / SCALE);
    }
    expect(toInt(1000)).toBe(1_000_000);
    expect(Number.isSafeInteger(toInt(1000))).toBe(true);
  });
});
