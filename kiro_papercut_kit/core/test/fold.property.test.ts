import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  applyFold,
  clipperEngine as engine,
  initialFoldState,
  invert,
  replay,
  SCALE,
} from '../src/index.js';
import type { Design, FoldLine, Pt, SheetBox } from '../src/index.js';
import type { Operation } from '../src/index.js';

const sheet: SheetBox = { w: 100, h: 100 };

function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}
const area = (d: Design): number =>
  d.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((t, h) => t + ringArea(h), 0), 0);
const perimeter = (d: Design): number =>
  d.reduce(
    (s, p) =>
      s +
      [p.outer, ...p.holes].reduce(
        (t, r) => t + r.reduce((u, v, i) => u + Math.hypot(v.x - r[(i + 1) % r.length]!.x, v.y - r[(i + 1) % r.length]!.y), 0),
        0,
      ),
    0,
  );
const sheetDesign: Design = [
  {
    outer: [
      { x: 0, y: 0 },
      { x: sheet.w, y: 0 },
      { x: sheet.w, y: sheet.h },
      { x: 0, y: sheet.h },
    ],
    holes: [],
  },
];
const symDiffArea = (a: Design, b: Design): number =>
  area(engine.difference(a, b)) + area(engine.difference(b, a));

/** Fold line through a point inside the sheet at an arbitrary angle. */
const foldLineArb: fc.Arbitrary<FoldLine> = fc
  .record({
    x: fc.double({ min: 20, max: 80, noNaN: true }),
    y: fc.double({ min: 20, max: 80, noNaN: true }),
    t: fc.double({ min: 0, max: Math.PI, noNaN: true, maxExcluded: true }),
  })
  .map(({ x, y, t }) => ({
    a: { x, y },
    b: { x: x + Math.cos(t) * 100, y: y + Math.sin(t) * 100 },
  }));

/** Star-shaped (hence simple) polygon in the folded view, 3–6 vertices. */
const cutArb: fc.Arbitrary<Design> = fc
  .record({
    cx: fc.double({ min: 10, max: 90, noNaN: true }),
    cy: fc.double({ min: 10, max: 90, noNaN: true }),
    radii: fc.array(fc.double({ min: 3, max: 25, noNaN: true }), { minLength: 3, maxLength: 6 }),
    phase: fc.double({ min: 0, max: Math.PI, noNaN: true }),
  })
  .map(({ cx, cy, radii, phase }) => [
    {
      outer: radii.map((r, i) => {
        const ang = phase + (2 * Math.PI * i) / radii.length;
        return { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) };
      }),
      holes: [],
    },
  ]);

describe('fold symmetry properties', () => {
  // Feature: paper-cut-kit, Property 13: Unfolding reproduces the per-layer cut union
  it('Feature: paper-cut-kit, Property 13: unfolded cut set equals the union of per-layer inverse-mapped cuts', () => {
    // **Validates: Requirements 8.6, 24.4**
    fc.assert(
      fc.property(fc.array(foldLineArb, { minLength: 1, maxLength: 4 }), cutArb, (lines, cut) => {
        const ops: Operation[] = lines.map((line) => ({ type: 'fold', line }));
        const lasso = cut[0]!.outer;
        ops.push({ type: 'gouge', lasso });
        const { design } = replay({ schemaVersion: 1, sheet, presetName: 'test', ops });
        const cutSet = engine.difference(sheetDesign, design);

        // Independent oracle: per-layer clip, then inverse transform of the clipped vertices.
        let state = initialFoldState(sheet);
        for (const line of lines) state = applyFold(state, line);
        let oracle: Design = [];
        for (const layer of state.layers) {
          const clipped = engine.intersect(cut, [layer.coverage]);
          const inv = invert(layer.transform);
          const mapped = clipped.map((p) => {
            const m = (v: Pt): Pt => ({
              x: inv[0] * v.x + inv[1] * v.y + inv[2],
              y: inv[3] * v.x + inv[4] * v.y + inv[5],
            });
            return { outer: p.outer.map(m), holes: p.holes.map((h) => h.map(m)) };
          });
          oracle = engine.union(oracle, mapped);
        }
        oracle = engine.intersect(oracle, sheetDesign);

        // Tolerance: one Integer_Coordinates unit of boundary drift per layer along the perimeter.
        const tol = (perimeter(oracle) + perimeter(cutSet) + 1) * (2 / SCALE) * (state.layers.length + 1) + 1e-3;
        expect(symDiffArea(cutSet, oracle)).toBeLessThanOrEqual(tol);
      }),
      { numRuns: 100 },
    );
  });
});
