import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CANDLE_COUNT, candleLevels, isOut, tick, type CandleClock } from '../src/game/candles';

const clock = (totalMs: number, elapsedMs = 0, running = true): CandleClock => ({
  totalMs,
  elapsedMs,
  running,
});

describe('candle clock', () => {
  it('has five candles', () => {
    expect(CANDLE_COUNT).toBe(5);
  });

  it('at half the total time candles 1 and 2 are out, 3 is half, 4 and 5 are full', () => {
    const levels = candleLevels(clock(100_000, 50_000));
    expect(levels[0]).toBe(0);
    expect(levels[1]).toBe(0);
    expect(levels[2]).toBeCloseTo(0.5, 10);
    expect(levels[3]).toBe(1);
    expect(levels[4]).toBe(1);
  });

  it('starts full and ends empty', () => {
    expect(candleLevels(clock(1000, 0))).toEqual([1, 1, 1, 1, 1]);
    expect(candleLevels(clock(1000, 1000))).toEqual([0, 0, 0, 0, 0]);
  });

  it('ignores negative and zero steps', () => {
    const c = clock(1000, 100);
    expect(tick(c, -50).elapsedMs).toBe(100);
    expect(tick(c, 0).elapsedMs).toBe(100);
  });

  it('caps one step at 250 ms', () => {
    expect(tick(clock(100_000, 0), 5000).elapsedMs).toBe(250);
  });

  it('does nothing while not running', () => {
    expect(tick(clock(1000, 100, false), 100).elapsedMs).toBe(100);
  });

  it('never exceeds the total and reports out', () => {
    const c = tick(clock(1000, 900), 200);
    expect(c.elapsedMs).toBe(1000);
    expect(isOut(c)).toBe(true);
    expect(isOut(clock(1000, 999))).toBe(false);
  });
});

describe('candle clock properties', () => {
  // Feature: paper-ghost-shop, Property 8: candle levels are non-increasing and sum to the remaining time
  // **Validates: Requirements 8.1, 8.2, 8.6**
  it('Feature: paper-ghost-shop, Property 8', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 600_000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (totalMs, frac) => {
          const c = clock(totalMs, frac * totalMs);
          const levels = candleLevels(c);
          for (let i = 1; i < levels.length; i++) {
            expect(levels[i]!).toBeGreaterThanOrEqual(levels[i - 1]!);
          }
          for (const l of levels) {
            expect(l).toBeGreaterThanOrEqual(0);
            expect(l).toBeLessThanOrEqual(1);
          }
          const sum = levels.reduce((a, b) => a + b, 0);
          const expected = Math.min(5, Math.max(0, 5 * (1 - c.elapsedMs / c.totalMs)));
          expect(sum).toBeCloseTo(expected, 6);
        },
      ),
      { numRuns: 200 },
    );
  });
});
