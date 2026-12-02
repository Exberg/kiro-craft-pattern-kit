import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { clipperEngine as engine, parseCuttingSvg, toCuttingSvg } from '../src/index.js';
import type { Design, Polygon, Pt, SheetBox } from '../src/index.js';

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
  d.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((h, r) => h + ringArea(r), 0), 0);

const sheetRect = (s: SheetBox): Polygon => ({
  outer: [
    { x: 0, y: 0 },
    { x: s.w, y: 0 },
    { x: s.w, y: s.h },
    { x: 0, y: s.h },
  ],
  holes: [],
});

const sheetArb = fc.record({
  w: fc.integer({ min: 30, max: 120 }),
  h: fc.integer({ min: 30, max: 120 }),
});

/** A Design: the sheet minus several random rectangular and triangular cuts (0.1 mm grid). */
const designArb = sheetArb.chain((sheet) => {
  const coord = (max: number): fc.Arbitrary<number> =>
    fc.integer({ min: 0, max: max * 10 }).map((v) => v / 10);
  const cut: fc.Arbitrary<Polygon> = fc
    .record({
      x: coord(sheet.w),
      y: coord(sheet.h),
      w: fc.integer({ min: 5, max: 400 }).map((v) => v / 10),
      h: fc.integer({ min: 5, max: 400 }).map((v) => v / 10),
      tri: fc.boolean(),
    })
    .map(({ x, y, w, h, tri }) => {
      const x1 = Math.min(x + w, sheet.w);
      const y1 = Math.min(y + h, sheet.h);
      const outer: Pt[] = tri
        ? [
            { x, y },
            { x: x1, y },
            { x, y: y1 },
          ]
        : [
            { x, y },
            { x: x1, y },
            { x: x1, y: y1 },
            { x, y: y1 },
          ];
      return { outer, holes: [] };
    });
  return fc.array(cut, { minLength: 0, maxLength: 6 }).map((cuts) => {
    const design = engine.difference([sheetRect(sheet)], cuts);
    return { sheet, design };
  });
});

describe('Feature: paper-cut-kit, Property 12: Cutting SVG export round-trips', () => {
  it('toCuttingSvg then parseCuttingSvg stays within 0.05 mm of the original', () => {
    // **Validates: Requirements 12.5**
    fc.assert(
      fc.property(designArb, ({ sheet, design }) => {
        const parsed = parseCuttingSvg(toCuttingSvg(design, sheet).svg);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.value.sheet).toEqual(sheet);
        const back = parsed.value.design;
        // Symmetric difference area bounds the boundary deviation: a boundary shifted by
        // d over perimeter L adds d*L of area, so require area <= 0.05 * perimeter.
        const sym = area(engine.difference(design, back)) + area(engine.difference(back, design));
        const perimeter = design.reduce(
          (s, p) =>
            s +
            [p.outer, ...p.holes].reduce((t, r) => {
              let l = 0;
              for (let i = 0; i < r.length; i++) {
                const a = r[i]!;
                const b = r[(i + 1) % r.length]!;
                l += Math.hypot(a.x - b.x, a.y - b.y);
              }
              return t + l;
            }, 0),
          0,
        );
        expect(sym).toBeLessThanOrEqual(0.05 * perimeter + 1e-6);
      }),
      { numRuns: 100 },
    );
  });
});
