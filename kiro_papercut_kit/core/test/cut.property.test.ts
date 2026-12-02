import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { applyGouge, applyBlade, clipperEngine as engine } from '../src/index.js';
import type { Design, Polygon, Pt, SheetBox } from '../src/index.js';

const MARGIN = 30;

function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

function area(d: Design): number {
  let a = 0;
  for (const p of d) {
    a += ringArea(p.outer);
    for (const h of p.holes) a -= ringArea(h);
  }
  return a;
}

function rect(x0: number, y0: number, x1: number, y1: number): Polygon {
  return {
    outer: [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ],
    holes: [],
  };
}

/** Material outside the sheet that must survive: `before` minus the sheet rectangle. */
function outsideSheet(d: Design, sheet: SheetBox): Design {
  return engine.difference(d, [rect(0, 0, sheet.w, sheet.h)]);
}

const sheetArb = fc.record({
  w: fc.integer({ min: 20, max: 100 }),
  h: fc.integer({ min: 20, max: 100 }),
});

const ptArb = (sheet: SheetBox): fc.Arbitrary<Pt> =>
  fc.record({
    x: fc.double({ min: -60, max: sheet.w + 60, noNaN: true, noDefaultInfinity: true }),
    y: fc.double({ min: -60, max: sheet.h + 60, noNaN: true, noDefaultInfinity: true }),
  });

const gougeCase = sheetArb.chain((sheet) =>
  fc.record({
    sheet: fc.constant(sheet),
    lasso: fc
      .tuple(ptArb(sheet), fc.double({ min: 1, max: 80, noNaN: true }), fc.double({ min: 1, max: 80, noNaN: true }))
      .map(([p, w, h]) => rect(p.x, p.y, p.x + w, p.y + h)),
  }),
);

const bladeCase = sheetArb.chain((sheet) =>
  fc.record({
    sheet: fc.constant(sheet),
    path: fc.array(ptArb(sheet), { minLength: 2, maxLength: 4 }),
    halfWidth: fc.double({ min: 0.2, max: 5, noNaN: true }),
  }),
);

/** Design that extends past the sheet on every side, so out-of-sheet material exists to be protected. */
const oversized = (sheet: SheetBox): Design => [rect(-MARGIN, -MARGIN, sheet.w + MARGIN, sheet.h + MARGIN)];

describe('Cutter properties', () => {
  // Feature: paper-cut-kit, Property 3: Cuts never remove material outside the sheet
  // **Validates: Requirements 6.4**
  it('Feature: paper-cut-kit, Property 3: gouge never removes material outside the sheet', () => {
    fc.assert(
      fc.property(gougeCase, ({ sheet, lasso }) => {
        const before = oversized(sheet);
        const after = applyGouge(before, lasso, sheet);
        const protectedRegion = outsideSheet(before, sheet);
        // Everything outside the sheet before the cut is still present afterwards.
        expect(area(engine.difference(protectedRegion, after))).toBeLessThan(1e-3);
        // The cut only removes material.
        expect(area(engine.difference(after, before))).toBeLessThan(1e-3);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: paper-cut-kit, Property 3: Cuts never remove material outside the sheet
  // **Validates: Requirements 6.4**
  it('Feature: paper-cut-kit, Property 3: blade never removes material outside the sheet', () => {
    fc.assert(
      fc.property(bladeCase, ({ sheet, path, halfWidth }) => {
        const before = oversized(sheet);
        const after = applyBlade(
          before,
          path,
          path.map(() => halfWidth),
          sheet,
        );
        const protectedRegion = outsideSheet(before, sheet);
        expect(area(engine.difference(protectedRegion, after))).toBeLessThan(1e-3);
        expect(area(engine.difference(after, before))).toBeLessThan(1e-3);
      }),
      { numRuns: 100 },
    );
  });
});
