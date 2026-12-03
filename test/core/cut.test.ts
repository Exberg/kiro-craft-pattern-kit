import { describe, expect, it } from 'vitest';
import { applyBlade, applyGouge, type Design, type Polygon, type Ring } from '../../src/core/index.js';

const sheet = { w: 100, h: 100 };
const sq = (x: number, y: number, s: number): Ring => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];
const full: Design = [{ outer: sq(0, 0, 100), holes: [] }];

const area = (r: Ring): number => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!;
    const q = r[(i + 1) % r.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};
const total = (d: Design): number =>
  d.reduce((s, p) => s + area(p.outer) - p.holes.reduce((t, h) => t + area(h), 0), 0);

describe('applyGouge', () => {
  it('cuts a hole', () => {
    const lasso: Polygon = { outer: sq(40, 40, 20), holes: [] };
    const r = applyGouge(full, lasso, sheet);
    expect(r).toHaveLength(1);
    expect(r[0]!.holes).toHaveLength(1);
    expect(total(r)).toBeCloseTo(10000 - 400, 1);
  });

  it('removes only the part inside the sheet when partly outside', () => {
    const lasso: Polygon = { outer: sq(90, 90, 30), holes: [] };
    const r = applyGouge(full, lasso, sheet);
    expect(total(r)).toBeCloseTo(10000 - 100, 1);
    for (const p of r) for (const v of p.outer) {
      expect(v.x).toBeGreaterThanOrEqual(0);
      expect(v.x).toBeLessThanOrEqual(100);
    }
  });

  it('returns the input unchanged for a cut fully outside the sheet', () => {
    const lasso: Polygon = { outer: sq(200, 200, 10), holes: [] };
    expect(applyGouge(full, lasso, sheet)).toBe(full);
  });

  it('returns the input unchanged for a zero-area lasso', () => {
    const lasso: Polygon = {
      outer: [{ x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 30 }],
      holes: [],
    };
    expect(applyGouge(full, lasso, sheet)).toBe(full);
  });
});

describe('applyBlade', () => {
  it('cuts a slot with round caps', () => {
    const r = applyBlade(full, [{ x: 30, y: 50 }, { x: 70, y: 50 }], [2, 2], sheet);
    expect(r[0]!.holes).toHaveLength(1);
    // rectangle 40x4 plus two half-discs of radius 2
    const expected = 40 * 4 + Math.PI * 4;
    expect(10000 - total(r)).toBeGreaterThan(expected - 0.5);
    expect(10000 - total(r)).toBeLessThan(expected + 0.1);
  });

  it('varies width along the path', () => {
    const r = applyBlade(full, [{ x: 20, y: 50 }, { x: 80, y: 50 }], [1, 5], sheet);
    const hole = r[0]!.holes[0]!;
    const ys = (lo: number, hi: number) =>
      hole.filter((p) => p.x >= lo && p.x <= hi).map((p) => Math.abs(p.y - 50));
    const narrow = Math.max(...ys(20, 35));
    const wide = Math.max(...ys(65, 80));
    expect(wide).toBeGreaterThan(narrow);
  });

  it('clips a blade that runs off the sheet', () => {
    const r = applyBlade(full, [{ x: 50, y: 50 }, { x: 150, y: 50 }], [2, 2], sheet);
    expect(total(r)).toBeLessThan(10000);
    for (const p of r) for (const v of p.outer) expect(v.x).toBeLessThanOrEqual(100);
  });

  it('returns the input unchanged for a zero-width or empty blade', () => {
    expect(applyBlade(full, [{ x: 10, y: 10 }, { x: 50, y: 10 }], [0, 0], sheet)).toBe(full);
    expect(applyBlade(full, [], [], sheet)).toBe(full);
  });

  it('returns the input unchanged for a blade fully outside the sheet', () => {
    expect(applyBlade(full, [{ x: 200, y: 10 }, { x: 250, y: 10 }], [2, 2], sheet)).toBe(full);
  });
});
