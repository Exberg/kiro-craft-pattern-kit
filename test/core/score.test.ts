import { describe, expect, it } from 'vitest';
import { designArea, matchScore, orderMatchScore, removedRegion, type Design } from '../../src/core/index.js';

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

describe('score', () => {
  it('identical squares score 1', () => {
    expect(matchScore(sq(0, 0, 10), sq(0, 0, 10))).toBeCloseTo(1, 9);
  });
  it('disjoint squares score 0', () => {
    expect(matchScore(sq(0, 0, 10), sq(50, 50, 10))).toBe(0);
  });
  it('half-overlapping equal squares score 1/3', () => {
    expect(matchScore(sq(0, 0, 10), sq(5, 0, 10))).toBeCloseTo(1 / 3, 9);
  });
  it('two empty regions score 0', () => {
    expect(matchScore([], [])).toBe(0);
  });
  it('credits nearby cuts and keeps exact and unrelated cuts distinct', () => {
    const target = sq(10, 10, 10);
    expect(orderMatchScore(sq(22, 10, 10), target, 9)).toBeGreaterThan(0.45);
    expect(orderMatchScore(target, target, 9)).toBe(1);
    expect(orderMatchScore(sq(40, 40, 10), target, 9)).toBe(0);
    expect(orderMatchScore([], target, 9)).toBe(0);
    expect(orderMatchScore(sq(0, 0, 100), target, 9)).toBeLessThan(0.45);
  });
  it('designArea subtracts holes', () => {
    const d = sq(0, 0, 10);
    d[0]!.holes.push(sq(2, 2, 4)[0]!.outer);
    expect(designArea(d)).toBeCloseTo(84, 9);
  });
  it('removedRegion is sheet minus design', () => {
    const r = removedRegion(sq(0, 0, 10), { w: 20, h: 20 });
    expect(designArea(r)).toBeCloseTo(300, 9);
  });
});
