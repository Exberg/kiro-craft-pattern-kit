import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { replay, toInt } from '../src/index.js';
import type { Design, Operation, OperationLog, Pt, SheetBox } from '../src/index.js';

const sheetArb = fc.record({
  w: fc.integer({ min: 20, max: 100 }),
  h: fc.integer({ min: 20, max: 100 }),
});

const ptArb = (sheet: SheetBox): fc.Arbitrary<Pt> =>
  fc.record({
    x: fc.double({ min: -10, max: sheet.w + 10, noNaN: true, noDefaultInfinity: true }),
    y: fc.double({ min: -10, max: sheet.h + 10, noNaN: true, noDefaultInfinity: true }),
  });

const gougeArb = (sheet: SheetBox): fc.Arbitrary<Operation> =>
  fc
    .tuple(ptArb(sheet), fc.double({ min: 1, max: 30, noNaN: true }), fc.double({ min: 1, max: 30, noNaN: true }))
    .map(([p, w, h]) => ({
      type: 'gouge' as const,
      lasso: [
        { x: p.x, y: p.y },
        { x: p.x + w, y: p.y },
        { x: p.x + w, y: p.y + h },
        { x: p.x, y: p.y + h },
      ],
    }));

const bladeArb = (sheet: SheetBox): fc.Arbitrary<Operation> =>
  fc
    .tuple(fc.array(ptArb(sheet), { minLength: 2, maxLength: 4 }), fc.double({ min: 0.2, max: 3, noNaN: true }))
    .map(([path, hw]) => ({ type: 'blade' as const, path, halfWidths: path.map(() => hw) }));

// Fold lines run between two points at least 5 mm apart.
const foldArb = (sheet: SheetBox): fc.Arbitrary<Operation> =>
  fc
    .tuple(ptArb(sheet), ptArb(sheet))
    .filter(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) >= 5)
    .map(([a, b]) => ({ type: 'fold' as const, line: { a, b } }));

const logArb: fc.Arbitrary<OperationLog> = sheetArb.chain((sheet) =>
  fc
    .array(
      fc.oneof(
        gougeArb(sheet),
        bladeArb(sheet),
        foldArb(sheet),
        fc.constant<Operation>({ type: 'unfold' }),
      ),
      { minLength: 0, maxLength: 8 },
    )
    .map((ops) => ({ schemaVersion: 1, sheet, presetName: 'paper', ops })),
);

const intVertices = (d: Design): number[][][][] =>
  d.map((p) => [p.outer, ...p.holes].map((ring) => ring.map((v) => [toInt(v.x), toInt(v.y)])));

describe('Replayer properties', () => {
  // Feature: paper-cut-kit, Property 4: Replay is deterministic
  // **Validates: Requirements 7.2, 24.3**
  it('Feature: paper-cut-kit, Property 4: replaying the same log twice yields identical Integer_Coordinates', () => {
    fc.assert(
      fc.property(logArb, (log) => {
        const first = replay(log);
        const second = replay(log);
        expect(intVertices(second.design)).toEqual(intVertices(first.design));
      }),
      { numRuns: 100 },
    );
  });
});
