import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { detectIslands } from '../src/index.js';
import type { Design, Polygon, Pt } from '../src/index.js';

const CELL = 25;

const rectRing = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/** Net material area: outer minus holes. */
const netArea = (p: Polygon): number => ringArea(p.outer) - p.holes.reduce((s, h) => s + ringArea(h), 0);

interface Spec {
  w: number;
  h: number;
  ox: number;
  oy: number;
  hole: boolean;
  nested: boolean;
}

const specArb: fc.Arbitrary<Spec> = fc
  .record({
    w: fc.integer({ min: 4, max: 20 }),
    h: fc.integer({ min: 4, max: 20 }),
    ox: fc.integer({ min: 0, max: 4 }),
    oy: fc.integer({ min: 0, max: 4 }),
    hole: fc.boolean(),
    nested: fc.boolean(),
  })
  .map((s) => ({ ...s, ox: Math.min(s.ox, 20 - s.w + 4), oy: Math.min(s.oy, 20 - s.h + 4) }));

/**
 * Each spec occupies its own grid cell, so solids are disjoint. A solid at least 8 wide and tall
 * may have a hole inset by 2, and the hole may contain a floating solid inset by 3.
 */
function build(specs: Spec[]): { design: Design; expected: number[] } {
  const design: Design = [];
  const expected: number[] = [];
  specs.forEach((s, i) => {
    const x = (i % 4) * CELL + s.ox;
    const y = Math.floor(i / 4) * CELL + s.oy;
    const canHole = s.w >= 8 && s.h >= 8;
    const holes = s.hole && canHole ? [rectRing(x + 2, y + 2, s.w - 4, s.h - 4)] : [];
    const poly: Polygon = { outer: rectRing(x, y, s.w, s.h), holes };
    design.push(poly);
    expected.push(netArea(poly));
    if (holes.length > 0 && s.nested) {
      const inner: Polygon = { outer: rectRing(x + 3, y + 3, s.w - 6, s.h - 6), holes: [] };
      design.push(inner);
      expected.push(netArea(inner));
    }
  });
  return { design, expected };
}

describe('Island_Detector properties', () => {
  // Feature: paper-cut-kit, Property 6: Main piece is the largest solid
  // **Validates: Requirements 9.1, 9.2**
  it('Feature: paper-cut-kit, Property 6: main piece is the largest solid', () => {
    fc.assert(
      fc.property(fc.array(specArb, { minLength: 1, maxLength: 8 }), (specs) => {
        const { design, expected } = build(specs);
        const { main, islands } = detectIslands(design);

        // Main has the greatest net area; every other solid is an island.
        const maxArea = Math.max(...expected);
        expect(netArea(main)).toBeCloseTo(maxArea, 6);
        for (const isl of islands) expect(netArea(isl)).toBeLessThanOrEqual(netArea(main) + 1e-6);

        // Every solid is returned exactly once: main plus islands match the expected areas.
        expect(islands.length).toBe(expected.length - 1);
        const got = [main, ...islands].map(netArea).sort((a, b) => a - b);
        const want = [...expected].sort((a, b) => a - b);
        got.forEach((a, i) => expect(a).toBeCloseTo(want[i]!, 6));
      }),
      { numRuns: 100 },
    );
  });
});
