import fc from 'fast-check';
import { describe, it } from 'vitest';
import {
  append,
  applyMat,
  clipperEngine as engine,
  createLog,
  designArea,
  foldLinesFor,
  foldedRegion,
  foldedView,
  reflectAcross,
  removedRegion,
  replay,
  type Design,
  type FoldKind,
  type Operation,
  type Pt,
  type SheetBox,
} from '../../src/core/index.js';

const sheet: SheetBox = { w: 200, h: 200 };
const kinds: FoldKind[] = ['half', 'quarter', 'eighth'];
const opts = { numRuns: 100 };

function cutLog(kind: FoldKind, op: Operation) {
  const lines = foldLinesFor(kind, sheet);
  if (!lines.ok) throw new Error(lines.error);
  let log = createLog(sheet, 'paper');
  for (const line of lines.value) log = append(log, { type: 'fold', line });
  return replay(append(log, op));
}

/** A random convex polygon (triangle) inside the folded region of `kind`. */
function triInRegion(kind: FoldKind): fc.Arbitrary<Pt[]> {
  const verts = foldedRegion(kind, sheet).outer;
  const point = fc
    .array(fc.double({ min: 0.01, max: 1, noNaN: true }), { minLength: verts.length, maxLength: verts.length })
    .map((w) => {
      const t = w.reduce((a, b) => a + b, 0);
      return {
        x: verts.reduce((a, v, i) => a + (v.x * w[i]!) / t, 0),
        y: verts.reduce((a, v, i) => a + (v.y * w[i]!) / t, 0),
      };
    });
  return fc.tuple(point, point, point).filter(([a, b, c]) => {
    const ar = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
    return ar > 50;
  }).map(([a, b, c]) => [a, b, c]);
}

const reflect = (d: Design, line: { a: Pt; b: Pt }): Design => {
  const m = reflectAcross(line);
  return d.map((p) => ({
    outer: p.outer.map((q) => applyMat(m, q)).reverse(),
    holes: p.holes.map((h) => h.map((q) => applyMat(m, q)).reverse()),
  }));
};

describe('fold-kinds properties', () => {
  it.each(kinds)('Feature: paper-ghost-shop, Property 5: Fold symmetry (%s)', (kind) => {
    const lines = foldLinesFor(kind, sheet);
    if (!lines.ok) throw new Error(lines.error);
    fc.assert(
      fc.property(triInRegion(kind), (lasso) => {
        const r = cutLog(kind, { type: 'gouge', lasso });
        const removed = removedRegion(r.design, sheet);
        const total = designArea(removed);
        for (const line of lines.value) {
          const mirrored = reflect(removed, line);
          const diff =
            designArea(engine.difference(removed, mirrored)) + designArea(engine.difference(mirrored, removed));
          if (diff > total * 0.001) return false;
        }
        return total > 0;
      }),
      opts,
    );
  });

  it.each(kinds)('Feature: paper-ghost-shop, Property 6: Folded view (%s)', (kind) => {
    const pt = fc.record({ x: fc.double({ min: 0, max: 200, noNaN: true }), y: fc.double({ min: 0, max: 200, noNaN: true }) });
    fc.assert(
      fc.property(fc.tuple(pt, pt, pt), (lasso) => {
        const r = cutLog(kind, { type: 'gouge', lasso });
        const view = foldedView(r.foldState, r.design);
        return designArea(engine.difference(view, [foldedRegion(kind, sheet)])) < 1e-6;
      }),
      opts,
    );
  });
});
