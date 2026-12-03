import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOB_AMPLITUDE, bobOffset, stepDrifters, type Drifter } from '../src/ghost/drift';

const bounds = { w: 640, h: 360 };

function inside(d: Drifter, b: { w: number; h: number }, tMs: number): boolean {
  const y = d.y + bobOffset(d, tMs);
  return d.x >= 0 && d.x + d.size <= b.w && y >= 0 && y + d.size <= b.h;
}

describe('drift', () => {
  it('bobOffset stays within ±8 px', () => {
    const d: Drifter = { x: 0, y: 0, vx: 0, vy: 0, phase: 1.3, size: 64 };
    for (let t = 0; t < 10000; t += 37) expect(Math.abs(bobOffset(d, t))).toBeLessThanOrEqual(BOB_AMPLITUDE);
  });

  it('one drifter stays inside the bounds, including bob, over 1,000 steps', () => {
    let ds: Drifter[] = [{ x: 100, y: 100, vx: 30, vy: -25, phase: 0.5, size: 64 }];
    for (let i = 0; i < 1000; i++) {
      ds = stepDrifters(ds, 16, bounds);
      expect(inside(ds[0]!, bounds, i * 16)).toBe(true);
    }
  });

  it('reverses velocity at a wall and keeps speed', () => {
    const d = stepDrifters([{ x: 570, y: 100, vx: 40, vy: 0, phase: 0, size: 64 }], 1000, bounds)[0]!;
    expect(d.vx).toBe(-40);
    expect(d.x).toBeLessThanOrEqual(bounds.w - 64);
  });

  it('does not mutate its input', () => {
    const d: Drifter = { x: 10, y: 20, vx: 30, vy: 30, phase: 0, size: 64 };
    stepDrifters([d], 100, bounds);
    expect(d.x).toBe(10);
  });
});

// Feature: paper-ghost-shop, Property 10
describe('Property 10: Drift bounds', () => {
  // **Validates: Requirements 13.3**
  const drifterArb = (b: { w: number; h: number }) =>
    fc
      .record({
        size: fc.integer({ min: 16, max: 96 }),
        fx: fc.double({ min: 0, max: 1, noNaN: true }),
        fy: fc.double({ min: 0, max: 1, noNaN: true }),
        speed: fc.double({ min: 20, max: 40, noNaN: true }),
        angle: fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
        phase: fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
      })
      .map(
        ({ size, fx, fy, speed, angle, phase }): Drifter => ({
          size,
          x: fx * (b.w - size),
          y: BOB_AMPLITUDE + fy * (b.h - size - 2 * BOB_AMPLITUDE),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          phase,
        }),
      );

  it('every drifter, including bob, stays inside after any step sequence', () => {
    fc.assert(
      fc.property(
        fc.record({ w: fc.integer({ min: 200, max: 1200 }), h: fc.integer({ min: 200, max: 800 }) }).chain((b) =>
          fc.tuple(
            fc.constant(b),
            fc.array(drifterArb(b), { minLength: 1, maxLength: 8 }),
            fc.array(fc.integer({ min: 0, max: 5000 }), { maxLength: 40 }),
          ),
        ),
        ([b, start, dts]) => {
          let ds = start;
          let t = 0;
          for (const dt of dts) {
            ds = stepDrifters(ds, dt, b);
            t += dt;
            for (const d of ds) if (!inside(d, b, t)) return false;
          }
          return true;
        },
      ),
      { numRuns: 200 },
    );
  });
});
