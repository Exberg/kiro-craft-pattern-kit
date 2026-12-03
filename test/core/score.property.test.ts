import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { matchScore, type Design } from '../../src/core/index.js';

const rect = (x: number, y: number, w: number, h: number): Design => [
  {
    outer: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
    holes: [],
  },
];
const tri = (x: number, y: number, w: number, h: number): Design => [
  { outer: [{ x, y }, { x: x + w, y }, { x, y: y + h }], holes: [] },
];

const num = (min: number, max: number) => fc.integer({ min, max });
const shape = (ox: number) =>
  fc.record({ x: num(ox, ox + 100), y: num(0, 100), w: num(5, 60), h: num(5, 60), t: fc.boolean() }).map((s) =>
    s.t ? tri(s.x, s.y, s.w, s.h) : rect(s.x, s.y, s.w, s.h),
  );
const anyDesign = fc.oneof(fc.constant([] as Design), shape(0));
const nonEmpty = shape(0);
const opts = { numRuns: 200 };

describe('score properties', () => {
  it('Feature: paper-ghost-shop, Property 1: Score bounds', () => {
    fc.assert(
      fc.property(anyDesign, anyDesign, (a, b) => {
        const s = matchScore(a, b);
        return s >= 0 && s <= 1;
      }),
      opts,
    );
  });
  it('Feature: paper-ghost-shop, Property 2: Score symmetry', () => {
    fc.assert(fc.property(anyDesign, anyDesign, (a, b) => matchScore(a, b) === matchScore(b, a)), opts);
  });
  it('Feature: paper-ghost-shop, Property 3: Score identity', () => {
    fc.assert(fc.property(nonEmpty, (a) => Math.abs(matchScore(a, a) - 1) < 1e-9), opts);
  });
  it('Feature: paper-ghost-shop, Property 4: Disjoint score', () => {
    // a lies in x 0..160, b in x 200..360: bounding boxes cannot touch.
    fc.assert(fc.property(nonEmpty, shape(200), (a, b) => matchScore(a, b) === 0), opts);
    expect(true).toBe(true);
  });
});
