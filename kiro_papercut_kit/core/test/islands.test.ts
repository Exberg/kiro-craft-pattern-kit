import { describe, expect, it } from 'vitest';
import { detectIslands } from '../src/index.js';
import type { Pt, Polygon } from '../src/index.js';

const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

describe('detectIslands', () => {
  it('single piece gives no islands', () => {
    const r = detectIslands([{ outer: rect(0, 0, 10, 10), holes: [] }]);
    expect(r.islands).toHaveLength(0);
    expect(r.main.outer).toHaveLength(4);
  });

  it('ring with a floating center gives one island', () => {
    const ring: Polygon = { outer: rect(0, 0, 30, 30), holes: [rect(5, 5, 20, 20)] };
    const center: Polygon = { outer: rect(12, 12, 6, 6), holes: [] };
    const r = detectIslands([ring, center]);
    expect(r.islands).toHaveLength(1);
    expect(r.main.holes).toHaveLength(1);
    expect(r.islands[0]!.outer.some((p) => p.x === 12 || p.x === 18)).toBe(true);
  });

  it('two disjoint pieces choose the larger as main', () => {
    const small: Polygon = { outer: rect(0, 0, 5, 5), holes: [] };
    const big: Polygon = { outer: rect(20, 0, 10, 10), holes: [] };
    const r = detectIslands([small, big]);
    expect(r.islands).toHaveLength(1);
    expect(r.main.outer.every((p) => p.x >= 20)).toBe(true);
    expect(r.islands[0]!.outer.every((p) => p.x <= 5)).toBe(true);
  });

  it('empty design returns an empty main and no islands', () => {
    const r = detectIslands([]);
    expect(r.main).toEqual({ outer: [], holes: [] });
    expect(r.islands).toEqual([]);
  });
});
