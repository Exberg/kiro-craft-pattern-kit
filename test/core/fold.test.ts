import { describe, expect, it } from 'vitest';
import {
  applyFold,
  applyMat,
  cutRegionThroughFold,
  initialFoldState,
  reflectAcross,
  unfold,
  type Design,
  type Ring,
} from '../../src/core/index.js';

const sheet = { w: 100, h: 100 };
const ringArea = (r: Ring): number => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};
const total = (d: Design): number =>
  d.reduce((s, p) => s + ringArea(p.outer) - p.holes.reduce((t, h) => t + ringArea(h), 0), 0);
const sq = (x: number, y: number, s: number): Design => [
  {
    outer: [
      { x, y },
      { x: x + s, y },
      { x: x + s, y: y + s },
      { x, y: y + s },
    ],
    holes: [],
  },
];

describe('fold', () => {
  it('reflectAcross mirrors points over a vertical line', () => {
    const m = reflectAcross({ a: { x: 50, y: 0 }, b: { x: 50, y: 100 } });
    const p = applyMat(m, { x: 20, y: 30 });
    expect(p.x).toBeCloseTo(80, 6);
    expect(p.y).toBeCloseTo(30, 6);
  });

  it('a vertical fold gives 2 layers', () => {
    const s = applyFold(initialFoldState(sheet), { a: { x: 50, y: 100 }, b: { x: 50, y: 0 } });
    expect(s.layers).toHaveLength(2);
    for (const l of s.layers) expect(total([l.coverage])).toBeCloseTo(5000, 0);
  });

  it('two perpendicular folds give 4 layers', () => {
    let s = applyFold(initialFoldState(sheet), { a: { x: 50, y: 100 }, b: { x: 50, y: 0 } });
    s = applyFold(s, { a: { x: 0, y: 50 }, b: { x: 100, y: 50 } });
    expect(s.layers).toHaveLength(4);
    for (const l of s.layers) expect(total([l.coverage])).toBeCloseTo(2500, 0);
  });

  it('works for a 30 degree fold line and footprints tile the sheet', () => {
    const t = Math.PI / 6;
    const a = { x: 50, y: 50 };
    const b = { x: 50 + Math.cos(t) * 100, y: 50 + Math.sin(t) * 100 };
    const s = applyFold(initialFoldState(sheet), { a, b });
    expect(s.layers.length).toBeGreaterThanOrEqual(2);
    // Cutting the whole view region maps back to the whole sheet.
    const all = cutRegionThroughFold(s, sq(-300, -300, 700));
    expect(total(all)).toBeCloseTo(10000, -1);
  });

  it('drops zero-area layers when the fold line is on the sheet edge', () => {
    const s = applyFold(initialFoldState(sheet), { a: { x: 0, y: 100 }, b: { x: 0, y: 0 } });
    expect(s.layers).toHaveLength(1);
    const s2 = applyFold(initialFoldState(sheet), { a: { x: 200, y: 0 }, b: { x: 200, y: 100 } });
    expect(s2.layers).toHaveLength(1);
    expect(total([s2.layers[0]!.coverage])).toBeCloseTo(10000, 0);
  });

  it('unfold restores the previous state (LIFO)', () => {
    const s0 = initialFoldState(sheet);
    const s1 = applyFold(s0, { a: { x: 50, y: 100 }, b: { x: 50, y: 0 } });
    const s2 = applyFold(s1, { a: { x: 0, y: 50 }, b: { x: 100, y: 50 } });
    expect(unfold(s2).layers).toEqual(s1.layers);
    expect(unfold(unfold(s2)).layers).toEqual(s0.layers);
    expect(unfold(s0)).toBe(s0);
  });

  it('cut through a vertical fold produces a mirrored pair in sheet space', () => {
    const s = applyFold(initialFoldState(sheet), { a: { x: 50, y: 100 }, b: { x: 50, y: 0 } });
    const r = cutRegionThroughFold(s, sq(60, 10, 10));
    expect(total(r)).toBeCloseTo(200, 1);
    const xs = r.flatMap((p) => p.outer.map((v) => v.x));
    expect(Math.min(...xs)).toBeCloseTo(30, 1);
    expect(Math.max(...xs)).toBeCloseTo(70, 1);
  });
});
