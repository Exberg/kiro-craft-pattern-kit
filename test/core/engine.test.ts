import { describe, expect, it } from 'vitest';
import { engine, tryEngine, type Design, type Ring } from '../../src/core/index.js';

const sq = (x: number, y: number, s: number): Ring => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];

describe('clipper engine', () => {
  it('square minus centered square yields one polygon with one hole', () => {
    const subject: Design = [{ outer: sq(0, 0, 100), holes: [] }];
    const clip: Design = [{ outer: sq(25, 25, 50), holes: [] }];
    const r = engine.difference(subject, clip);
    expect(r).toHaveLength(1);
    expect(r[0]!.holes).toHaveLength(1);
  });

  it('tree nests a solid inside a hole', () => {
    const d: Design = [
      { outer: sq(0, 0, 100), holes: [sq(20, 20, 60)] },
      { outer: sq(40, 40, 20), holes: [] },
    ];
    const roots = engine.tree(d);
    expect(roots).toHaveLength(1);
    expect(roots[0]!.isHole).toBe(false);
    const hole = roots[0]!.children[0]!;
    expect(hole.isHole).toBe(true);
    expect(hole.children).toHaveLength(1);
    expect(hole.children[0]!.isHole).toBe(false);
  });

  it('union, intersect and offsets behave', () => {
    const a: Design = [{ outer: sq(0, 0, 10), holes: [] }];
    const b: Design = [{ outer: sq(5, 5, 10), holes: [] }];
    expect(engine.union(a, b)).toHaveLength(1);
    expect(engine.intersect(a, b)).toHaveLength(1);
    const grown = engine.offsetClosed(a[0]!, 1);
    const xs = grown[0]!.outer.map((p) => p.x);
    expect(Math.min(...xs)).toBeCloseTo(-1, 2);
    const stroke = engine.offsetOpen(
      [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 5 }],
      [1, 2, 1],
    );
    expect(stroke).toHaveLength(1);
    expect(stroke[0]!.holes).toHaveLength(0);
  });

  it('overflow returns an error result', () => {
    const huge: Design = [{ outer: sq(0, 0, 1e13), holes: [] }];
    const r = tryEngine(() => engine.union(huge, huge));
    expect(r.ok).toBe(false);
    const ok = tryEngine(() => engine.union([], []));
    expect(ok.ok).toBe(true);
  });
});
