import { describe, expect, it } from 'vitest';
import { designArea, engine, type Design, type Pt } from '@paper-cut-kit/core';
import { createOrderSession } from '../src/sheet/order-session';
import { unfoldTarget } from '../src/sheet/targets';
import { NIGHTS, type OrderDef } from '../src/stages';

const order: OrderDef = { ...NIGHTS[0].orders[0], kind: 'half', sheet: { w: 200, h: 100 } };
const EMPTY = [] as never[];
const circle = (cx: number, cy: number, r: number, n = 24): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => ({
    x: cx + r * Math.cos((2 * Math.PI * i) / n),
    y: cy + r * Math.sin((2 * Math.PI * i) / n),
  }));
const full = 200 * 100;

describe('OrderSession', () => {
  it('blade stroke on a half sheet cuts both layers', () => {
    const s = createOrderSession(order, EMPTY);
    expect(s.blade([{ x: 120, y: 50 }, { x: 180, y: 50 }], [0.5, 0.5])).toBe('cut');
    // Both layers are cut: equal area is removed from each half of the unfolded sheet.
    const half = (x0: number): Design => [{ outer: [{ x: x0, y: 0 }, { x: x0 + 100, y: 0 }, { x: x0 + 100, y: 100 }, { x: x0, y: 100 }], holes: [] }];
    const left = designArea(engine.intersect(s.design(), half(0)));
    const right = designArea(engine.intersect(s.design(), half(100)));
    expect(right).toBeLessThan(10000 - 50);
    expect(left).toBeCloseTo(right, 0);
    expect(s.folded().length).toBeGreaterThan(0);
  });

  it('closed gouge leaves a hole and its piece drops', () => {
    const s = createOrderSession(order, EMPTY);
    expect(s.gouge(circle(150, 50, 10), 5)).toBe('cut');
    // Two layers, each losing a circle of radius 10: a hole per layer, nothing falls out.
    expect(designArea(s.design())).toBeLessThan(full - 2 * Math.PI * 100 * 0.9);
    expect(s.design().reduce((n, p) => n + p.holes.length, 0)).toBe(2);
    expect(s.lastDropped()).toHaveLength(0);
  });

  it('a gouge that cuts a piece free drops it', () => {
    const s = createOrderSession(order, EMPTY);
    // Ring-shaped blade stroke around an island: the island falls out.
    s.blade(circle(150, 50, 15), circle(150, 50, 15).map(() => 0.5));
    expect(s.lastDropped().length).toBeGreaterThan(0);
  });

  it('open gouge returns not-closed and commits nothing', () => {
    const s = createOrderSession(order, EMPTY);
    const before = designArea(s.design());
    const arc = circle(150, 50, 20).slice(0, 12);
    expect(s.gouge(arc, 2)).toBe('not-closed');
    expect(designArea(s.design())).toBe(before);
    expect(s.undo()).toBe(false);
  });

  it('too-short strokes are empty', () => {
    const s = createOrderSession(order, EMPTY);
    expect(s.gouge([{ x: 150, y: 50 }], 5)).toBe('empty');
    expect(s.blade([{ x: 150, y: 50 }], [0.5])).toBe('empty');
  });

  it('undo removes the last cut and never a fold', () => {
    const s = createOrderSession(order, EMPTY);
    const foldedBefore = designArea(s.folded());
    s.gouge(circle(150, 50, 10), 5);
    expect(designArea(s.folded())).toBeLessThan(foldedBefore);
    expect(s.undo()).toBe(true);
    expect(designArea(s.folded())).toBeCloseTo(foldedBefore, 3);
    expect(designArea(s.design())).toBeCloseTo(full, 3);
    expect(s.undo()).toBe(false);
    // Folds still active: a cut still mirrors across both layers.
    s.gouge(circle(150, 50, 10), 5);
    expect(designArea(s.design())).toBeLessThan(full - 2 * Math.PI * 100 * 0.9);
  });

  it('a session cut exactly to its target scores at least 0.99', () => {
    const shape: Design = [{ outer: circle(150, 50, 25, 64).slice(0, 64), holes: [] }];
    const s = createOrderSession(order, unfoldTarget(order, shape));
    expect(s.score()).toBeLessThan(0.01);
    for (const poly of shape) expect(s.gouge(poly.outer, 1e6)).toBe('cut');
    expect(s.score()).toBeGreaterThanOrEqual(0.99);
  });
});
