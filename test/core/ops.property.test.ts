import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { SCHEMA_VERSION, parse, serialize, replay } from '../../src/core/index.js';
import type { Operation, OperationLog, Pt } from '../../src/core/index.js';

// `+ 0` normalizes -0 to 0, which JSON cannot represent.
const num = (min: number, max: number): fc.Arbitrary<number> =>
  fc.double({ min, max, noNaN: true, noDefaultInfinity: true }).map((v) => v + 0);

const ptArb: fc.Arbitrary<Pt> = fc.record({ x: num(-20, 120), y: num(-20, 120) });

const opArb: fc.Arbitrary<Operation> = fc.oneof(
  fc.record({
    type: fc.constant('gouge' as const),
    lasso: fc.array(ptArb, { minLength: 3, maxLength: 6 }),
  }),
  fc
    .array(fc.record({ p: ptArb, w: num(0.1, 4) }), { minLength: 2, maxLength: 5 })
    .map((s) => ({
      type: 'blade' as const,
      path: s.map((e) => e.p),
      halfWidths: s.map((e) => e.w),
    })),
  fc
    .record({ a: ptArb, dx: num(1, 50), dy: num(-50, 50) })
    .map(({ a, dx, dy }) => ({
      type: 'fold' as const,
      line: { a, b: { x: a.x + dx, y: a.y + dy } },
    })),
  fc.constant({ type: 'unfold' as const }),
  fc
    .array(fc.record({ p: ptArb, w: num(0.5, 6) }), { minLength: 2, maxLength: 5 })
    .map((s) => ({
      type: 'etch' as const,
      path: s.map((e) => e.p),
      halfWidths: s.map((e) => e.w),
    })),
);

const logArb: fc.Arbitrary<OperationLog> = fc.record({
  schemaVersion: fc.constant(SCHEMA_VERSION),
  sheet: fc.record({ w: fc.integer({ min: 20, max: 120 }), h: fc.integer({ min: 20, max: 120 }) }),
  presetName: fc.constantFrom('paper', 'cardstock', 'pumpkin'),
  ops: fc.array(opArb, { maxLength: 5 }),
});

describe('Operation_Log JSON properties', () => {
  it('Feature: paper-cut-kit, Property 5: parse(serialize(log)) equals log and replays to an identical Design', () => {
    fc.assert(
      fc.property(logArb, (log) => {
        const parsed = parse(serialize(log));
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.value).toEqual(log);
        expect(replay(parsed.value)).toEqual(replay(log));
      }),
      { numRuns: 100 },
    );
  });
});
